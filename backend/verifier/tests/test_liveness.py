import numpy as np

from verifier.liveness import check_sequence, yaw


def lm(nose_dx: float, tilt: float = 0.0):
    """5 landmarks for a face with eyes 60px apart; nose shifted by nose_dx * eye distance."""
    c, s = np.cos(tilt), np.sin(tilt)
    pts = np.array([[-30, 0], [30, 0], [nose_dx * 60, 30], [-20, 55], [20, 55]], float)
    rot = pts @ np.array([[c, -s], [s, c]]).T
    return rot + 200


def test_yaw_sign_and_tilt_invariance():
    assert yaw(lm(0.0)) == 0.0
    assert yaw(lm(0.3)) > 0.25
    assert yaw(lm(-0.3)) < -0.25
    assert abs(yaw(lm(0.0, tilt=0.4))) < 0.01


def frame(dx, faces=1, size=150):
    return {"faces": faces, "size": size, "yaw": yaw(lm(dx))}


def test_real_person_passes():
    r = check_sequence(["right", "center", "left"], [frame(-0.35), frame(0.02), frame(0.33)], [0.8, 1.0, 0.75], 0.4)
    assert r.passed, r


def test_photo_held_up_fails():
    r = check_sequence(["left", "center", "right"], [frame(0.0), frame(0.0), frame(0.01)], [0.9, 1, 0.9], 0.4)
    assert not r.passed and r.reason == "pose_left"


def test_wrong_order_fails():
    r = check_sequence(["left", "center", "right"], [frame(-0.35), frame(0.0), frame(0.35)], [0.9, 1, 0.9], 0.4)
    assert not r.passed


def test_two_people_or_swap_fails():
    r = check_sequence(["left", "center", "right"], [frame(0.35), frame(0.0, faces=2), frame(-0.35)], None, 0.4)
    assert r.reason == "multiple_faces"
    r = check_sequence(["left", "center", "right"], [frame(0.35), frame(0.0), frame(-0.35)], [0.2, 1, 0.9], 0.4)
    assert r.reason == "different_people"
