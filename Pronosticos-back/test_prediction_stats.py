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

    def _add(self, db, match_id, kickoff, score=None, pick="home", published_at=None, recommended=True):
        from models import PublishedPrediction
        probs = {"home": 20, "draw": 20, "away": 20}
        probs[pick] = 60
        row = PublishedPrediction(
            provider="football-data.org", provider_match_id=match_id,
            competition_code="PL", home_team="A", away_team="B",
            kickoff_at=kickoff, published_at=published_at or kickoff - timedelta(days=1),
            model_version="v1", features_source="model",
            markets={"1x2": probs},
        )
        if recommended:
            # Sugerencia principal = el mismo resultado, con cuota capturada antes del inicio.
            row.recommendations = [{"market": pick, "label": pick, "probability": 60.0, "odd": 1.9,
                                    "ev": 0.14, "category": "value", "bookmaker": "X"}]
            row.recommendations_at = kickoff - timedelta(hours=6)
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
            self._add(db, 6, now - timedelta(days=40), (1, 0), "home")  # solo histórico completo
            self._add(db, 7, now - timedelta(hours=2), (1, 0), "home",
                      published_at=now - timedelta(hours=1))  # tardía: excluida
            db.commit()

            today = compute_stats(db, "today", now)
            week = compute_stats(db, "7d", now)
            month = compute_stats(db, "30d", now)
            all_time = compute_stats(db, "all", now)

        self.assertEqual(today, {"totalPredictions": 2, "evaluatedPredictions": 1,
                                 "correctPredictions": 1})
        self.assertEqual(week, {"totalPredictions": 3, "evaluatedPredictions": 2,
                                "correctPredictions": 1})
        self.assertEqual(month, {"totalPredictions": 4, "evaluatedPredictions": 3,
                                 "correctPredictions": 2})
        self.assertEqual(all_time, {"totalPredictions": 5, "evaluatedPredictions": 4,
                                    "correctPredictions": 3})

    def test_only_primary_pick_counts_and_results_since_cuts(self):
        from prediction_stats import compute_stats, pick_results
        now = datetime(2026, 12, 12, 15, 0, tzinfo=timezone.utc)
        with self.Session() as db:
            self._add(db, 101, now - timedelta(days=60), (2, 0), "home", recommended=False)  # sin sugerencia
            self._add(db, 102, now - timedelta(days=61), (0, 0), "draw")                      # acertada
            self._add(db, 103, now + timedelta(days=1), None, "away")                         # pendiente futura
            late = now - timedelta(days=62)
            self._add(db, 104, late, (1, 0), "home")
            db.query(__import__("models").PublishedPrediction).filter_by(provider_match_id=104).update(
                {"recommendations_at": late + timedelta(minutes=5)})  # cuota tras el inicio: no cuenta
            db.commit()

            stats = compute_stats(db, "all", now)
            rows = {r["match_id"]: r for r in pick_results(db, now=now)}
            os.environ["RESULTS_SINCE"] = "2026-10-14"  # deja fuera 102 (61 días antes)
            try:
                cut = compute_stats(db, "all", now)
            finally:
                del os.environ["RESULTS_SINCE"]

        self.assertNotIn(101, rows)
        self.assertNotIn(104, rows)
        self.assertEqual(rows[102]["status"], "won")
        self.assertEqual(rows[103]["status"], "pending")
        self.assertIsNone(rows[103]["home_score"])
        self.assertEqual(rows[102]["pick"]["market"], "draw")
        self.assertGreaterEqual(stats["evaluatedPredictions"], 1)
        self.assertEqual(cut["evaluatedPredictions"], stats["evaluatedPredictions"] - 1)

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
