import os
import unittest
from io import BytesIO
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

os.environ.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="sb_publishable_test")
from app import app
from grading import marks, validate, generate


class Studio(unittest.TestCase):
    def test_scoring(self):
        limits = marks("2، 3", 5)
        answer = {"mark": 2, "comment": "راجع الخطوات"}
        result = validate([answer, answer], limits)
        self.assertEqual(result["score"], "4")
        self.assertIn("⚠", result["feedback"])
        with self.assertRaises(ValueError):
            validate([answer], limits)
        with self.assertRaises(ValueError):
            validate([dict(answer, mark=4), answer], limits)
        with self.assertRaises(ValueError):
            marks("1,2", 5)

    @patch.dict(os.environ, GEMINI_API_KEY="fixture")
    @patch("grading.requests.post")
    def test_draft(self, post):
        db = MagicMock()
        work, drafts = MagicMock(), MagicMock()
        db.table.side_effect = {"submissions": work, "review_drafts": drafts}.__getitem__
        drafts.select.return_value.eq.return_value.execute.return_value.data = []
        work.select.return_value.eq.return_value.single.return_value.execute.return_value.data = dict(
            score=None, answer_text="", attachment_file_id="aa/bb/cc.jpg",
            assignments=dict(title="Quiz", instructions="", max_score=2,
                             marking_guides=dict(solution="42", rubric="", model_path=None, distribution="2")))
        db.storage.from_.return_value.download.return_value = b"\xff\xd8\xfftest"
        db.rpc.return_value.execute.return_value.data = False
        with self.assertRaises(PermissionError):
            generate(db, "a")
        post.assert_not_called()
        db.rpc.return_value.execute.return_value.data = True
        post.return_value.json.return_value = dict(candidates=[dict(content=dict(parts=[
            dict(text='[{"mark":1,"comment":"راجع الخطوات"}]')]))])
        generate(db, "a")
        drafts.insert.assert_called_once()
        work.update.assert_not_called()

    @patch("routes.learning.client_and_role")
    @patch("routes.auth.get_supabase_client")
    def test_export(self, auth, role):
        from openpyxl import load_workbook
        auth.return_value.auth.get_user.return_value.user = SimpleNamespace(id="a",email_confirmed_at=True)
        http = app.test_client()
        headers = {"Authorization":"Bearer test"}
        url = "/api/learning/export"
        role.return_value = (None,"student")
        self.assertEqual(http.post(url,headers=headers,json=[["test"]]).status_code,403)
        self.assertEqual(http.post("/api/learning/suggest/00000000-0000-0000-0000-000000000001",headers=headers).status_code,403)
        role.return_value = (None,"teacher")
        res = http.post(url,headers=headers,json=[["=1+1"]])
        self.assertEqual(load_workbook(BytesIO(res.data)).active["A1"].data_type,"s")

    @patch.dict(os.environ, DRIVE_TRACKED_PLAYER="1", GOOGLE_DRIVE_CLIENT_SECRET="fixture")
    @patch("routes.drive.get_authenticated_client")
    @patch("routes.drive.access_token",return_value="test")
    @patch("routes.drive.requests.get")
    @patch("routes.auth.get_supabase_client")
    def test_stream(self, auth, get, token, client):
        auth.return_value.auth.get_user.return_value.user = SimpleNamespace(id="a",email_confirmed_at=True)
        http = app.test_client()
        lesson = "00000000-0000-0000-0000-000000000001"
        url = "/api/drive/media/"+lesson+"/clip"
        self.assertEqual(http.get(url).status_code,401)
        res = http.post("/api/drive/playback",headers={"Authorization":"Bearer test"})
        self.assertIn("HttpOnly",res.headers["Set-Cookie"])
        rows = client.return_value.table.return_value.select.return_value.eq.return_value.execute.return_value
        rows.data = []
        self.assertEqual(http.get(url).status_code,403)
        rows.data = [dict(video_file_id="clip",materials=[],courses=dict(teacher_id="a"))]
        get.return_value.json.return_value = dict(appProperties=dict(lesson=lesson,teacher="a"),
            mimeType="video/mp4",permissions=[dict(type="user")])
        get.return_value.status_code = 206
        get.return_value.iter_content.return_value = [b"ok"]
        response = http.get(url, headers={"Range":"bytes=0-1"})
        self.assertEqual((response.status_code,response.data),(206,b"ok"))
        http.delete("/api/drive/media/session")
        self.assertEqual(http.get(url).status_code,401)
