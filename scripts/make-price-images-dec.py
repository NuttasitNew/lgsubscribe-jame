#!/usr/bin/env python3
"""Build the December canonical promotion stills from November's set.

Unchanged models copy last month's still. Changed models are edited by Codex CLI
image generation, then only the edited region (the red hanging tag) is pasted
back onto the original so the rest of the image stays pixel-identical.

Usage: python scripts/make-price-images-dec.py [MODEL ...]   # no args = all EDITS
Requires pillow/numpy/openpyxl and a logged-in `codex` CLI.
"""
import json
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
from openpyxl import load_workbook
from PIL import Image, ImageFilter

ROOT = Path(__file__).resolve().parents[1]
PREVIOUS_SET = ROOT / '.gen/Price list_Nov/used'
PREVIOUS_SUFFIX = '__Price-list_Nov.png'
TARGET_SET = ROOT / '.gen/Price list_Dec/unused'
TARGET_SUFFIX = '__Price-list_Dec.png'
WORK = ROOT / '.gen/dec_2026'
WORKBOOK = ROOT / 'outputs/dec-2026/Price list_Dec.xlsx'
FOLDERS = {'WD516AN / WD518AN': 'WD516AN-WD518AN', 'LG xboom Grab': 'GRAB', 'LG xboom Bounce': 'BOUNCE',
           'LG xboom STAGE301': 'STAGE301', 'LG xboom STAGE501': 'STAGE501'}

# Folder -> change on the red hanging tag. Reviewed against the December workbook (เทียบพฤศจิกายน sheet).
EDITS = {
    'GC-B52APGAM.ADHPLMT': "the last line 'อีก 2 รอบบิล' must become 'อีก 5 รอบบิล' (keep 'promotion', 'บิลแรก', '149.-', 'ลด 50%')",
    'AS25GCBY0.ABAE': "the last line 'อีก 2 รอบบิล' must become 'อีก 5 รอบบิล' (keep 'promotion', 'บิลแรก', '149.-', 'ลด 50%')",
    'AS65GDBY0.ABAE': "the last line 'อีก 2 รอบบิล' must become 'อีก 5 รอบบิล' (keep 'promotion', 'บิลแรก', '149.-', 'ลด 50%')",
    'AS10GDBY0.ABAE': "the last line 'อีก 2 รอบบิล' must become 'อีก 5 รอบบิล' (keep 'promotion', 'บิลแรก', '149.-', 'ลด 50%')",
    'WT1410NHEG.ABGPQTH': "remove the two bottom lines 'ลด 50%' and 'อีก 11 รอบบิล' and the dashed divider above them;"
                          " keep 'promotion', 'บิลแรก', '149.-' and make the red tag shorter from the bottom so it ends"
                          " just below '149.-' with the same padding; keep its top, rope, width and style",
    # Dec: ADV50%(12M) → bills 1-12 cost 99.50 (floored to 99 like STAGE501's 224 = 449/2).
    'STAGE301': "the last line '24 รอบบิลแรก' must become '12 รอบบิลแรก' (keep 'promotion', 'ลด 50%'). ALSO, in the"
                " red price box at the bottom-right, change the big white price '149.-' to '99.-' in the same font, size"
                " and position style (keep 'เริ่มต้น', '/เดือน' and 'ไม่ล็อควงเงินบัตรเครดิต')",
}
# Models whose price box changes too: paste that region back as well.
BOX_EDITS = {'STAGE301'}
REUSE = {}

PROMPT = """Use your image generation tool to EDIT the attached image (do not redesign it).
The output must look identical to the input: same product photo, layout, fonts, colors, background and
every other text, same square size. Make exactly one change, inside the red hanging promotion tag
at the top-left area: {change}.
{box_rule}
After generating, copy the resulting PNG to {out} and print that path. Do not modify any other file."""


def folder_for(model):
    return FOLDERS.get(model, model)


def box_region(*images):
    """Red price box at the bottom-right (above the red footer band)."""
    red = np.zeros(images[0].size[::-1], bool)
    for image in images:
        a = np.asarray(image).astype(int)
        red |= (a[..., 0] > 170) & (a[..., 1] < 70) & (a[..., 2] < 70)
    h, w = red.shape
    red[:int(h * 0.55)] = False
    red[int(h * 0.87):] = False  # footer band
    red[:, :int(w * 0.5)] = False
    ys, xs = np.where(red)
    return (xs.min() - 10, ys.min() - 10, xs.max() + 10, ys.max() + 10)


def tag_mask(*images):
    """Red hanging-tag region (union across images, so a taller tag is covered), feathered."""
    red = np.zeros(images[0].size[::-1], bool)
    for image in images:
        a = np.asarray(image).astype(int)
        red |= (a[..., 0] > 170) & (a[..., 1] < 70) & (a[..., 2] < 70)
    red[500:] = False  # the tag lives in the top band; the price box and footer are below
    ys, xs = np.where(red)
    box = (xs.min() - 10, ys.min() - 10, xs.max() + 10, ys.max() + 10)
    mask = Image.new('L', images[0].size, 0)
    mask.paste(255, box)
    return mask.filter(ImageFilter.GaussianBlur(3)), box


def edit(folder):
    change = EDITS[folder]
    source = PREVIOUS_SET / folder / f'{folder}{PREVIOUS_SUFFIX}'
    raw = WORK / f'{folder}-codex.png'
    raw.unlink(missing_ok=True)
    box_rule = ('Besides that, only the price box change described above is allowed.' if folder in BOX_EDITS
                else 'Do not touch the price box at the bottom-right or any other text.')
    prompt = PROMPT.format(change=change, out=raw, box_rule=box_rule)
    subprocess.run(['codex', 'exec', '-s', 'workspace-write', '-C', str(ROOT), '--skip-git-repo-check',
                    '-i', str(source), '-'], input=prompt, text=True, check=True,
                   stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    assert raw.is_file(), f'Codex produced no image for {folder}'
    src = Image.open(source).convert('RGB')
    gen = Image.open(raw).convert('RGB')
    if gen.size != src.size:
        gen = gen.resize(src.size, Image.LANCZOS)
    mask, box = tag_mask(src, gen)
    if folder in BOX_EDITS:
        box2 = box_region(src, gen)
        extra = Image.new('L', src.size, 0)
        extra.paste(255, box2)
        mask = Image.composite(Image.new('L', src.size, 255), mask, extra.filter(ImageFilter.GaussianBlur(3)))
        out_box = box2
    out = Image.composite(gen, src, mask)
    target = TARGET_SET / folder / f'{folder}{TARGET_SUFFIX}'
    target.parent.mkdir(parents=True, exist_ok=True)
    out.save(target)
    out.crop((0, 0, min(src.width, box[2] + 120), min(src.height, box[3] + 60))).save(WORK / f'{folder}-tag.png')
    if folder in BOX_EDITS:
        out.crop(out_box).save(WORK / f'{folder}-pricebox.png')
    return {'folder': folder, 'status': 'edited', 'source': str(source), 'tagBox': [int(v) for v in box]}


def main():
    values = list(load_workbook(WORKBOOK, data_only=True)['รายการราคา'].values)
    models = dict.fromkeys(dict(zip(values[0], v))['รุ่น'] for v in values[1:]
                           if dict(zip(values[0], v))['แบบการขาย'] == 'Subscription')
    WORK.mkdir(parents=True, exist_ok=True)
    only = set(sys.argv[1:])
    report = []
    for model in models:
        folder = folder_for(model)
        if only and folder not in only:
            continue
        if folder in EDITS:
            print('editing', folder, flush=True)
            report.append(edit(folder))
            continue
        previous = REUSE.get(folder, PREVIOUS_SET / folder / f'{folder}{PREVIOUS_SUFFIX}')
        if not previous.is_file():
            report.append({'folder': folder, 'status': 'missing: no previous still'})
            continue
        target = TARGET_SET / folder / f'{folder}{TARGET_SUFFIX}'
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(previous, target)
        report.append({'folder': folder, 'status': 'reused'})
    if only and (WORK / 'report.json').is_file():
        # Partial rerun: replace only the rerun folders in the full report.
        report += [r for r in json.loads((WORK / 'report.json').read_text()) if r['folder'] not in only]
    (WORK / 'report.json').write_text(json.dumps(report, ensure_ascii=False, indent=2))
    for r in report:
        if r['status'] != 'reused':
            print(r['folder'], r['status'])
    print({s: sum(r['status'] == s for r in report) for s in {r['status'] for r in report}})


if __name__ == '__main__':
    main()
