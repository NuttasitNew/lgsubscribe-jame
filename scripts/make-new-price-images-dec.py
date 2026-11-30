#!/usr/bin/env python3
"""Create December promotion stills for models that have no earlier still.

Codex CLI gets two images: an existing still of the same category (design reference) and the
official LG packshot of the exact SKU (product reference), plus the exact copy. The shared footer
is then pasted from the reference so it stays pixel-identical across the set.

Usage: python scripts/make-new-price-images-dec.py [FOLDER ...]   # no args = all JOBS
Requires pillow and a logged-in `codex` CLI. Packshots come from outputs/dec-2026/packshots/sources.json.
"""
import json
import subprocess
import sys
from pathlib import Path

from PIL import Image, ImageChops, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PREVIOUS = ROOT / '.gen/Price list_Nov/used'
TARGET_SET = ROOT / '.gen/Price list_Dec/unused'
WORK = ROOT / '.gen/dec_2026/new'
SOURCES = ROOT / 'outputs/dec-2026/packshots/sources.json'
def footer_top(image):
    """First row of the red footer band, read down the left edge."""
    px = image.load()
    y = image.height - 1
    while y > 900 and px[3, y][0] > 150 and px[3, y][1] < 80:
        y -= 1
    return y + 1


def ref(folder):
    return PREVIOUS / folder / f'{folder}__Price-list_Nov.png'

TAG_FIRST_BILL = lambda months: ['promotion', 'บิลแรก', '149.-', 'ลด 50%', f'อีก {months} รอบบิล']
# Folder -> design reference, tag lines (top to bottom), price box main number. Copy comes from sources.json.
JOBS = {
    'FX1414R2KA.AEBPETH': (ref('FV1413S2BA.ABLPETH'), TAG_FIRST_BILL(5), '149.-'),
    'FX1414S2KA.AEBPETH': (ref('FV1413S2BA.ABLPETH'), TAG_FIRST_BILL(5), '149.-'),
}
COPY = {}
EXTRA_IMAGES = {}
EXTRA_PRODUCT = {}

PROMPT = """Use your image generation tool to create ONE new square promotional image (1254x1254).
Image 1 is the DESIGN REFERENCE: copy its design exactly — warm beige background with the large soft
white circle, round cream podium, red hanging tag with rope at the same place and style, title /
subtitle / bullet typography, sizes and positions, the red "เริ่มต้น ... /เดือน ไม่ล็อควงเงินบัตรเครดิต"
price box, and the red LG Subscribe footer. It must look like part of the same series.
Image 2 is the PRODUCT: place this exact product on the podium in place of image 1's product. Reproduce
it faithfully — same shape, proportions, color, doors/panels, handles, display and logo positions.
Do not invent, add or remove product features. {extra}

Use exactly this Thai text, spelled exactly as given:
- Red hanging tag lines, top to bottom: {tag}
- Title: {title}
- Subtitle: {subtitle}
- Bullets (each starts with •): {bullets}
- Price box: "เริ่มต้น" above, big "{price}" with small "/เดือน", then "ไม่ล็อควงเงินบัตรเครดิต"
- Footer: identical to image 1.
No other text anywhere. After generating, copy the PNG to {out} and print that path.
Do not modify any other file."""


def trimmed(path, folder):
    """Packshot with its white margin removed, so the product fills the reference image."""
    image = Image.open(path).convert('RGB')
    box = ImageChops.difference(image, Image.new('RGB', image.size, 'white')).point(lambda v: 255 if v > 12 else 0).getbbox()
    out = WORK / f'{folder}-{Path(path).stem}-trim.png'
    image.crop(box).save(out)
    return out


def build(folder, source):
    reference, tag, price = JOBS[folder]
    title, subtitle, bullets = COPY.get(folder, (source['title'], source['subtitle'], source['bullets']))
    raw = WORK / f'{folder}-codex.png'
    raw.unlink(missing_ok=True)
    prompt = PROMPT.format(extra=EXTRA_PRODUCT.get(folder, ''), tag=' / '.join(f'"{t}"' for t in tag),
                           title=title, subtitle=subtitle or source['subtitle'],
                           bullets=' ; '.join(f'"{b}"' for b in bullets), price=price, out=raw)
    images = [reference, trimmed(SOURCES.parent / Path(source['file']).name, folder)]
    if folder in EXTRA_IMAGES:
        images.append(trimmed(EXTRA_IMAGES[folder], folder))
    subprocess.run(['codex', 'exec', '-s', 'workspace-write', '-C', str(ROOT), '--skip-git-repo-check',
                    *[arg for image in images for arg in ('-i', str(image))], '-'],
                   input=prompt, text=True, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    assert raw.is_file(), f'Codex produced no image for {folder}'
    ref_img = Image.open(reference).convert('RGB')
    gen = Image.open(raw).convert('RGB')
    if gen.size != ref_img.size:
        gen = gen.resize(ref_img.size, Image.LANCZOS)
    # Paste the series footer from the reference so every still shares the exact same band,
    # but only when Codex drew the band at the same height (otherwise two edges would show).
    out = gen
    top_ref, top_gen = footer_top(ref_img), footer_top(gen)
    if abs(top_ref - top_gen) <= 3:
        mask = Image.new('L', ref_img.size, 0)
        mask.paste(255, (0, top_ref + 4, ref_img.width, ref_img.height))
        out = Image.composite(ref_img, gen, mask.filter(ImageFilter.GaussianBlur(2)))
    else:
        print(f'  footer kept as generated ({folder}: ref {top_ref}, gen {top_gen})')
    target = TARGET_SET / folder / f'{folder}__Price-list_Dec.png'
    target.parent.mkdir(parents=True, exist_ok=True)
    out.save(target)
    return target


def main():
    sources = {s['sku']: s for s in json.loads(SOURCES.read_text())}
    WORK.mkdir(parents=True, exist_ok=True)
    for folder in sys.argv[1:] or JOBS:
        source = sources.get(folder)
        if not source or not source.get('matchesPdf'):
            print('skip', folder, '(no verified packshot)')
            continue
        print('built', build(folder, source), flush=True)


if __name__ == '__main__':
    main()
