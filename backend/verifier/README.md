# Sorevya verifier (in-house age check)

A small Python service the API calls to check someone's age from their ID and a live selfie.
It runs **only inside your server** (no public port) and never stores images: they're in memory for one request.

| Step | How |
|---|---|
| Read the ID | Tesseract OCR. **Passport** → the 2-line machine-readable code (MRZ); every field has an ICAO check digit, so an edited date fails. **UK driving licence** → field 3 (date of birth) and 4b (expiry), cross-checked against the licence number, which encodes the date of birth. |
| Live check | The API picks a random order of poses (left / right / straight). One frame per pose. Face landmarks (YuNet) show whether the head really turned that way. A photo or screen held up can't follow a random order. |
| Same person | Face embeddings (SFace) compare every frame with each other and with the photo on the ID. |
| Decision (API side) | Pass only if the ID reads cleanly and isn't expired, its date of birth equals the one given at sign-up, they're 18+, the live check passed and the face matches. Under 18 → refused and the account suspended for the safety team. Anything unsure → **moderator review** (images kept encrypted for up to 7 days, then deleted). |

## Run

```bash
docker compose up -d --build verifier      # from backend/, with VERIFIER_SECRET in .env
```

Local without Docker (needs `tesseract-ocr` installed):

```bash
cd backend/verifier
pip install -r requirements.txt
./download_models.sh
FACE_DETECT_MODEL=models/face_detection_yunet_2023mar.onnx FACE_MATCH_MODEL=models/face_recognition_sface_2021dec.onnx \
VERIFIER_SECRET=dev-secret uvicorn verifier.app:app --port 8000
python -m pytest -q        # 27 tests: MRZ check digits, licence cross-check, phone-photo angles/blur, liveness rules, API
```

Then in `backend/.env`: `AGE_PROVIDER=inhouse`, `VERIFIER_URL=http://localhost:8000`, `VERIFIER_SECRET=dev-secret`,
`AGE_REVIEW_KEY=$(openssl rand -base64 32)`.

## Before going live (please read)

- **Test with real IDs.** The tests use generated sample documents. Try real passports and licences (with permission) in different light and on different phones, and tune `FACE_MATCH_THRESHOLD` (default 0.40) using the scores you see in the review queue.
- **Ofcom.** Photo-ID matching is an accepted method, but you must be able to show it's accurate, robust, reliable and fair. Keep a log of test results and of the review queue outcomes.
- **UK GDPR.** ID images and face data are special-category data. Do a DPIA, explain the check in the privacy notice, keep only pass/fail, and keep the review window short.
- **Limits.** This checks that the ID's data is consistent and that a live person matching the photo is present. It does not detect every high-quality forgery (holograms, chip reading). The review queue and reports are the backstop.
