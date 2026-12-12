import unittest
from unittest.mock import patch

import api_client


class FixtureFailureTests(unittest.TestCase):
    def test_failed_fetch_is_not_cached_and_strict_fetch_fails(self):
        api_client._fixtures_cache.clear()
        with patch.object(api_client, "_fetch_upcoming_from_api", side_effect=[([], 1, False), ([], 1, True)]) as upstream:
            self.assertEqual(api_client.fetch_upcoming_matches(140, strict=False), [])
            self.assertEqual(len(api_client._fixtures_cache), 0)
            self.assertEqual(api_client.fetch_upcoming_matches(140, strict=True), [])
            self.assertEqual(upstream.call_count, 2)
        api_client._fixtures_cache.clear()
        with patch.object(api_client, "_fetch_upcoming_from_api", return_value=([], 1, False)):
            with self.assertRaises(RuntimeError):
                api_client.fetch_upcoming_matches(140, strict=True)


if __name__ == "__main__":
    unittest.main()
