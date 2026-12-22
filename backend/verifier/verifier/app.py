"""
Sorevya verifier: reads an ID, runs the liveness challenge and matches faces.
Internal only: the API calls it over the Docker network with a shared secret.
Images live in memory for the length of one request and are never written to disk.

POST /verify   multipart:
  document   photo of the ID (front of a UK driving licence, or passport photo page)
  frame      one file per challenge pose, in order (repeat the field)
  poses      comma separated, e.g. "left,center,right"
  -> JSON { document, liveness, face }
"""
from __future__ import annotations

import hmac
import os
from datetime import date

import numpy as np
from starlette.applications import Starlette
from starlette.requests import Request
from starlette.responses import JSONResponse
from starlette.routing import Route

from .document import decode_image, read_document
from .face import MATCH_THRESHOLD, FaceEngine
from .liveness import check_sequence, yaw

SECRET = os.environ.get("VERIFIER_SECRET", "")
MAX_BYTES = 12 * 1024 * 1024
POSES = {"left", "right", "center"}

_engine: FaceEngine | None = None
_engine_error: str | None = None


def engine() -> FaceEngine | None:
    global _engine, _engine_error
    if _engine is None and _engine_error is None:
        try:
            _engine = FaceEngine()
        except Exception as e:  # models missing
            _engine_error = str(e)
    return _engine


def _iso(d: date | None):
    return d.isoformat() if d else None


async def verify(request: Request):
    if SECRET and not hmac.compare_digest(request.headers.get("x-verifier-secret", ""), SECRET):
        return JSONResponse({"error": "forbidden"}, status_code=403)
    form = await request.form(max_files=8, max_fields=10)
    doc = form.get("document")
    frames = [f for f in form.getlist("frame") if hasattr(f, "read")]
    poses = [p for p in str(form.get("poses", "")).split(",") if p]
    if not doc or not hasattr(doc, "read") or not frames or len(frames) != len(poses) or any(p not in POSES for p in poses):
        return JSONResponse({"error": "bad_request"}, status_code=400)

    doc_bytes = await doc.read()
    frame_bytes = [await f.read() for f in frames]
    if len(doc_bytes) > MAX_BYTES or any(len(b) > MAX_BYTES for b in frame_bytes):
        return JSONResponse({"error": "too_large"}, status_code=413)

    # 1) Document
    try:
        d = read_document(doc_bytes)
        doc_img = decode_image(doc_bytes)
        frame_imgs = [decode_image(b) for b in frame_bytes]
    except ValueError:
        return JSONResponse({"error": "not_an_image"}, status_code=400)

    out: dict = {
        "document": {
            "kind": d.kind,
            "birthDate": _iso(d.birth_date),
            "expiryDate": _iso(d.expiry_date),
            "country": d.issuing_country,
            "checks": d.checks,
            "valid": d.valid,
            "notes": d.notes,
        }
    }

    # 2) Faces: liveness across frames + match against the ID photo
    eng = engine()
    if eng is None:
        out["liveness"] = {"passed": False, "reason": "engine_unavailable"}
        out["face"] = {"passed": False, "reason": "engine_unavailable", "detail": _engine_error}
        return JSONResponse(out)

    frame_info, embeddings = [], []
    for img in frame_imgs:
        faces = eng.detect(img)
        f0 = faces[0] if faces else None
        frame_info.append({"faces": len(faces), "size": f0.size if f0 else 0, "yaw": yaw(f0.landmarks) if f0 else 0.0})
        embeddings.append(eng.embed(img, f0) if f0 is not None and len(faces) == 1 else None)

    center_idx = poses.index("center") if "center" in poses else 0
    ref = embeddings[center_idx]
    same = None
    if ref is not None and all(e is not None for e in embeddings):
        same = [eng.similarity(ref, e) for e in embeddings]
    live = check_sequence(poses, frame_info, same, MATCH_THRESHOLD)
    out["liveness"] = {"passed": live.passed, "reason": live.reason, "frames": live.per_frame}

    id_faces = eng.detect(doc_img)
    if not id_faces:
        out["face"] = {"passed": False, "reason": "no_face_on_document"}
    elif ref is None:
        out["face"] = {"passed": False, "reason": "no_face_in_selfie"}
    else:
        score = eng.similarity(eng.embed(doc_img, id_faces[0]), ref)
        out["face"] = {"passed": score >= MATCH_THRESHOLD, "score": round(score, 3), "threshold": MATCH_THRESHOLD}
    return JSONResponse(out)


async def health(_: Request):
    return JSONResponse({"ok": True, "faceEngine": engine() is not None})


app = Starlette(routes=[Route("/verify", verify, methods=["POST"]), Route("/health", health)])
