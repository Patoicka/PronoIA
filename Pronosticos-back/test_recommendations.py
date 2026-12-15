import unittest
from datetime import datetime, timezone

from recommendations import rank_recommendations, select_recommendations, uses_legacy_primary


class RecommendationsTests(unittest.TestCase):
    def test_probable_under35_precedes_value_draw(self):
        markets = {"1x2": {"home": 41, "draw": 30, "away": 29},
                   "over25": 48, "under35": 71, "dc_1x": 71}
        odds = {"home_odd": 2.0, "draw_odd": 3.7, "away_odd": 3.0,
                "bookmaker": "Casa"}
        totals = {"odd_over25": 2.0, "odd_under35": 1.55, "bookmaker": "Casa"}
        options = select_recommendations(markets, odds, totals)
        self.assertEqual(options[0]["market"], "under35")
        self.assertEqual(options[0]["category"], "value")
        self.assertTrue(options[0]["primary"])
        self.assertIn("draw", [option["market"] for option in options])
        self.assertNotIn("dc_1x", [option["market"] for option in options])

    def test_no_value_prefers_probability_and_excludes_tiny_odds(self):
        options = select_recommendations(
            {"1x2": {"home": 50, "draw": 25, "away": 25}, "under35": 75},
            {"home_odd": 1.7, "draw_odd": 3.0, "away_odd": 3.0},
            {"odd_under35": 1.30},
        )
        self.assertEqual(options[0]["market"], "under35")
        self.assertEqual(options[0]["category"], "high_confidence")
        self.assertTrue(all(option["category"] != "value" for option in options))
        self.assertEqual(select_recommendations(
            {"1x2": {"home": 80}}, {"home_odd": 1.10}, {}), [])

    def test_double_chance_needs_its_own_quote(self):
        markets = {"1x2": {"home": 40, "draw": 30, "away": 30},
                   "dc_1x": 70, "dc_x2": 60, "under35": 75}
        options = select_recommendations(markets, None, {}, {
            "dc_1x_odd": 1.6, "dc_x2_odd": 1.7, "under35_odd": 1.4,
            "dc_1x_bookmaker": "Casa", "dc_x2_bookmaker": "Casa",
            "under35_bookmaker": "Casa",
        })
        self.assertEqual({row["market"] for row in options}, {"dc_1x", "dc_x2", "under35"})
        self.assertEqual(options[0]["market"], "under35")

    def test_alternate_market_becomes_primary_when_more_probable_without_value(self):
        base = [{"market": "home", "probability": 48, "ev": -0.1,
                 "category": "risky", "primary": True}]
        extra = [{"market": "under35", "probability": 65, "ev": -0.01,
                  "category": "medium_confidence", "primary": True}]
        ranked = rank_recommendations(base, extra)
        self.assertEqual(ranked[0]["market"], "under35")
        self.assertEqual(sum(item["primary"] for item in ranked), 1)

    def test_high_odd_draw_stays_as_value_option_but_not_primary(self):
        base = [
            {"market": "draw", "probability": 22.55, "odd": 5.0,
             "ev": 0.1275, "category": "value", "primary": True},
            {"market": "home", "probability": 53.0, "odd": 1.7,
             "ev": -0.099, "category": "risky", "primary": False},
        ]
        extra = [{"market": "under35", "probability": 68.0, "odd": 1.45,
                  "ev": -0.014, "category": "medium_confidence", "primary": True}]
        ranked = rank_recommendations(base, extra)
        self.assertEqual(ranked[0]["market"], "under35")
        self.assertTrue(ranked[0]["primary"])
        self.assertEqual(next(row for row in ranked if row["market"] == "draw")["category"], "value")
        self.assertFalse(next(row for row in ranked if row["market"] == "draw")["primary"])
        historical = rank_recommendations(base, extra, legacy_primary=True)
        self.assertEqual(historical[0]["market"], "draw")
        self.assertTrue(uses_legacy_primary(datetime(2026, 12, 14, tzinfo=timezone.utc)))
        self.assertFalse(uses_legacy_primary(datetime(2026, 12, 16, tzinfo=timezone.utc)))


if __name__ == "__main__":
    unittest.main()
