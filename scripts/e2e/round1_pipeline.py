"""Run frozen Round 1 retest batches by provider availability while the next fix is developed."""
from concurrent.futures import FIRST_COMPLETED, Future, ThreadPoolExecutor, wait
from pathlib import Path
from queue import Queue
import os
import time
import hashlib
import subprocess

from batch import EngineGate, ROOT
from live_retest import live_retest, publish_comparison, record_comparison
from provider_queue import ProviderHistory, ReadyQueue
from round2 import load, write


def freeze(out, cases):
    # Never bundle credentials or copy the API server's environment.
    subprocess.run(["bun", "build", "scripts/e2e.ts", "--target=bun",
                    "--packages=external", "--outfile=" + str(out / "runner.mjs")],
                   cwd=ROOT, check=True, timeout=60)
    write(out / "scenarios.json", cases)


def pending_jobs(directory):
    return [p for p in sorted((directory / "fix-retests").glob("*/job.json"),
                              key=lambda path: int(path.parent.name))
            if not (p.parent / "verified.json").exists()]


class RetestBatch:
    """One frozen version, with individual receipts and a final comparison."""

    def __init__(self, out, job, gate):
        self.out = out
        self.job = job
        self.remaining = set()
        self.final = None
        comparison = out / "comparison.json"
        if comparison.exists():
            self.final = load(comparison)
            return
        self.plan = live_retest(Path(job["manifest"]["campaign"]), out, job["affected"],
                                job["controls"], job["api"], gate=gate,
                                script=out / "runner.mjs", scenarios=out / "scenarios.json",
                                resume=True, prepare_only=True)
        if isinstance(self.plan, list):
            self.final = self.plan
            return
        self.results = {i: self.plan.verify(i) for i in self.plan.ids if i in self.plan.saved}
        self.remaining = set(self.plan.ids) - self.results.keys()
        self.queued = set()
        if self.remaining and self.results:
            write(out / "partial-comparison.json", list(self.results.values()))

    def enqueue(self, queue, path, history, blocked):
        if not self.remaining or self.remaining <= self.queued:
            return
        eligible, skipped = self.plan.select(blocked)
        self.remaining.difference_update(skipped)
        ready = (self.remaining & eligible) - self.queued
        if not ready:
            return
        self.queued.update(ready)
        job = self.job
        for fix in job["report"].get("fixes", []):
            for ident in fix.get("attempted", []):
                history.note(ident, fix.get("hosts", []))
        for ident in self.plan.ids:
            if ident in ready:
                history.note(ident, [job["manifest"].get("publication", {}).get("host")])
                if ident not in history.seen:
                    history.read(Path(job["manifest"]["campaign"]), ident)
                queue.add(ident, (path, ident))

    def accept(self, ident, result):
        self.results[ident] = result
        self.remaining.remove(ident)
        if self.remaining:
            write(self.out / "partial-comparison.json", list(self.results.values()))

    def finish(self):
        job, out = self.job, self.out
        if self.final is None:
            self.final = publish_comparison(out, [self.results[i] for i in self.plan.ids if i in self.results])
        report = job["report"]
        record_comparison(report, out, self.final)
        if report["deferred"]:
            backlog = out.parent.parent / "fix-deferred"
            backlog.mkdir(exist_ok=True)
            write(backlog / f"{out.name}.json", dict(review=job["manifest"], **report))
        write(out / "verified.json", report)
        print(f"Finished live retests for {out.name}", flush=True)


class RetestPipeline:
    """Share a bounded pool across committed reviews, preserving per-case order."""

    def __init__(self, directory, cases):
        self.directory = directory
        self.cases = cases
        self.pool = ThreadPoolExecutor(max_workers=1)
        self.futures = {}
        self.inbox = Queue()
        self.gate = EngineGate(directory)
        self.history = ProviderHistory()
        self.failure = None
        self.workers = int(os.environ.get("E2E_RETEST_WORKERS", "2"))
        self.runners = ThreadPoolExecutor(max_workers=self.workers)

    def enqueue(self, manifest, report, affected, controls, api):
        out = self.directory / "fix-retests" / str(manifest["throughNs"])
        path = out / "job.json"
        if not path.exists():
            out.mkdir(parents=True, exist_ok=True)
            if manifest.get("focus"):
                from round1_focus import control_candidates
                from round2 import latest_results, round1_comparisons
                campaign = Path(manifest["campaign"])
                latest = latest_results(self.cases, campaign, round1_comparisons())
                controls = control_candidates(self.cases, latest, campaign, set(affected),
                                              report.get("fixes", []))
                # Keep previously passing language variants as controls if
                # this repair changed their actual hints or ranked candidates.
                controls = sorted(set(controls) | {i for i in report.get("routeControls", [])
                                                    if i not in affected and i in latest and latest[i][1]})
                manifest = dict(manifest, controls=controls)
            ids = list(dict.fromkeys([*affected, *controls]))
            freeze(out, [self.cases[i] for i in ids])
            # Publish the job last. A crash before this leaves the checkpoint pending.
            write(path, dict(manifest=manifest, report=report, affected=affected,
                             controls=controls, api=api))
            print(f"Queued {len(ids)} live retests for {out.name}", flush=True)
        return str(path)

    def submit(self, path, latest=None):
        future = Future()
        self.futures[path] = future
        self.inbox.put((path, future, latest))
        # One coordinator owns case ordering, file publication and queue state.
        # An already running pump may consume this request before the next pump.
        self.pool.submit(self.pump)

    def pump(self):
        pending = {}
        active = {}
        queue = ReadyQueue(self.history)
        jobs = {}
        try:
            while True:
                while not self.inbox.empty():
                    path, future, latest = self.inbox.get()
                    pending[path] = future
                    if self.failure:
                        raise self.failure
                    if latest:
                        self.history.update(Path(load(path)["manifest"]["campaign"]), latest)
                if not pending:
                    return

                # Hold overlapping versions until the prior score is published.
                # Unrelated jobs can pass a blocked job, including after restart.
                blocked = set()
                for path, future in list(pending.items()):
                    if path not in active:
                        job = load(path)
                        ids = set(job["affected"]) | set(job["controls"])
                        if ids and ids <= blocked:
                            continue
                        active[path] = RetestBatch(path.parent, job, self.gate)
                    batch = active[path]
                    batch.enqueue(queue, path, self.history, blocked)
                    if batch.remaining:
                        blocked.update(batch.remaining)
                    else:
                        batch.finish()
                        del active[path]
                        future.set_result(None)
                        del pending[path]

                while queue and len(jobs) < self.workers:
                    item, lease = queue.take(prefer_regular=self.gate.state.exists())
                    if item is None:
                        break
                    path, ident = item
                    worker = self.runners.submit(active[path].plan.verify, ident)
                    if lease:
                        print("Paced dispatch", ident, flush=True)
                        worker.add_done_callback(lambda _, handle=lease: handle.close())
                    jobs[worker] = item
                if not jobs:
                    if queue:
                        time.sleep(1)
                    continue
                done, _ = wait(jobs, timeout=1, return_when=FIRST_COMPLETED)
                for worker in done:
                    path, ident = jobs.pop(worker)
                    batch = active[path]
                    batch.accept(ident, worker.result())
                    self.history.read(path.parent, ident)
                    if not batch.remaining:
                        batch.finish()
                        del active[path]
                        pending.pop(path).set_result(None)
        except BaseException as error:
            # Preserve every unverified job on disk for restart, including
            # later submissions that raced a database outage.
            self.failure = error
            for future in pending.values():
                future.set_exception(error)

    def published(self, campaign, ready, api="http://localhost:8071"):
        """Schedule the current build once per newly eligible zero-result receipt."""
        # Interleave publications with code fixes so a large crawl does not
        # put every newly published site ahead of the next repair.
        if any(p.name == "publication.json" for p in self.futures):
            return
        busy = self.inflight()
        for ident, proof in sorted(ready.items(), key=lambda pair: pair[1]["published"]):
            if ident in busy:
                continue
            key = hashlib.sha256(f"{ident}:{proof['stamp']}:{proof['published']}".encode()).hexdigest()[:24]
            out = self.directory / "fix-retests" / ("publication-" + key)
            path = out / "publication.json"
            if (out / "verified.json").exists():
                continue
            if not path.exists():
                out.mkdir(parents=True, exist_ok=True)
                freeze(out, [self.cases[ident]])
                write(path, dict(manifest=dict(campaign=str(campaign), publication=proof),
                                 report=dict(summary=proof["reason"], deferred=[]),
                                 affected=[ident], controls=[], api=api))
            self.submit(path)
            return

    def dispatch(self, cutoff, *, latest=None):
        # Only dispatch committed reviews. The producer has finished writing
        # that review's pending state and cannot overwrite the worker's results.
        for path, future in list(self.futures.items()):
            if future.done():
                future.result()
                del self.futures[path]
        for path in pending_jobs(self.directory):
            if int(path.parent.name) <= cutoff and path not in self.futures:
                self.submit(path, latest)
                latest = None

    def drain(self):
        for future in self.futures.values():
            future.result()
        self.futures.clear()

    def inflight(self):
        """Exclude stale evidence until dispatch collects the completed version."""
        return {ident for path in self.futures for ident in load(path)["affected"]}

    def wait_next(self):
        done, _ = wait(self.futures.values(), return_when=FIRST_COMPLETED)
        for future in done:
            future.result()

    def close(self):
        self.pool.shutdown(wait=True)
        self.runners.shutdown(wait=True)
