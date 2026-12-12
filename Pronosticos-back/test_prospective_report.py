import math
import unittest
from datetime import datetime, timedelta, timezone
from types import SimpleNamespace

from prospective_report import build_report


class ProspectiveReportTests(unittest.TestCase):
    def test_scores_only_valid_pre_match_predictions(self):
        now = datetime(2026, 12, 12, tzinfo=timezone.utc)
        kickoff = now - timedelta(days=1)
        valid = SimpleNamespace(
            published_at=kickoff - timedelta(hours=3), kickoff_at=kickoff,
            settled_at=now, final_home_score=3, final_away_score=1,
            markets={"1x2": {"home": 50, "draw": 25, "away": 25}, "over25": 70},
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
        self.assertEqual(report["by_model_version"]["v1"]["1x2"]["n"], 1)
        self.assertEqual(report["calibration_over25"][0]["n"], 1)


if __name__ == "__main__":
    unittest.main()
