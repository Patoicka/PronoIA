import unittest
from datetime import date

from feature_contract import FEATURE_COLS, match_features


class FeatureContractTests(unittest.TestCase):
    def test_same_state_accepts_iso_date_and_date_object(self):
        home = {"elo": 1540, "last_date": "2026-01-01", "points": [3, 1], "gs": [2, 1], "gc": [0, 1]}
        away = {"elo": 1490, "last_date": date(2026, 1, 3), "points": [0], "gs": [0], "gc": [2]}
        values = match_features(home, away, date(2026, 1, 10), 0.5)
        self.assertEqual(list(values), FEATURE_COLS)
        self.assertEqual(values["home_rest_days"], 9)
        self.assertEqual(values["away_rest_days"], 7)
        self.assertEqual(values["home_form"], 2)
        self.assertEqual(values["away_form"], 0)
        self.assertEqual(values["elo_diff"], 115)

    def test_defaults_match_first_historical_game(self):
        state = {"elo": 1500, "last_date": None, "points": [], "gs": [], "gc": []}
        values = match_features(state, state, date(2026, 1, 10), 0.33)
        self.assertEqual(values["home_rest_days"], 14)
        self.assertEqual(values["home_form"], 1)
        self.assertEqual(values["home_gs_avg"], 1)


if __name__ == "__main__":
    unittest.main()
