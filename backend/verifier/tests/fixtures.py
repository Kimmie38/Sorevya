"""Synthetic (fake, clearly sample) documents for tests. No real person's data."""
from __future__ import annotations

import io

from PIL import Image, ImageDraw, ImageFont

from verifier.mrz import check_digit

MONO = "/usr/share/fonts/truetype/dejavu/DejaVuSansMono.ttf"
SANS = "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"


def _font(path: str, size: int):
    try:
        return ImageFont.truetype(path, size)
    except OSError:
        return ImageFont.load_default()


def _png(img: Image.Image) -> bytes:
    b = io.BytesIO()
    img.save(b, "JPEG", quality=90)
    return b.getvalue()


def make_mrz(surname="SPECIMEN", given="SAMPLE", number="925076473", dob="920614", sex="F", expiry="310101", country="GBR"):
    l1 = f"P<{country}{surname}<<{given}".ljust(44, "<")[:44]
    personal = "<" * 14
    parts = [number, check_digit(number), country, dob, check_digit(dob), sex, expiry, check_digit(expiry), personal, "0"]
    composite = number + check_digit(number) + dob + check_digit(dob) + expiry + check_digit(expiry) + personal + "0"
    l2 = "".join(parts) + check_digit(composite)
    return l1, l2


def passport_image(**kw) -> bytes:
    l1, l2 = make_mrz(**kw)
    img = Image.new("RGB", (1250, 880), (236, 232, 240))
    d = ImageDraw.Draw(img)
    d.rectangle([60, 120, 360, 520], fill=(180, 170, 190))  # photo area
    f = _font(SANS, 28)
    d.text((420, 120), "PASSPORT  SPECIMEN", fill=(40, 30, 60), font=f)
    d.text((420, 200), "Surname / Nom  SPECIMEN", fill=(40, 30, 60), font=f)
    d.text((420, 260), "Given names  SAMPLE", fill=(40, 30, 60), font=f)
    m = _font(MONO, 34)
    d.text((40, 720), l1, fill=(0, 0, 0), font=m)
    d.text((40, 780), l2, fill=(0, 0, 0), font=m)
    return _png(img)


def licence_image(dob="14.06.1992", number="SPECI906142SA9AB", expiry="01.03.2033") -> bytes:
    img = Image.new("RGB", (1300, 820), (214, 232, 214))
    d = ImageDraw.Draw(img)
    d.rectangle([50, 160, 400, 600], fill=(170, 190, 175))
    f = _font(SANS, 34)
    d.text((50, 40), "DRIVING LICENCE   UK", fill=(20, 60, 30), font=f)
    rows = [
        "1. SPECIMEN",
        "2. SAMPLE JANE",
        f"3. {dob} UNITED KINGDOM",
        "4a. 01.03.2023   4c. DVLA",
        f"4b. {expiry}",
        f"5. {number}  01",
        "8. 1 SAMPLE STREET, LONDON",
    ]
    for i, r in enumerate(rows):
        d.text((440, 160 + i * 62), r, fill=(10, 10, 10), font=f)
    return _png(img)


def phone_photo(b: bytes, angle=0, blur=0, scale=1.0, noise=0) -> bytes:
    """Make a clean document image look like a hand-held phone photo on a table."""
    import numpy as np
    from PIL import ImageFilter

    im = Image.open(io.BytesIO(b)).convert("RGB")
    bg = Image.new("RGB", (int(im.width * 1.3), int(im.height * 1.4)), (90, 80, 70))
    bg.paste(im, (int(im.width * 0.15), int(im.height * 0.2)))
    im = bg.rotate(angle, expand=True, fillcolor=(90, 80, 70))
    if blur:
        im = im.filter(ImageFilter.GaussianBlur(blur))
    im = im.resize((int(im.width * scale), int(im.height * scale)))
    a = np.array(im).astype(np.int16)
    if noise:
        a = np.clip(a + np.random.default_rng(1).normal(0, noise, a.shape), 0, 255)
    o = io.BytesIO()
    Image.fromarray(a.astype(np.uint8)).save(o, "JPEG", quality=80)
    return o.getvalue()
