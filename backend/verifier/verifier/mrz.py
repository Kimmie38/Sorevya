"""
Machine Readable Zone (MRZ) parsing for passports (TD3, 2 x 44) and ID cards (TD1, 3 x 30),
following ICAO Doc 9303. Every field has a check digit, so OCR mistakes and edited
dates are caught: if a check digit fails, the document is not trusted.
"""
from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import date

_WEIGHTS = (7, 3, 1)


def _value(c: str) -> int:
    if c.isdigit():
        return int(c)
    if "A" <= c <= "Z":
        return ord(c) - 55  # A=10 … Z=35
    return 0  # '<' filler


def check_digit(field: str) -> str:
    return str(sum(_value(c) * _WEIGHTS[i % 3] for i, c in enumerate(field)) % 10)


def _ok(field: str, digit: str) -> bool:
    return digit.isdigit() and check_digit(field) == digit


def _date(yymmdd: str, *, future: bool, today: date) -> date | None:
    if not re.fullmatch(r"\d{6}", yymmdd):
        return None
    yy, mm, dd = int(yymmdd[:2]), int(yymmdd[2:4]), int(yymmdd[4:])
    century = 2000
    if future:
        # Expiry dates: assume within the next 50 years.
        if 2000 + yy < today.year - 50:
            century = 2100
    elif 2000 + yy > today.year:
        # Birth dates can't be in the future.
        century = 1900
    try:
        return date(century + yy, mm, dd)
    except ValueError:
        return None


@dataclass
class MrzResult:
    format: str  # "TD3" passport or "TD1" ID card
    document_type: str
    issuing_country: str
    document_number: str
    nationality: str
    birth_date: date | None
    expiry_date: date | None
    sex: str
    surname: str
    given_names: str
    checks: dict[str, bool]

    @property
    def valid(self) -> bool:
        return all(self.checks.values()) and self.birth_date is not None and self.expiry_date is not None


# Common OCR confusions in numeric positions
_DIGIT_FIX = str.maketrans({"O": "0", "Q": "0", "D": "0", "I": "1", "L": "1", "Z": "2", "S": "5", "B": "8", "G": "6"})


def _digits(s: str) -> str:
    return s.translate(_DIGIT_FIX)


def _digits_l2(b: str) -> str:
    """Fix letter/digit OCR confusions in the numeric parts of a TD3 line 2."""
    if len(b) < 28:
        return b
    return b[:9] + _digits(b[9]) + b[10:13] + _digits(b[13:20]) + b[20] + _digits(b[21:28]) + b[28:]


def _names(s: str) -> tuple[str, str]:
    parts = s.split("<<", 1)
    surname = parts[0].replace("<", " ").strip()
    given = parts[1].replace("<", " ").strip() if len(parts) > 1 else ""
    return surname, re.sub(r"\s+", " ", given)


def parse_td3(l1: str, l2: str, today: date | None = None) -> MrzResult:
    today = today or date.today()
    number, number_cd = l2[0:9], _digits(l2[9])
    dob, dob_cd = _digits(l2[13:19]), _digits(l2[19])
    exp, exp_cd = _digits(l2[21:27]), _digits(l2[27])
    personal, personal_cd = l2[28:42], _digits(l2[42])
    composite_cd = _digits(l2[43])
    composite = number + number_cd + dob + dob_cd + exp + exp_cd + personal + personal_cd
    surname, given = _names(l1[5:44])
    return MrzResult(
        format="TD3",
        document_type=l1[0:2].replace("<", ""),
        issuing_country=l1[2:5].replace("<", ""),
        document_number=number.replace("<", ""),
        nationality=l2[10:13].replace("<", ""),
        birth_date=_date(dob, future=False, today=today),
        expiry_date=_date(exp, future=True, today=today),
        sex=l2[20],
        surname=surname,
        given_names=given,
        checks={
            "number": _ok(number, number_cd),
            "birth_date": _ok(dob, dob_cd),
            "expiry_date": _ok(exp, exp_cd),
            "personal": _ok(personal, personal_cd) or (personal.strip("<") == "" and personal_cd in ("0", "<")),
            "composite": _ok(composite, composite_cd),
        },
    )


def parse_td1(l1: str, l2: str, l3: str, today: date | None = None) -> MrzResult:
    today = today or date.today()
    number, number_cd = l1[5:14], _digits(l1[14])
    dob, dob_cd = _digits(l2[0:6]), _digits(l2[6])
    exp, exp_cd = _digits(l2[8:14]), _digits(l2[14])
    composite = l1[5:30] + l2[0:7] + l2[8:15] + l2[18:29]
    composite_cd = _digits(l2[29])
    surname, given = _names(l3)
    return MrzResult(
        format="TD1",
        document_type=l1[0:2].replace("<", ""),
        issuing_country=l1[2:5].replace("<", ""),
        document_number=number.replace("<", ""),
        nationality=l2[15:18].replace("<", ""),
        birth_date=_date(dob, future=False, today=today),
        expiry_date=_date(exp, future=True, today=today),
        sex=l2[7],
        surname=surname,
        given_names=given,
        checks={
            "number": _ok(number, number_cd),
            "birth_date": _ok(dob, dob_cd),
            "expiry_date": _ok(exp, exp_cd),
            "composite": _ok(composite, composite_cd),
        },
    )


def _clean(line: str) -> str:
    line = line.upper().replace(" ", "").replace("«", "<").replace("‹", "<")
    return re.sub(r"[^A-Z0-9<]", "<", line)


def find_mrz(text: str, today: date | None = None) -> MrzResult | None:
    """Find and parse an MRZ in OCR text. Returns the best (valid if possible) result."""
    lines = [_clean(l) for l in text.splitlines()]
    lines = [l for l in lines if len(l) >= 15 and l.count("<") >= 1]
    candidates: list[MrzResult] = []
    for i in range(len(lines) - 1):
        a, b = lines[i], lines[i + 1]
        # TD3: line 1 is mostly names + filler (OCR often drops '<'), so only line 2 must be near full length.
        if a.startswith("P") and 36 <= len(b) <= 46 and re.match(r"^[A-Z0-9<]{9}\d[A-Z<]{3}\d{7}[MFX<]\d{7}", _digits_l2(b)):
            b = _digits_l2(b)
            if len(b) < 44:
                # Re-pad the optional personal-number field that OCR collapsed.
                b = b[:28] + b[28:-2].ljust(14, "<") + b[-2:]
            candidates.append(parse_td3(a[:44].ljust(44, "<"), b[:44].ljust(44, "<"), today))
        if i + 2 < len(lines) and all(28 <= len(x) <= 32 for x in (a, b, lines[i + 2])) and a[0] in "ACI":
            candidates.append(parse_td1(a[:30].ljust(30, "<"), b[:30].ljust(30, "<"), lines[i + 2][:30].ljust(30, "<"), today))
    if not candidates:
        return None
    candidates.sort(key=lambda r: sum(r.checks.values()), reverse=True)
    return candidates[0]
