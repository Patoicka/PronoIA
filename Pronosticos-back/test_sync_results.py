"""La descarga compartida evita repetir solicitudes al proveedor."""

import os
import unittest
from unittest.mock import Mock, patch

# Sin .env (CI) basta una base en memoria: la prueba no consulta datos.
os.environ.setdefault("DATABASE_URL", "sqlite://")

from sync_results import fetch_finished_matches  # noqa: E402


class SyncResultsTests(unittest.TestCase):
    def test_fetches_each_competition_once(self):
        response = Mock()
        response.json.return_value = {"matches": [{"id": 1}]}
        with (patch("sync_results.os.getenv", return_value="test-token"),
              patch("sync_results.requests.get", return_value=response) as get):
            result = fetch_finished_matches(("PL", "PD"))
        self.assertEqual(result, {"PL": [{"id": 1}], "PD": [{"id": 1}]})
        self.assertEqual(get.call_count, 2)
        self.assertEqual(get.call_args_list[0].kwargs["params"], {"status": "FINISHED"})

    def test_provider_error_stops_cycle(self):
        response = Mock()
        response.raise_for_status.side_effect = RuntimeError("429")
        with (patch("sync_results.os.getenv", return_value="test-token"),
              patch("sync_results.requests.get", return_value=response) as get):
            with self.assertRaisesRegex(RuntimeError, "429"):
                fetch_finished_matches(("PL", "PD"))
        self.assertEqual(get.call_count, 1)


if __name__ == "__main__":
    unittest.main()
