#!/usr/bin/env python3
"""Build the January 2027 promotion stills from the December set.

Every price changed this month, so each still is edited by Codex CLI image generation and only the
edited regions (red hanging tag, red price box) are pasted back onto the December original.
The target wording comes from data/price-list/current.json:

- 50% single-product promotion: tag "ลด 50% / N รอบบิลแรก", box = cheapest discounted month
- no promotion: the hanging tag is removed, box = regular monthly fee
- sound bars (50% paid up front): tag unchanged, box = monthly amount during those bills

Usage: uv run --with pillow,numpy,scipy python scripts/make-price-images-jan.py [FOLDER ...]
Requires a logged-in `codex` CLI. Already finished folders are skipped unless named.
"""
import json
import re
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

ROOT = Path(__file__).resolve().parents[1]
PREVIOUS = ROOT / 'public/images/products/promotions/dec-2026'
TARGET = ROOT / '.gen/Price list_Jan/unused'
WORK = ROOT / '.gen/jan_2027'
MODELS = {'WD516AN-WD518AN': 'WD516AN / WD518AN', 'STAGE301': 'LG xboom STAGE301',
          'STAGE501': 'LG xboom STAGE501'}

PROMPT = """Use your image generation tool to EDIT the attached image (do not redesign it).
The output must look identical to the input: same product photo, layout, fonts, colors, background and
every other text, same square size. Make only these changes:
{changes}
After generating, copy the resulting PNG to {out} and print that path. Do not modify any other file."""


def money(value):
    return f'{value:,.2f}'.replace('.00', '')


def targets():
    """Folder -> (tag, box). tag: number of 50% bills, 'remove' or 'keep'."""
    items = json.loads((ROOT / 'data/price-list/current.json').read_text())['items']
    source = (ROOT / 'lib/promotion-image-assets.ts').read_text()
    folders = re.findall(r'sourceFolder: "([^"]+)"', source)
    listed = set(re.findall(r'"model": "([^"]+)"', (ROOT / 'lib/subscription-campaign.ts').read_text()))
    result = {}
    for folder in folders:
        model = MODELS.get(folder, folder)
        if model not in listed:
            continue
        rows = [r for r in items if r['model'] == model and r['saleType'] == 'Subscription']
        discounted = [r for r in rows if r['bills'] and r['bills'][0]['amount'] < r['regularPrice']]
        if rows[0]['category'] == 'ซาวด์บาร์':
            result[folder] = ('keep', money(min(r['bills'][0]['amount'] for r in discounted)))
        elif discounted:
            best = min(discounted, key=lambda r: r['bills'][0]['amount'])
            result[folder] = (best['bills'][0]['to'], money(best['bills'][0]['amount']))
        else:
            result[folder] = ('remove', money(min(r['regularPrice'] for r in rows)))
    return result


def changes(tag, price, has_tag):
    lines = [f"- In the red price box at the bottom-right, the big price must read exactly '{price}.-' in the same "
             "font, color and position style (keep the heading above it, '/เดือน' and the line 'ไม่ล็อควงเงินบัตรเครดิต')."]
    if tag == 'remove':
        if has_tag:
            lines.append('- Remove the red hanging promotion tag and its rope completely; fill the area with the '
                         'same background so no trace remains.')
    elif tag != 'keep':
        lines.append("- The red hanging tag at the top must contain exactly: the header 'promotion', then large "
                     f"'ลด 50%', then a dashed divider, then '{tag} รอบบิลแรก'. No other lines or prices in the tag.")
    else:
        lines.append('- Do not touch the red hanging tag.')
    return '\n'.join(lines)


def largest_red(image, rows, cols):
    """Bounding box of the biggest red shape inside the given fractions of the image."""
    a = np.asarray(image).astype(int)
    red = (a[..., 0] > 170) & (a[..., 1] < 70) & (a[..., 2] < 70)
    h, w = red.shape
    window = np.zeros_like(red)
    window[int(h * rows[0]):int(h * rows[1]), int(w * cols[0]):int(w * cols[1])] = True
    labels, count = ndimage.label(red & window)
    if not count:
        return None
    sizes = ndimage.sum(np.ones_like(labels), labels, range(1, count + 1))
    index = int(np.argmax(sizes))
    if sizes[index] < 3000:
        return None
    ys, xs = ndimage.find_objects(labels)[index]
    return (xs.start, ys.start, xs.stop, ys.stop)


def tag_box(image):
    return largest_red(image, (0, 0.4), (0, 1))


def price_box(image):
    return largest_red(image, (0.55, 0.87), (0.45, 1))


def union(boxes, pad, size):
    boxes = [b for b in boxes if b]
    return (max(min(b[0] for b in boxes) - pad, 0), max(min(b[1] for b in boxes) - pad, 0),
            min(max(b[2] for b in boxes) + pad, size[0]), min(max(b[3] for b in boxes) + pad, size[1]))


def edit(folder, tag, price):
    source = PREVIOUS / f"{folder.lower().replace('.', '-')}__price-list-dec-2026.png"
    src = Image.open(source).convert('RGB')
    old_tag = tag_box(src)
    raw = WORK / f'{folder}-codex.png'
    raw.unlink(missing_ok=True)
    prompt = PROMPT.format(changes=changes(tag, price, bool(old_tag)), out=raw)
    log = WORK / f'{folder}.log'
    with log.open('w') as stream:
        subprocess.run(['codex', 'exec', '-s', 'workspace-write', '-C', str(ROOT), '--skip-git-repo-check',
                        '-i', str(source), '-'], input=prompt, text=True, stdout=stream,
                       stderr=subprocess.STDOUT, timeout=900)
    if not raw.is_file():
        return f'{folder}: ไม่ได้รูป (ดู {log})'
    gen = Image.open(raw).convert('RGB').resize(src.size, Image.LANCZOS)
    mask = Image.new('L', src.size, 0)
    mask.paste(255, union([price_box(src), price_box(gen)], 10, src.size))
    if tag == 'remove' and old_tag:
        box = union([old_tag], 24, src.size)
        mask.paste(255, (box[0], 0, box[2], box[3]))
    elif tag not in ('keep', 'remove'):
        mask.paste(255, union([old_tag, tag_box(gen)], 10, src.size))
    target = TARGET / folder / f'{folder}__Price-list_Jan.png'
    target.parent.mkdir(parents=True, exist_ok=True)
    Image.composite(gen, src, mask.filter(ImageFilter.GaussianBlur(3))).save(target)
    return f'{folder}: เสร็จ ป้าย={tag} ราคา={price}'


def main():
    WORK.mkdir(parents=True, exist_ok=True)
    wanted = targets()
    (WORK / 'targets.json').write_text(json.dumps(wanted, ensure_ascii=False, indent=2))
    only = sys.argv[1:]
    todo = only or [f for f in wanted if not (TARGET / f / f'{f}__Price-list_Jan.png').is_file()]
    print(f'{len(todo)} รูปต้องทำ', flush=True)
    with ThreadPoolExecutor(max_workers=5) as pool:
        for line in pool.map(lambda f: edit(f, *wanted[f]), todo):
            print(line, flush=True)


if __name__ == '__main__':
    main()
