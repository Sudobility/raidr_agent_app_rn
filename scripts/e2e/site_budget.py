"""Use the same site settings as the app and keep historical scores readable."""
import json
from pathlib import Path

settings = json.loads((Path(__file__).resolve().parents[2] / 'src/lib/siteBudget.json').read_text())
BUDGET = settings['defaultSites']
LEGACY_BUDGET = settings['legacySites']
CAMPAIGN_BUDGETS = (LEGACY_BUDGET, BUDGET)


def retest_budget(report):
    # Respect explicitly narrower or wider diagnostic campaigns.
    budget = report.get('siteBudget', LEGACY_BUDGET)
    return BUDGET if budget in CAMPAIGN_BUDGETS else budget
