import unittest

from round1_focus import translation_peers
from route_impact import from_log, include_changes
from site_budget import retest_budget


class RouteImpactTest(unittest.TestCase):
    def test_peers_join_by_exact_use_case_and_retain_original_language(self):
        original = dict(id="example-01.en-ca", lang="en", request="Calculator")
        later = dict(id="example-01.de-de", lang="de", request="Rechner")
        other = dict(id="example-010.fr-fr", lang="fr", request="Calculatrice")
        i = original["id"]
        peers = translation_peers([i], {i: original}, {i: (1, True, "receipt")}, [later, other])
        self.assertEqual(set(peers), {"example-01"})
        self.assertEqual(peers["example-01"]["en"]["state"], "passed")
        self.assertEqual(peers["example-01"]["de"]["request"], "Rechner")

    def test_changes_add_missing_targets_and_separate_passing_controls(self):
        report = dict(attempted=["reverted"], fixes=[dict(attempted=["already"])])
        rows = [dict(id=i, evidence="plan", passed=i == "control",
                     before=dict(hints=["a"], selected=["a"]),
                     after=dict(hints=["a", "b"], selected=["a"]))
                for i in ["control", "de", "already", "es"]]
        include_changes(report, rows)
        self.assertEqual(report["attempted"], ["reverted", "de", "es"])
        self.assertEqual(report["fixes"][-1]["hosts"], ["b"])
        self.assertEqual(report["routeControls"], ["control"])

    def test_partial_transcripts_preserve_explicit_context(self):
        log = ('    intent: what="apps" selection=best labels=a,b location_needed=false\n'
               '    when=null where={"kind":"place"} who=null\n    intent hosts: example.org\n')
        intent, hosts, servers = from_log(log, 'de')
        self.assertEqual(intent["where"], {"kind": "place"})
        self.assertNotIn("intent", intent)
        self.assertEqual(hosts, ["example.org"])
        self.assertEqual(servers, [])

    def test_upgrades_campaign_only(self):
        for existing, expected in [(1,1), (3,5), (5,5), (8,8)]:
            self.assertEqual(retest_budget({"siteBudget": existing}), expected)
        self.assertEqual(retest_budget({}), 5)
