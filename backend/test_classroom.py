import os
import unittest
from types import SimpleNamespace
from unittest.mock import patch, MagicMock

os.environ.update(SUPABASE_URL="https://example.supabase.co", SUPABASE_PUBLISHABLE_KEY="sb_publishable_test")
from app import app


class Classroom(unittest.TestCase):
    def setUp(self):
        self.http = app.test_client()
        self.header = {"Authorization": "Bearer test"}

    def test_public(self):
        for path in ["/", "/css/mark.svg", "/css/classroom.css", "/css/site.webmanifest", "/sw.js", "/js/classroom.js", "/api/config"]:
            with self.http.get(path) as response:
                self.assertEqual(response.status_code, 200)
        self.assertEqual(self.http.get("/api/drive/status").status_code, 401)
        self.assertEqual(self.http.post("/api/auth/signup", json={"role":"student"}).status_code, 400)

    @patch.dict(os.environ, GOOGLE_DRIVE_CLIENT_SECRET="local-test")
    @patch("routes.drive.requests")
    @patch("routes.drive.access_token", return_value="private-token")
    @patch("routes.drive.owned", return_value=True)
    @patch("routes.drive.client_and_role")
    @patch("routes.auth.get_supabase_client")
    def test_upload(self, auth, role, owned, token, google):
        auth.return_value.auth.get_user.return_value.user = SimpleNamespace(id="teacher",email_confirmed_at=True)
        client=MagicMock()
        role.return_value=(client,"student")
        url="/api/drive/upload-session"
        self.assertEqual(self.http.post(url,headers=self.header).status_code,403)
        role.return_value=(client,"teacher")
        google.post.return_value.headers={"Location":"private-session"}
        response=self.http.post(url,headers=self.header,json=dict(lesson_id="lesson",name="v.mp4",size=5,mime_type="video/mp4"))
        self.assertEqual(response.status_code,200)
        self.assertNotIn(b"private",response.data)
        headers={**self.header,"X-Upload":response.json["handle"]}
        google.put.return_value.status_code=308
        google.put.return_value.headers={"Range":"bytes=0-2"}
        chunk="/api/drive/chunk?start="
        self.assertEqual(self.http.put(chunk+"0",headers=headers,data=b"abc").json["offset"],3)
        google.put.return_value.status_code=201
        google.put.return_value.json.return_value={"id":"file"}
        self.assertEqual(self.http.put(chunk+"3",headers=headers,data=b"de").json["file_id"],"file")
        self.assertEqual(google.put.call_args.kwargs["headers"]["Content-Range"],"bytes 3-4/5")
        info=dict(name="v.mp4",size="5",mimeType="video/mp4",appProperties={"teacher":"teacher","lesson":"lesson"},permissions=[{"type":"anyone"}])
        google.get.return_value.json.return_value=info
        def register():
            return self.http.post("/api/drive/register-file",headers=self.header,json=dict(lesson_id="lesson",file_id="file"))
        self.assertEqual(register().status_code,403)
        info["permissions"]=[{"type":"user"}]
        self.assertEqual(register().status_code,200)
        client.table.return_value.update.assert_called_once()
        info.update(name="lesson.pdf",mimeType="application/pdf")
        self.assertEqual(register().status_code,200)
        client.table.return_value.insert.assert_called_once()
        owned.return_value=False
        self.assertEqual(register().status_code,403)

    @patch.dict(os.environ, GOOGLE_DRIVE_AUTO_VIEWER="1")
    @patch("routes.drive.requests")
    @patch("routes.drive.access_token", return_value="private-token")
    @patch("routes.drive.client_and_role")
    @patch("routes.auth.get_supabase_client")
    def test_verified_viewer(self, auth, role, token, google):
        auth.return_value.auth.get_user.return_value.user = SimpleNamespace(
            id="student", email="student@example.org", email_confirmed_at=True)
        client = MagicMock()
        role.return_value = client, "student"
        lessons = client.table.return_value.select.return_value.eq.return_value.execute.return_value
        def grant():
            return self.http.post("/api/drive/viewer", headers=self.header,
                                  json=dict(lesson_id="lesson", file_id="video", email="other@example.org"))
        lessons.data = []
        self.assertEqual(grant().status_code, 403)
        google.get.assert_not_called()
        lessons.data = [dict(video_file_id="video", materials=[], courses={"teacher_id":"owner"})]
        info = dict(appProperties={"teacher":"owner","lesson":"wrong"}, permissions=[{"type":"user"}])
        google.get.return_value.json.return_value = info
        self.assertEqual(grant().status_code, 403)
        google.post.assert_not_called()
        info["appProperties"]["lesson"] = "lesson"
        self.assertEqual(grant().status_code, 200)
        self.assertEqual(google.post.call_args.kwargs["json"],
                         dict(role="reader", type="user", emailAddress="student@example.org"))
        info["permissions"].append({"type":"user","emailAddress":"student@example.org"})
        self.assertEqual(grant().status_code, 200)
        google.post.assert_called_once()
