import unittest
from unittest.mock import MagicMock, patch

import odds_client


def _response(status, data=None):
    resp = MagicMock(status_code=status, headers={})
    resp.json.return_value = data or []
    resp.raise_for_status.return_value = None
    return resp


class SupportedMarketsTests(unittest.TestCase):
    def setUp(self):
        odds_client._odds_cache.clear()
        odds_client._supported_markets.clear()

    def test_rejected_market_is_not_requested_again_after_cache_expires(self):
        calls = []

        def fake_get(url, params, timeout):
            calls.append(params["markets"])
            return _response(422) if "btts" in params["markets"] else _response(200, [{"id": "x"}])

        with (patch.object(odds_client, "ODDS_API_KEY", "test-key"),
              patch.object(odds_client.requests, "get", side_effect=fake_get)):
            self.assertEqual(odds_client.fetch_sport_odds("soccer_epl"), [{"id": "x"}])
            odds_client._odds_cache.clear()  # simula que caducó la caché de 15 min
            odds_client.fetch_sport_odds("soccer_epl")

        self.assertEqual(calls, ["h2h,totals,btts", "h2h,totals", "h2h,totals"])


if __name__ == "__main__":
    unittest.main()
