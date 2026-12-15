import math
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from prospective_report import build_report


class ProspectiveReportTests(unittest.TestCase):
    def test_supplemental_market_uses_its_own_pre_match_timestamp_and_version(self):
        kickoff = datetime(2026, 12, 12, tzinfo=timezone.utc)
        base = dict(
            published_at=kickoff - timedelta(days=2), kickoff_at=kickoff,
            settled_at=kickoff + timedelta(hours=2), final_home_score=1,
            final_away_score=1, markets={"1x2": {"home": 50, "draw": 25, "away": 25}},
            model_version="v1", competition_code="PL",
            supplemental_markets={"under35": 70}, supplemental_model_version="v2",
        )
        selection = {"market": "under35", "probability": 70, "odd": 1.5,
                     "ev": 0.05, "category": "value", "primary": True}
        on_time = SimpleNamespace(**{**base, "supplemental_published_at": kickoff - timedelta(hours=1),
                                     "recommendations_at": kickoff - timedelta(minutes=30),
                                     "recommendations": [selection]})
        late = SimpleNamespace(**{**base, "supplemental_published_at": kickoff + timedelta(minutes=1)})
        report = build_report([on_time, late], now=kickoff + timedelta(days=1))
        self.assertEqual(report["markets"]["1x2"]["n"], 2)
        self.assertEqual(report["markets"]["under35"]["n"], 1)
        self.assertEqual(report["by_model_version"]["v2"]["under35"]["n"], 1)
        self.assertEqual(report["late_supplemental"], 1)
        self.assertEqual(report["recommendations"]["primary"]["n"], 1)
        self.assertEqual(report["recommendations"]["by_market"]["under35"]["roi_per_unit"], 0.5)

    def test_scores_only_valid_pre_match_predictions(self):
        now = datetime(2026, 12, 12, tzinfo=timezone.utc)
        kickoff = now - timedelta(days=1)
        valid = SimpleNamespace(
            published_at=kickoff - timedelta(hours=3), kickoff_at=kickoff,
            settled_at=now, final_home_score=3, final_away_score=1,
            markets={"1x2": {"home": 50, "draw": 25, "away": 25}, "over25": 70, "under35": 70},
            model_version="v1", competition_code="PL",
        )
        late = SimpleNamespace(**{**vars(valid), "published_at": kickoff + timedelta(seconds=1)})
        pending = SimpleNamespace(**{**vars(valid), "settled_at": None})
        invalid = SimpleNamespace(**{**vars(valid), "markets": {"1x2": {"home": 90, "draw": 25, "away": 25}}})

        report = build_report([valid, late, pending, invalid], now=now)

        self.assertEqual((report["total"], report["pending"], report["overdue"], report["late"], report["invalid"]),
                         (4, 1, 1, 1, 1))
        self.assertEqual(report["markets"]["1x2"]["n"], 1)
        self.assertAlmostEqual(report["markets"]["1x2"]["log_loss"], -math.log(0.5))
        self.assertAlmostEqual(report["markets"]["1x2"]["brier"], 0.375)
        self.assertAlmostEqual(report["markets"]["over25"]["brier"], 0.09)
        self.assertAlmostEqual(report["markets"]["under35"]["brier"], 0.49)
        self.assertEqual(report["by_model_version"]["v1"]["1x2"]["n"], 1)
        self.assertEqual(report["calibration_over25"][0]["n"], 1)
        self.assertEqual(report["calibration_under35"][0]["n"], 1)


if __name__ == "__main__":
    unittest.main()
