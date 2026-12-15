import os
import tempfile
import unittest
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch


class PublishedPredictionTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tempdir = tempfile.TemporaryDirectory()
        database_file = Path(cls.tempdir.name) / "predictions.db"
        os.environ["DATABASE_URL"] = f"sqlite:///{database_file.as_posix()}"
        from database import Base, engine
        if engine.url.get_backend_name() != "sqlite":
            # `database` ya estaba importado con la base de .env: nunca escribir ahí.
            raise unittest.SkipTest(f"engine apunta a {engine.url.get_backend_name()}, no a SQLite")
        from models import PublishedPrediction
        from published_predictions import (get_or_publish, publish_recommendations,
                                           publish_alternate_recommendations, publish_under35, settle)
        cls.get_or_publish = staticmethod(get_or_publish)
        cls.publish_recommendations = staticmethod(publish_recommendations)
        cls.publish_under35 = staticmethod(publish_under35)
        cls.publish_alternate_recommendations = staticmethod(publish_alternate_recommendations)
        cls.settle = staticmethod(settle)
        Base.metadata.create_all(bind=engine, tables=[PublishedPrediction.__table__])

    @classmethod
    def tearDownClass(cls):
        from database import engine
        engine.dispose()
        cls.tempdir.cleanup()

    def test_first_publication_is_immutable_and_only_pre_match(self):
        future = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
        past = (datetime.now(timezone.utc) - timedelta(days=1)).isoformat()
        market = {"1x2": {"home": 50, "draw": 25, "away": 25}}
        first = self.get_or_publish(1001, "PL", future, market, "Original", "v1", "model", "A", "B")
        repeated = self.get_or_publish(1001, "PL", future, {"1x2": {"home": 1}}, "Changed", "v2")
        self.assertEqual(repeated.markets, market)
        self.assertEqual(repeated.model_version, "v1")
        self.assertIsNone(self.get_or_publish(1002, "PL", past, market, "Too late", "v1"))
        first_options = [{"market": "home", "odd": 1.5, "probability": 70}]
        self.assertEqual(self.publish_recommendations(1001, first_options), first_options)
        self.assertEqual(self.publish_recommendations(1001, [{"market": "away"}]), first_options)
        self.assertEqual(self.publish_under35(1001, 72, "v2"), {"under35": 72})
        self.assertEqual(self.publish_under35(1001, 10, "v3"), {"under35": 72})
        extras = [{"market": "dc_1x", "odd": 1.5, "probability": 70}]
        self.assertEqual(self.publish_alternate_recommendations(1001, extras), extras)
        self.assertEqual(self.publish_alternate_recommendations(1001, [{"market": "dc_x2"}]), extras)
        self.assertTrue(self.settle(1001, 2, 1))
        self.assertTrue(self.settle(1001, 0, 9))
        from database import SessionLocal
        from models import PublishedPrediction
        with SessionLocal() as db:
            record = db.query(PublishedPrediction).filter_by(provider_match_id=1001).one()
            self.assertEqual((record.final_home_score, record.final_away_score), (2, 1))
            self.assertEqual(record.recommendations, first_options)
            self.assertEqual(record.markets, market)
            self.assertEqual(record.supplemental_model_version, "v2")
            self.assertEqual(record.alternate_recommendations, extras)

    def test_live_service_returns_published_model_without_requesting_odds(self):
        from fastapi import Response
        import live_matches_service as service

        raw = {
            "id": 2001, "utcDate": "2027-01-01T18:00:00Z", "status": "SCHEDULED",
            "matchday": 1, "homeTeam": {"name": "A"}, "awayTeam": {"name": "B"},
        }
        markets = {"1x2": {"home": 50, "draw": 25, "away": 25}, "over25": 60}
        published = SimpleNamespace(
            markets=markets, analysis="Análisis guardado",
            published_at=datetime.now(timezone.utc), model_version="v1",
            features_source="model",
            recommendations=None,
            supplemental_markets=None,
            alternate_recommendations=None,
        )
        response = Response()
        with (patch.object(service, "fetch_upcoming_matches", return_value=[raw]),
              patch.object(service, "get_last_fixtures_fetch_meta", return_value={"cache_hit": True}),
              patch.object(service, "get_or_publish", return_value=published),
              patch.object(service, "get_all_markets_from_odds", return_value={
                  "x12": None, "totals": {}, "btts": None,
              }),
              patch.object(service, "fetch_sport_odds") as odds_fetch):
            result = service.build_live_matches(response, league_id=39, include_odds=False)
        self.assertEqual(len(result), 1)
        self.assertEqual(result[0]["markets"], markets)
        # El resumen se recalcula con las probabilidades publicadas.
        self.assertIn("50%", result[0]["analysis"])
        self.assertIn("60%", result[0]["analysis"])
        self.assertIsNone(result[0]["odds_raw"])
        self.assertEqual(response.headers["X-Fixtures-Cache"], "HIT")
        odds_fetch.assert_not_called()


    def test_rules_text_falls_back_to_stored_text(self):
        import live_matches_service as service

        with patch.object(service.prediction, "generate_analysis", side_effect=RuntimeError("x")):
            self.assertEqual(service.rules_text("A", "B", {}, "Guardado"), "Guardado")
            self.assertEqual(service.rules_text("A", "B", {}, None), "")


if __name__ == "__main__":
    unittest.main()
