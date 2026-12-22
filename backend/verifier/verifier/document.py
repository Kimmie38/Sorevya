"""Read a photo of an ID document: OCR, then MRZ (passport / ID card) or UK driving licence."""
from __future__ import annotations

from dataclasses import dataclass, field
from datetime import date

import cv2
import numpy as np
import pytesseract

from .licence import read_licence
from .mrz import find_mrz


@dataclass
class DocumentResult:
    kind: str  # "passport" | "id_card" | "driving_licence" | "unknown"
    birth_date: date | None = None
    expiry_date: date | None = None
    issuing_country: str | None = None
    checks: dict[str, bool] = field(default_factory=dict)
    notes: list[str] = field(default_factory=list)

    @property
    def valid(self) -> bool:
        return self.kind != "unknown" and self.birth_date is not None and bool(self.checks) and all(self.checks.values())


def decode_image(data: bytes) -> np.ndarray:
    img = cv2.imdecode(np.frombuffer(data, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("not an image")
    return img


def _order(pts: np.ndarray) -> np.ndarray:
    s = pts.sum(1)
    d = np.diff(pts, axis=1).ravel()
    return np.array([pts[np.argmin(s)], pts[np.argmin(d)], pts[np.argmax(s)], pts[np.argmax(d)]], np.float32)


def crop_card(img: np.ndarray) -> np.ndarray:
    """Find the document's outline and flatten it (fixes angle and perspective from a phone photo)."""
    h, w = img.shape[:2]
    scale = 800 / max(h, w)
    small = cv2.resize(img, (int(w * scale), int(h * scale)))
    gray = cv2.GaussianBlur(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    edges = cv2.dilate(cv2.Canny(gray, 40, 120), np.ones((3, 3), np.uint8))
    contours, _ = cv2.findContours(edges, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    area = small.shape[0] * small.shape[1]
    for c in sorted(contours, key=cv2.contourArea, reverse=True)[:5]:
        if cv2.contourArea(c) < 0.2 * area:
            break
        approx = cv2.approxPolyDP(c, 0.02 * cv2.arcLength(c, True), True)
        quad = approx.reshape(-1, 2).astype(np.float32) if len(approx) == 4 else cv2.boxPoints(cv2.minAreaRect(c)).astype(np.float32)
        quad = _order(quad / scale)
        wid = int(max(np.linalg.norm(quad[0] - quad[1]), np.linalg.norm(quad[3] - quad[2])))
        hei = int(max(np.linalg.norm(quad[0] - quad[3]), np.linalg.norm(quad[1] - quad[2])))
        if wid < 200 or hei < 120:
            break
        dst = np.array([[0, 0], [wid - 1, 0], [wid - 1, hei - 1], [0, hei - 1]], np.float32)
        return cv2.warpPerspective(img, cv2.getPerspectiveTransform(quad, dst), (wid, hei))
    return img


def rotate(img: np.ndarray, angle: float) -> np.ndarray:
    if not angle:
        return img
    h, w = img.shape[:2]
    m = cv2.getRotationMatrix2D((w / 2, h / 2), angle, 1.0)
    return cv2.warpAffine(img, m, (w, h), flags=cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)


def _prep(img: np.ndarray, width: int = 1600) -> np.ndarray:
    h, w = img.shape[:2]
    if w != width:
        img = cv2.resize(img, (width, int(h * width / w)), interpolation=cv2.INTER_CUBIC if w < width else cv2.INTER_AREA)
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    gray = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
    return gray


def _ocr(gray: np.ndarray, config: str = "--psm 6") -> str:
    return pytesseract.image_to_string(gray, lang="eng", config=config)


_MRZ_CFG = "--psm 6 -c tessedit_char_whitelist=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789<"


def _mrz_text(gray: np.ndarray) -> str:
    """OCR the bottom of the document with an MRZ character whitelist, a few ways (stops at the first that parses)."""
    h = gray.shape[0]
    bottom = gray[int(h * 0.6) :, :]
    big = cv2.resize(bottom, None, fx=1.5, fy=1.5, interpolation=cv2.INTER_CUBIC)
    out = []
    for c in (bottom, big, gray):
        for img in (cv2.threshold(c, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1], c):
            t = _ocr(img, _MRZ_CFG)
            out.append(t)
            r = find_mrz(t)
            if r and r.valid:
                return t
    return "\n".join(out)


def read_document(data: bytes, today: date | None = None) -> DocumentResult:
    today = today or date.today()
    img = decode_image(data)
    flat = crop_card(img)

    # Try the flattened card first, then small rotations (hand-held photos are rarely straight).
    attempts = [(flat, 0.0)] + [(flat, a) for a in (-3.0, 3.0, -6.0, 6.0, -9.0, 9.0)] + [(img, 0.0)]
    best: DocumentResult | None = None
    for base, angle in attempts:
        r = _read(_prep(rotate(base, angle)), today)
        if r.valid:
            return r
        if best is None or (r.kind != "unknown" and (best.kind == "unknown" or sum(r.checks.values()) > sum(best.checks.values()))):
            best = r
    return best  # type: ignore[return-value]


def _read(gray: np.ndarray, today: date) -> DocumentResult:
    # 1) Passport / ID card: machine readable zone with check digits
    mrz = find_mrz(_mrz_text(gray), today)
    if mrz and sum(mrz.checks.values()) >= len(mrz.checks) - 1:
        res = DocumentResult(
            kind="passport" if mrz.format == "TD3" else "id_card",
            birth_date=mrz.birth_date,
            expiry_date=mrz.expiry_date,
            issuing_country=mrz.issuing_country,
            checks={f"mrz_{k}": v for k, v in mrz.checks.items()},
        )
        res.checks["not_expired"] = bool(mrz.expiry_date and mrz.expiry_date >= today)
        return res

    # 2) UK driving licence
    text = _ocr(gray) + "\n" + _ocr(cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)[1])
    lic = read_licence(text)
    if lic.licence_number or lic.birth_date:
        res = DocumentResult(
            kind="driving_licence",
            birth_date=lic.birth_date,
            expiry_date=lic.expiry_date,
            issuing_country="GBR",
            checks=dict(lic.checks),
        )
        res.checks["not_expired"] = bool(lic.expiry_date and lic.expiry_date >= today)
        if not lic.expiry_date:
            res.notes.append("expiry date not read")
        return res

    return DocumentResult(kind="unknown", notes=["Couldn't read the document. Retake the photo in good light, flat, with all edges visible."])
