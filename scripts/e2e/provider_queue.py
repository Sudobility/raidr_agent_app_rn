"""Choose ready E2E cases. The API still enforces actual request rates."""
from collections import deque
import fcntl
import json
from pathlib import Path
import sqlite3
import time

PACING = Path(__file__).resolve().parent / "results/provider-pacing"
# Host -> shared pacing store used by the local API.
PROVIDERS = {"nominatim.openstreetmap.org": "nominatim"}


class ProviderHistory:
    """A call in one language predicts contention for its translations."""

    def __init__(self):
        self.providers = {}
        self.seen = {}

    def note(self, ident, hosts):
        for host in hosts:
            if host in PROVIDERS:
                self.providers[ident.partition(".")[0]] = PROVIDERS[host]

    def read(self, directory, ident):
        report = directory / (ident + ".json")
        try:
            data = json.loads(report.read_text())
        except FileNotFoundError:
            data = {}
        self.note(ident, data.get("ran", []))
        self.note(ident, (d.get("apiHost") for d in data.get("callDetails", [])))
        if "ran" not in data or data.get("exitCode") == 124:
            # A timeout can leave only a transcript. Ignore candidate lists.
            log = report.with_suffix(".log")
            if log.exists():
                for line in log.read_text(errors="replace").splitlines():
                    if "data-call" in line or "calls:" in line:
                        self.note(ident, (host for host in PROVIDERS if host in line))

    def update(self, campaign, latest):
        for ident, (stamp, _, source) in latest.items():
            if self.seen.get(ident) != stamp:
                self.read(campaign if source == "receipt" else Path(source).parent, ident)
                self.seen[ident] = stamp

    def provider(self, ident):
        return self.providers.get(ident.partition(".")[0])


def try_slot(directory, provider):
    """Nonblocking, cross-round admission for one predicted user of a provider."""
    directory.mkdir(parents=True, exist_ok=True)
    handle = (directory / (provider + ".dispatch.lock")).open("a")
    try:
        fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        db = directory / (provider + ".sqlite")
        if db.exists():
            conn = sqlite3.connect(db.as_uri() + "?mode=ro", uri=True, timeout=0)
            try:
                row = conn.execute("SELECT next_ms FROM slot WHERE id=1").fetchone()
            finally:
                conn.close()
            if row and row[0] > time.time() * 1000:
                handle.close()
                return None
    except BlockingIOError:
        handle.close()
        return None
    except sqlite3.OperationalError as error:
        # A busy writer is temporary. Surface configuration/schema errors.
        handle.close()
        if "locked" in str(error) or "busy" in str(error):
            return None
        raise
    return handle


class ReadyQueue:
    def __init__(self, history, directory=PACING):
        self.history = history
        self.directory = directory
        self.regular = deque()
        self.paced = {p: deque() for p in PROVIDERS.values()}

    def __bool__(self):
        return bool(self.regular or any(self.paced.values()))

    def add(self, ident, item):
        provider = self.history.provider(ident)
        if provider:
            self.paced[provider].append(item)
        else:
            self.regular.append((ident, item))

    def take(self, *, prefer_regular=False):
        # Reclassify siblings as soon as a live run reveals a new dependency.
        while self.regular and self.history.provider(self.regular[0][0]):
            self.add(*self.regular.popleft())
        if prefer_regular and self.regular:
            return self.regular.popleft()[1], None
        for provider, pending in self.paced.items():
            if pending:
                lease = try_slot(self.directory, provider)
                if lease:
                    return pending.popleft(), lease
        return (self.regular.popleft()[1], None) if self.regular else (None, None)
