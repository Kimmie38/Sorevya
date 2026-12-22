from datetime import date

from tests.fixtures import licence_image, make_mrz, passport_image
from verifier.document import read_document
from verifier.licence import read_licence
from verifier.mrz import check_digit, find_mrz, parse_td3

TODAY = date(2026, 12, 22)


def test_check_digit_icao_example():
    # ICAO 9303 specimen: document number L898902C3 → check digit 6
    assert check_digit("L898902C3") == "6"
    assert check_digit("740812") == "2"


def test_mrz_valid_and_tampered():
    l1, l2 = make_mrz(dob="920614")
    r = parse_td3(l1, l2, TODAY)
    assert r.valid and r.birth_date == date(1992, 6, 14)
    # Change the birth year without fixing check digits → caught
    bad = l2[:13] + "08" + l2[15:]
    r2 = parse_td3(l1, bad, TODAY)
    assert not r2.checks["birth_date"] and not r2.valid


def test_mrz_found_in_noisy_text():
    l1, l2 = make_mrz()
    text = "PASSPORT\nrandom words\n" + l1.replace("<", " <", 3) + "\n" + l2 + "\n"
    r = find_mrz(text, TODAY)
    assert r is not None and r.format == "TD3"


def test_licence_number_crosscheck():
    good = read_licence("3. 14.06.1992 UNITED KINGDOM\n4b. 01.03.2033\n5. SPECI906142SA9AB")
    assert good.valid and good.birth_date == date(1992, 6, 14)
    female = read_licence("3. 14.06.1992 UNITED KINGDOM\n5. SPECI956142SA9AB")  # month + 50
    assert female.checks["birth_date_matches_licence_number"]
    tampered = read_licence("3. 14.06.2009 UNITED KINGDOM\n5. SPECI906142SA9AB")
    assert not tampered.checks["birth_date_matches_licence_number"]


def test_ocr_passport_image():
    r = read_document(passport_image(), TODAY)
    assert r.kind == "passport", r
    assert r.birth_date == date(1992, 6, 14)
    assert r.valid


def test_ocr_licence_image():
    r = read_document(licence_image(), TODAY)
    assert r.kind == "driving_licence", r
    assert r.birth_date == date(1992, 6, 14)
    assert r.checks["birth_date_matches_licence_number"]
    assert r.valid


def test_ocr_tampered_licence_image():
    r = read_document(licence_image(dob="14.06.2009"), TODAY)
    assert not r.valid


def test_expired_document():
    r = read_document(licence_image(expiry="01.03.2020"), TODAY)
    assert r.checks["not_expired"] is False


import pytest

from tests.fixtures import phone_photo

PHONE = [dict(angle=3), dict(angle=8), dict(angle=-12), dict(blur=1.2), dict(scale=0.6), dict(angle=4, blur=1, noise=8, scale=0.7)]


@pytest.mark.parametrize("kw", PHONE)
def test_licence_phone_photos(kw):
    r = read_document(phone_photo(licence_image(), **kw), TODAY)
    assert r.valid and r.birth_date == date(1992, 6, 14)


@pytest.mark.parametrize("kw", PHONE)
def test_passport_phone_photos(kw):
    r = read_document(phone_photo(passport_image(), **kw), TODAY)
    assert r.valid and r.birth_date == date(1992, 6, 14)
