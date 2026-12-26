"""Render every card scene to a contact sheet PNG (needs cairosvg and Pillow).

    python3 tools/preview.py out.png [first] [count]
"""
import json, os, random, re, sys
import cairosvg
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(HERE, '..', 'assets', 'data.js'), encoding='utf-8').read()
D = json.loads(src[src.index('{'):src.rindex('}') + 1])


def figure(ci, pose):
    c, P = D['chars'][ci], D['poses'][pose]
    head = c['h1'] + D['face'] + D['ex'][P['e']].replace('§I', c['i']) + c['h2']
    return P['t'].replace('§P', c['p']).replace('§S', c['s']).replace('§B', c['b']).replace('§H', head)


def scene(card, cast):
    sc = card['sc']
    s = sc['b'] + ''.join(f'<g transform="{t}">{figure(cast[n], p)}</g>' for n, (p, t) in enumerate(sc['s'])) + sc['f']
    return s


out = sys.argv[1]
first = int(sys.argv[2]) if len(sys.argv) > 2 else 0
count = int(sys.argv[3]) if len(sys.argv) > 3 else len(D['cards'])
cards = D['cards'][first:first + count]
rng = random.Random(7)
tiles = []
for card in cards:
    cast = rng.sample(range(6), 2)
    inner = scene(card, cast).replace('Mitr, sans-serif', 'Loma')
    bg = D['cats'][card['cat']]['bg']
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 -24 300 330" width="300" height="330"><rect x="0" y="-24" width="300" height="300" fill="{bg}"/>'
           f'<svg x="0" y="-24" width="300" height="300" viewBox="0 -24 300 300">{inner}</svg>'
           f'<rect x="0" y="276" width="300" height="30" fill="#fff"/><text x="8" y="297" font-family="Loma" font-size="14" fill="#3B2B3F">#{card["id"]} {card["chip"]}</text>'
           f'<rect x="1.5" y="-22.5" width="297" height="327" fill="none" stroke="#3B2B3F" stroke-width="3"/></svg>')
    png = cairosvg.svg2png(bytestring=svg.encode())
    p = f'/tmp/dd_prev_{card["id"]}.png'
    open(p, 'wb').write(png)
    tiles.append(Image.open(p).convert('RGBA'))
cols = 6
rows = (len(tiles) + cols - 1) // cols
sheet = Image.new('RGB', (cols * 310 + 10, rows * 340 + 10), '#241236')
for i, t in enumerate(tiles):
    sheet.paste(t, (10 + (i % cols) * 310, 10 + (i // cols) * 340), t)
sheet.save(out)
print('ok', len(tiles))
