import unittest
from unittest.mock import MagicMock

from homework_review import review_input, save_suggestion


class ReviewTests(unittest.TestCase):
    def setUp(self):
        self.client = MagicMock()
        self.work = dict(student_id="private", answer_text="42", attachment_file_id=None,
                         assignments=dict(title="Task", instructions="Compute", max_score=10,
                                          marking_guides=dict(solution="42", rubric="Show steps")))
        self.client.table.return_value.select.return_value.eq.return_value.execute.return_value.data = [self.work]
        self.context = review_input(self.client, "attempt")

    def test_draft_only(self):
        self.assertNotIn("student_id", self.context)
        save_suggestion(self.client, "attempt", self.context, dict(score=0, feedback="Check the steps"))
        self.client.table.assert_called_with("review_drafts")
        self.client.table.return_value.insert.assert_called_once_with(
            dict(submission_id="attempt", score="0", feedback="Check the steps", source="agent"))
        self.client.table.return_value.update.assert_not_called()

    def test_invalid(self):
        for score in [-1, 11, 0.001, "NaN", True, None]:
            with self.assertRaises(ValueError):
                save_suggestion(self.client, "attempt", self.context, dict(score=score, feedback="review"))
        self.work["assignments"]["instructions"]="changed"
        with self.assertRaises(ValueError):
            save_suggestion(self.client, "attempt", self.context, dict(score=3, feedback="review"))
        self.work["attachment_file_id"]="private-path"
        with self.assertRaises(ValueError):
            review_input(self.client, "attempt")
        self.client.table.return_value.insert.assert_not_called()
