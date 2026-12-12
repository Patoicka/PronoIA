import os
import sys
import unittest
from datetime import datetime, timedelta, timezone


class PredictionStatsTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        # `database` fija su engine al importarse: si nadie lo importó aún, que
        # apunte a SQLite en memoria y nunca a la base de .env. Los datos de esta
        # prueba van a un engine propio para no depender del orden de las suites.
        if "database" not in sys.modules:
            os.environ["DATABASE_URL"] = "sqlite://"
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from sqlalchemy.pool import StaticPool
        from models import PublishedPrediction
        cls.engine = create_engine("sqlite://", poolclass=StaticPool)
        PublishedPrediction.__table__.create(bind=cls.engine)
        cls.Session = sessionmaker(bind=cls.engine)

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()

    def _add(self, db, match_id, kickoff, score=None, pick="home"):
        from models import PublishedPrediction
        probs = {"home": 20, "draw": 20, "away": 20}
        probs[pick] = 60
        row = PublishedPrediction(
            provider="football-data.org", provider_match_id=match_id,
            competition_code="PL", home_team="A", away_team="B",
            kickoff_at=kickoff, model_version="v1", features_source="model",
            markets={"1x2": probs},
        )
        if score:
            row.final_home_score, row.final_away_score = score
            row.settled_at = kickoff + timedelta(hours=2)
        db.add(row)

    def test_future_predictions_do_not_count_and_periods_differ(self):
        from prediction_stats import compute_stats
        now = datetime(2026, 12, 12, 15, 0, tzinfo=timezone.utc)
        with self.Session() as db:
            self._add(db, 1, now - timedelta(hours=3), (2, 0), "home")    # hoy, acertada
            self._add(db, 2, now - timedelta(days=3), (0, 1), "home")     # 7d, fallida
            self._add(db, 3, now - timedelta(days=20), (1, 1), "draw")    # 30d, acertada
            self._add(db, 4, now - timedelta(hours=1))                    # hoy, pendiente
            self._add(db, 5, now + timedelta(days=2))                     # futura: fuera
            db.commit()

            today = compute_stats(db, "today", now)
            week = compute_stats(db, "7d", now)
            month = compute_stats(db, "30d", now)

        self.assertEqual(today, {"totalPredictions": 2, "evaluatedPredictions": 1,
                                 "correctPredictions": 1})
        self.assertEqual(week, {"totalPredictions": 3, "evaluatedPredictions": 2,
                                "correctPredictions": 1})
        self.assertEqual(month, {"totalPredictions": 4, "evaluatedPredictions": 3,
                                 "correctPredictions": 2})

    def test_backtest_summary(self):
        from prediction_stats import backtest_summary
        evaluation = {
            "date_to": "2026-05-24 21:45:00", "model_version": "v1",
            "markets": {"1x2": {"holdout": {
                "n": 4440, "accuracy": 0.52139, "from": "2023-09-01T22:00:00",
                "frequency_baseline": {"accuracy": 0.43243},
            }}},
        }
        summary = backtest_summary(evaluation)
        self.assertEqual(summary["matches"], 4440)
        self.assertEqual(summary["accuracy"], 52.1)
        self.assertEqual(summary["baselineAccuracy"], 43.2)
        self.assertIsNone(backtest_summary({}))


if __name__ == "__main__":
    unittest.main()
