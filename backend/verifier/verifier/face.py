"""
Face detection (YuNet) and face matching (SFace), both open models from the OpenCV model zoo
(Apache-2.0), run locally with OpenCV. Nothing is sent anywhere.

Model files are downloaded when the Docker image is built (see Dockerfile):
  FACE_DETECT_MODEL  face_detection_yunet_2023mar.onnx
  FACE_MATCH_MODEL   face_recognition_sface_2021dec.onnx
"""
from __future__ import annotations

import os
from dataclasses import dataclass

import cv2
import numpy as np

# SFace cosine-similarity threshold for "same person" (OpenCV suggests 0.363; we're a bit stricter).
MATCH_THRESHOLD = float(os.environ.get("FACE_MATCH_THRESHOLD", "0.40"))


@dataclass
class Face:
    box: tuple[float, float, float, float]  # x, y, w, h
    landmarks: np.ndarray  # 5 x 2: right eye, left eye, nose tip, right mouth corner, left mouth corner
    score: float
    raw: np.ndarray  # the YuNet row (needed for alignCrop)

    @property
    def size(self) -> float:
        return min(self.box[2], self.box[3])


class FaceEngine:
    def __init__(self, detect_model: str | None = None, match_model: str | None = None):
        detect_model = detect_model or os.environ.get("FACE_DETECT_MODEL", "/models/face_detection_yunet_2023mar.onnx")
        match_model = match_model or os.environ.get("FACE_MATCH_MODEL", "/models/face_recognition_sface_2021dec.onnx")
        if not (os.path.exists(detect_model) and os.path.exists(match_model)):
            raise FileNotFoundError("Face models missing. Build the verifier Docker image or set FACE_DETECT_MODEL / FACE_MATCH_MODEL.")
        self.detector = cv2.FaceDetectorYN.create(detect_model, "", (320, 320), 0.8, 0.3, 5000)
        self.recognizer = cv2.FaceRecognizerSF.create(match_model, "")

    def detect(self, img: np.ndarray) -> list[Face]:
        h, w = img.shape[:2]
        scale = 1.0
        if max(h, w) > 1280:
            scale = 1280 / max(h, w)
            img = cv2.resize(img, (int(w * scale), int(h * scale)))
            h, w = img.shape[:2]
        self.detector.setInputSize((w, h))
        _, faces = self.detector.detect(img)
        out = []
        for row in faces if faces is not None else []:
            r = row.copy()
            r[:14] /= scale
            out.append(Face(box=tuple(r[:4]), landmarks=r[4:14].reshape(5, 2), score=float(r[14]), raw=r))
        out.sort(key=lambda f: f.size, reverse=True)
        return out

    def embed(self, img: np.ndarray, face: Face) -> np.ndarray:
        aligned = self.recognizer.alignCrop(img, face.raw)
        return self.recognizer.feature(aligned)

    def similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        return float(self.recognizer.match(a, b, cv2.FaceRecognizerSF_FR_COSINE))
