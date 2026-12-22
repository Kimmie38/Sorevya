"""
Active liveness: the server picks a random order of poses ("left", "right", "center"),
the app shows them one by one and captures a frame for each. We then check that:

  - every frame has exactly one real-sized face,
  - the head really turned the requested way in each frame (from facial landmarks),
  - all frames show the same person.

A printed photo or a screen held up to the camera can't turn its head on request,
and a pre-recorded video won't match a random order.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np

# Yaw is the nose offset from the eye midpoint, in units of the distance between the eyes.
# Frames are the raw (un-mirrored) camera image, so turning to YOUR left moves the nose to the image's right (+).
TURN_MIN = 0.22
CENTER_MAX = 0.12
MIN_FACE_PX = 90


def yaw(landmarks: np.ndarray) -> float:
    right_eye, left_eye, nose = landmarks[0], landmarks[1], landmarks[2]
    mid = (right_eye + left_eye) / 2
    eye_dist = float(np.linalg.norm(left_eye - right_eye))
    if eye_dist < 1e-3:
        return 0.0
    # Project onto the eye line so a tilted head doesn't count as a turn.
    axis = (left_eye - right_eye) / eye_dist
    return float(np.dot(nose - mid, axis) / eye_dist)


def pose_ok(pose: str, y: float) -> bool:
    if pose == "center":
        return abs(y) <= CENTER_MAX
    if pose == "left":
        return y >= TURN_MIN
    if pose == "right":
        return y <= -TURN_MIN
    return False


@dataclass
class LivenessResult:
    passed: bool
    per_frame: list[dict] = field(default_factory=list)
    reason: str | None = None


def check_sequence(poses: list[str], frames: list[dict], same_person: list[float] | None, same_threshold: float) -> LivenessResult:
    """
    frames: one dict per captured frame: {"faces": int, "size": px, "yaw": float}
    same_person: similarity of each frame to the "center" frame (None if not computed).
    """
    if len(frames) != len(poses):
        return LivenessResult(False, reason="frame_count")
    per = []
    for pose, f in zip(poses, frames):
        ok = f["faces"] == 1 and f["size"] >= MIN_FACE_PX and pose_ok(pose, f["yaw"])
        per.append({"pose": pose, "yaw": round(f["yaw"], 3), "faces": f["faces"], "ok": ok})
    if not all(p["ok"] for p in per):
        bad = next(p for p in per if not p["ok"])
        reason = "no_face" if bad["faces"] == 0 else "multiple_faces" if bad["faces"] > 1 else f"pose_{bad['pose']}"
        return LivenessResult(False, per, reason)
    # The turns must really differ (guards against a still photo passing "center" each time).
    yaws = [f["yaw"] for f in frames]
    if max(yaws) - min(yaws) < 2 * TURN_MIN:
        return LivenessResult(False, per, "no_movement")
    if same_person is not None and min(same_person) < same_threshold:
        return LivenessResult(False, per, "different_people")
    return LivenessResult(True, per)
