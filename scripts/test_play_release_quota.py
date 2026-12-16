import unittest
from unittest.mock import Mock, patch

from scripts.play_release import list_track_releases


def response(status, message="", retry_after=None):
    item = Mock(status_code=status, headers={} if retry_after is None else {"Retry-After": str(retry_after)})
    item.json.return_value = {"error": {"message": message}}
    return item


class ReleaseQuotaTest(unittest.TestCase):
    @patch("scripts.play_release.time.sleep")
    def test_quota_retries_the_same_read_and_honors_retry_after(self, sleep):
        client = Mock()
        ok = response(200)
        client.get.side_effect = [response(403, "Listing releases quota exceeded.", 90), ok]
        self.assertIs(list_track_releases(client, "track-url"), ok)
        sleep.assert_called_once_with(90)
        self.assertEqual(client.get.call_args_list[0], client.get.call_args_list[1])

    @patch("scripts.play_release.time.sleep")
    def test_suspension_is_never_retried(self, sleep):
        client = Mock()
        client.get.return_value = response(403, "The app is suspended.")
        self.assertIs(list_track_releases(client, "track-url"), client.get.return_value)
        sleep.assert_not_called()
        client.get.assert_called_once()

    @patch("scripts.play_release.time.sleep")
    def test_quota_exhaustion_and_long_retry_after_fail_closed(self, sleep):
        client = Mock()
        client.get.return_value = response(429)
        self.assertEqual(list_track_releases(client, "track-url").status_code, 429)
        self.assertEqual(sleep.call_count, 4)
        sleep.reset_mock()
        client.get.return_value = response(429, retry_after=86400)
        self.assertEqual(list_track_releases(client, "track-url").status_code, 429)
        sleep.assert_not_called()
