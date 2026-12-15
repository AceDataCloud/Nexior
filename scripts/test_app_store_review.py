import unittest
from unittest.mock import Mock, patch

from scripts.app_store_review import check, submit_for_review


def response(data=None, status=200, **extra):
    result = Mock(status_code=status, ok=status < 400, content=True, text=str(data))
    result.json.return_value = {"data": data, **extra}
    return result


def item(version):
    return {"relationships": {"appStoreVersion": {"data": {"id": version}}}}


class ReviewTest(unittest.TestCase):
    def test_apple_validation_reports_nested_missing_metadata(self):
        rejected = response({}, 409)
        rejected.json.return_value = {"errors": [{"code": "STATE_ERROR", "detail": "Cannot review",
            "meta": {"associatedErrors": {"/v1/ageRatingDeclarations/ref": [
                {"code": "ATTRIBUTE.REQUIRED", "detail": "Provide the missing age rating answer"}]}}}]}
        with self.assertRaisesRegex(RuntimeError, "Provide the missing age rating answer"):
            check(rejected)

    def test_prefers_existing_target_across_pages_over_empty_or_unrelated_drafts(self):
        session = Mock()
        session.get.side_effect = [
            response([{"id": "empty"}, {"id": "other"}], links={"next": "page2"}),
            response([]), response([item("other-version")]), response([{"id": "mine"}]),
            response([item("version")]), response([item("version")]),
            response({"attributes": {"state": "IN_REVIEW"}}),
        ]
        session.patch.return_value = response({})
        submit_for_review(session, "app", "version")
        self.assertEqual(session.get.call_args_list[0].kwargs["params"]["filter[state]"], "READY_FOR_REVIEW")
        session.post.assert_not_called()
        self.assertTrue(session.patch.call_args.args[0].endswith("/mine"))

    def test_conflict_after_creation_reuses_only_an_editable_draft(self):
        session = Mock()
        session.get.side_effect = [
            response([]), response([{"id": "draft"}]), response([]),
            response([item("version")]), response({"attributes": {"state": "WAITING_FOR_REVIEW"}}),
        ]
        session.post.side_effect = [response({}, 409), response({}, 201)]
        session.patch.return_value = response({})
        submit_for_review(session, "app", "version")
        self.assertEqual(session.post.call_count, 2)

    def test_does_not_submit_unrelated_items_after_conflict(self):
        session = Mock()
        session.get.side_effect = [response([{"id": "draft"}]), response([]),
                                   response([item("version"), {"relationships": {}}])]
        session.post.return_value = response({"detail": "Paid Apps Agreement must be updated"}, 409)
        with self.assertRaisesRegex(RuntimeError, "Paid Apps Agreement must be updated"):
            submit_for_review(session, "app", "version")
        session.patch.assert_not_called()

    @patch("scripts.app_store_review.time.sleep")
    def test_submit_fails_when_apple_leaves_the_version_in_draft(self, sleep):
        session = Mock()
        session.get.side_effect = [response([]), response([item("version")])] + [
            response({"attributes": {"state": "READY_FOR_REVIEW"}}) for _ in range(4)]
        session.post.side_effect = [response({"id": "new"}, 201), response({}, 201)]
        session.patch.return_value = response({})
        with self.assertRaisesRegex(RuntimeError, "READY_FOR_REVIEW"):
            submit_for_review(session, "app", "version")
