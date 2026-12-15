"""Muro de acceso (pronósticos sin sesión) y topes del análisis con IA."""

import os
import sys
import unittest
from datetime import datetime, timedelta, timezone

os.environ.setdefault("SECRET_KEY", "clave-solo-para-pruebas")


class _SqliteCase(unittest.TestCase):
    """Base propia: no depende del orden en que otras pruebas importen `database`."""

    @classmethod
    def setUpClass(cls):
        # `database` fija su engine al importarse: si nadie lo importó aún, que
        # apunte a SQLite en memoria y nunca a la base de .env (igual que
        # test_prediction_stats). Los datos van a un engine propio.
        if "database" not in sys.modules:
            os.environ["DATABASE_URL"] = "sqlite://"
        from sqlalchemy import create_engine
        from sqlalchemy.orm import sessionmaker
        from sqlalchemy.pool import StaticPool
        from models import PublishedPrediction, User

        cls.engine = create_engine("sqlite://", poolclass=StaticPool)
        cls.Session = sessionmaker(bind=cls.engine, autoflush=False)
        PublishedPrediction.metadata.create_all(
            bind=cls.engine, tables=[PublishedPrediction.__table__, User.__table__]
        )

    @classmethod
    def tearDownClass(cls):
        cls.engine.dispose()


class LockBeyondFreeTests(unittest.TestCase):
    def test_only_nearest_matches_keep_their_prediction(self):
        from live_matches_service import lock_beyond_free

        matches = [
            {"match_id": i, "date": f"2027-01-{day:02d}T18:00:00Z", "markets": {"1x2": {}},
             "analysis": "texto", "ext_markets": None, "odds_raw": {"home": 2.0}}
            for i, day in [(1, 9), (2, 3), (3, 7), (4, 1), (5, 5)]
        ]
        result = lock_beyond_free(matches, free=3)

        open_ids = {m["match_id"] for m in result if not m["locked"]}
        self.assertEqual(open_ids, {4, 2, 5})
        for match in result:
            if match["locked"]:
                self.assertIsNone(match["markets"])
                self.assertIsNone(match["analysis"])
                self.assertEqual(match["odds_raw"], {"home": 2.0})  # calendario y cuotas se ven
        self.assertEqual([m["match_id"] for m in result], [1, 2, 3, 4, 5])  # orden intacto


class OptionalUserTests(_SqliteCase):
    def test_missing_or_bad_token_is_anonymous_and_valid_token_is_user(self):
        from fastapi.security import HTTPAuthorizationCredentials
        import auth
        from models import User

        with self.Session() as db:
            user = User(nombres="Ana", correo="ana@example.com", hashed_password="x")
            db.add(user)
            db.commit()
            token = auth._create_token({"sub": str(user.id)})

            def creds(value):
                return HTTPAuthorizationCredentials(scheme="Bearer", credentials=value)

            self.assertIsNone(auth.get_optional_user(None, db))
            self.assertIsNone(auth.get_optional_user(creds("basura"), db))
            self.assertEqual(auth.get_optional_user(creds(token), db).id, user.id)

    def test_register_requires_policy_acceptance_and_records_it(self):
        from fastapi import HTTPException
        import auth
        from models import User

        body = auth.RegisterRequest(nombres="Ana", correo="sin.politicas@example.com", password="12345678")
        with self.Session() as db, self.assertRaises(HTTPException) as ctx:
            auth.register(body, db)
        self.assertIn("Políticas", ctx.exception.detail)

        body = auth.RegisterRequest(nombres="Ana", correo="con.politicas@example.com",
                                    password="12345678", acepta_politicas=True)
        with self.Session() as db:
            auth.register(body, db)
            user = db.query(User).filter_by(correo="con.politicas@example.com").one()
            self.assertEqual(user.politicas_version, auth.POLICY_VERSION)
            self.assertIsNotNone(user.politicas_aceptadas_at)


    def test_profile_update_changes_name_and_rejects_blank(self):
        from fastapi import HTTPException
        import auth
        from models import User

        with self.Session() as db:
            user = User(nombres="Ana", correo="perfil@example.com", hashed_password="x")
            db.add(user)
            db.commit()
            data = auth.update_me(auth.UpdateProfileRequest(nombres="  Ana María "), db, user)
            self.assertEqual(data, {"id": user.id, "nombres": "Ana María", "correo": "perfil@example.com"})
            with self.assertRaises(HTTPException):
                auth.update_me(auth.UpdateProfileRequest(nombres="   "), db, user)


class AiAnalysisTests(_SqliteCase):
    def setUp(self):
        import deepseek_client as ds

        self.ds = ds
        self._saved = (ds.DEEPSEEK_API_KEY, ds.DAILY_LIMIT, ds.USER_DAILY_LIMIT, ds._blocked_until)
        ds.DEEPSEEK_API_KEY = "test"
        ds.DAILY_LIMIT = 100
        ds.USER_DAILY_LIMIT = 100
        ds._blocked_until = 0.0
        ds._user_usage.clear()
        self.calls = []

    def tearDown(self):
        ds = self.ds
        ds.DEEPSEEK_API_KEY, ds.DAILY_LIMIT, ds.USER_DAILY_LIMIT, ds._blocked_until = self._saved
        ds._user_usage.clear()

    def _publish(self, match_id: int, hours_ahead: float = 24) -> None:
        from models import PublishedPrediction

        with self.Session() as db:
            db.add(PublishedPrediction(
                provider_match_id=match_id, competition_code="PL",
                home_team="A", away_team="B",
                kickoff_at=datetime.now(timezone.utc) + timedelta(hours=hours_ahead),
                model_version="v1", features_source="model",
                markets={"1x2": {"home": 50, "draw": 25, "away": 25}},
                analysis="Texto por reglas",
            ))
            db.commit()

    def _get(self, match_id: int, user_id: int = 1, reply: str | None = "Texto IA"):
        def caller(home, away, summary):
            self.calls.append((home, away))
            return reply

        with self.Session() as db:
            return self.ds.get_match_analysis(
                match_id, user_id, db, caller=caller, summarize=lambda _r: "resumen",
                rules=lambda r: r.analysis,
            )

    def test_generates_once_and_reuses_stored_text(self):
        self._publish(5001)
        first = self._get(5001)
        second = self._get(5001, user_id=2)
        self.assertEqual((first["source"], first["text"]), ("ai", "Texto IA"))
        self.assertEqual(second["text"], "Texto IA")
        self.assertEqual(len(self.calls), 1)

    def test_unknown_match_returns_none(self):
        self.assertIsNone(self._get(999999))

    def test_started_match_falls_back_to_rules_without_calling(self):
        self._publish(5002, hours_ahead=-1)
        result = self._get(5002)
        self.assertEqual((result["source"], result["reason"]), ("rules", "started"))
        self.assertEqual(self.calls, [])

    def test_user_limit_then_daily_limit(self):
        self.ds.USER_DAILY_LIMIT = 1
        for match_id in (5003, 5004, 5005):
            self._publish(match_id)
        self.assertEqual(self._get(5003)["source"], "ai")
        self.assertEqual(self._get(5004)["reason"], "user_limit")

        self.ds.USER_DAILY_LIMIT = 100
        with self.Session() as db:
            self.ds.DAILY_LIMIT = self.ds._generated_today(db)
        self.assertEqual(self._get(5005, user_id=3)["reason"], "daily_limit")
        self.assertEqual(len(self.calls), 1)

    def test_provider_failure_is_not_stored(self):
        self._publish(5006)
        result = self._get(5006, reply=None)
        self.assertEqual((result["source"], result["reason"]), ("rules", "unavailable"))
        self.assertEqual(self._get(5006)["source"], "ai")  # se reintenta: no se guardó el fallo

    def test_stored_lookup_never_generates(self):
        self._publish(5008)
        with self.Session() as db:
            self.assertIsNone(self.ds.get_stored_analysis(5008, db))
            self.assertIsNone(self.ds.get_stored_analysis(999999, db))
        self.assertEqual(self.calls, [])
        self.assertEqual(self.ds._user_usage, {})

        self._get(5008)  # genera y guarda
        with self.Session() as db:
            stored = self.ds.get_stored_analysis(5008, db)
        self.assertEqual((stored["source"], stored["text"]), ("ai", "Texto IA"))
        self.assertEqual(len(self.calls), 1)

    def test_no_key_disables_generation(self):
        self.ds.DEEPSEEK_API_KEY = ""
        self._publish(5007)
        self.assertEqual(self._get(5007)["reason"], "disabled")
        self.assertEqual(self.calls, [])


if __name__ == "__main__":
    unittest.main()
