"""
UK (GB) photocard driving licence reading.

Field 3 holds the date of birth, 4b the expiry date, and field 5 the licence number.
The licence number itself encodes the date of birth (DVLA format):

    chars 1-5   surname (padded with 9s)
    char  6     decade digit of birth year
    chars 7-8   birth month (+50 for female holders)
    chars 9-10  birth day
    char  11    last digit of birth year
    chars 12-13 initials, 14 a digit, 15-16 check letters

So an edited date of birth no longer agrees with the licence number.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date

_LICENCE_RE = re.compile(r"\b([A-Z9]{5})\s?(\d)(\d{2})(\d{2})(\d)\s?([A-Z9]{2})\s?(\d)\s?([A-Z0-9]{2})\b")
_DATE = r"(\d{2})[.\-/ ](\d{2})[.\-/ ](\d{4})"


@dataclass
class LicenceResult:
    licence_number: str | None = None
    birth_date: date | None = None
    expiry_date: date | None = None
    surname_prefix: str | None = None
    checks: dict[str, bool] = field(default_factory=dict)

    @property
    def valid(self) -> bool:
        return bool(self.checks) and all(self.checks.values()) and self.birth_date is not None


def _to_date(d: str, m: str, y: str) -> date | None:
    try:
        return date(int(y), int(m), int(d))
    except ValueError:
        return None


# OCR confusions inside the licence number's digit positions
_FIX = str.maketrans({"O": "0", "D": "0", "Q": "0", "I": "1", "L": "1", "Z": "2", "S": "5", "B": "8"})


def _normalise(text: str) -> str:
    t = text.upper()
    # Fix digit-like letters only when surrounded by digits (e.g. "1O.O3.199O")
    t = re.sub(r"(?<=\d)[ODQILZSB](?=[\d.])|(?<=[\d.])[ODQILZSB](?=\d)", lambda m: m.group(0).translate(_FIX), t)
    return t


def licence_birth_parts(number: str) -> tuple[int, int, int, int] | None:
    """(decade digit, month, day, year digit) encoded in a licence number."""
    m = _LICENCE_RE.search(number)
    if not m:
        return None
    month = int(m.group(3))
    if month > 50:
        month -= 50
    return int(m.group(2)), month, int(m.group(4)), int(m.group(5))


def read_licence(text: str) -> LicenceResult:
    t = _normalise(text)
    out = LicenceResult()

    num = _LICENCE_RE.search(t.replace("\n", " "))
    if num:
        out.licence_number = "".join(num.groups())
        out.surname_prefix = num.group(1).rstrip("9")

    # Field 3: "3. 14.06.1992 UNITED KINGDOM". Field 4a/4b: issue/expiry.
    m3 = re.search(r"(?:^|\s)3\s*[.,]?\s*" + _DATE, t, re.M)
    m4b = re.search(r"4\s*[bB]\s*[.,]?\s*" + _DATE, t)
    dates = [_to_date(*d) for d in re.findall(_DATE, t)]
    dates = [d for d in dates if d]

    out.birth_date = _to_date(*m3.groups()) if m3 else None
    out.expiry_date = _to_date(*m4b.groups()) if m4b else None

    # Fallback: pick the date that agrees with the licence number.
    parts = licence_birth_parts(out.licence_number) if out.licence_number else None
    if not out.birth_date and parts:
        decade, month, day, ydigit = parts
        for d in dates:
            if (d.year // 10) % 10 == decade and d.year % 10 == ydigit and d.month == month and d.day == day:
                out.birth_date = d
                break
    if not out.expiry_date and dates:
        out.expiry_date = max(dates)

    out.checks["licence_number_found"] = out.licence_number is not None
    out.checks["birth_date_found"] = out.birth_date is not None
    if parts and out.birth_date:
        decade, month, day, ydigit = parts
        out.checks["birth_date_matches_licence_number"] = (
            (out.birth_date.year // 10) % 10 == decade
            and out.birth_date.year % 10 == ydigit
            and out.birth_date.month == month
            and out.birth_date.day == day
        )
    else:
        out.checks["birth_date_matches_licence_number"] = False
    return out
