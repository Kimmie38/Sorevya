from starlette.testclient import TestClient

from tests.fixtures import licence_image
from verifier import app as appmod


def test_verify_without_face_models_reads_document(monkeypatch):
    monkeypatch.setattr(appmod, "SECRET", "s3cret")
    c = TestClient(appmod.app)
    files = [("document", ("id.jpg", licence_image(), "image/jpeg"))] + [("frame", (f"f{i}.jpg", licence_image(), "image/jpeg")) for i in range(3)]
    r = c.post("/verify", headers={"x-verifier-secret": "s3cret"}, data={"poses": "left,center,right"}, files=files)
    assert r.status_code == 200, r.text
    j = r.json()
    assert j["document"]["kind"] == "driving_licence"
    assert j["document"]["birthDate"] == "1992-06-14"
    # No models in the test environment → face checks report the engine as unavailable (never a false pass)
    assert j["face"]["passed"] is False


def test_secret_required(monkeypatch):
    monkeypatch.setattr(appmod, "SECRET", "s3cret")
    r = TestClient(appmod.app).post("/verify", data={"poses": "left"})
    assert r.status_code == 403
