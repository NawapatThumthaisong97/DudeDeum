# Scene helpers: backgrounds, props and speech bubbles for the card art.
# Every scene is drawn in a 300 x 300 box (viewBox "0 -24 300 300"); the floor line sits at y = 228.
import math, unicodedata
import chibi as K

PL = K.O
T = 'font-family="Mitr, sans-serif" font-weight="600"'


def txt(x, y, t, size=16, fill=PL, rot=0, stroke=None, weight=600):
    st = f' stroke="{stroke}" stroke-width="4" paint-order="stroke" stroke-linejoin="round"' if stroke else ''
    return (f'<text x="{x}" y="{y}" transform="rotate({rot} {x} {y})" text-anchor="middle" font-family="Mitr, sans-serif" '
            f'font-weight="{weight}" font-size="{size}" fill="{fill}"{st}>{t}</text>')


def text_w(t, size):
    """Rough rendered width of Thai/latin text in Mitr (combining marks take no width)."""
    n = sum(0 if unicodedata.combining(ch) or ch in 'ัิีึืฺุู็่้๊๋์ํ๎' else 1 for ch in t)
    return n * size * 0.6


# ---------- speech bubbles ----------
def bubble(x, y, t, rot=0, tail='left', size=15):
    w = max(64, text_w(t, size) + 26)
    tip = 'M-8 13l-6 14l16-14' if tail == 'left' else 'M8 13l6 14l-16-14'
    return (f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-w/2:.0f}" y="-20" width="{w:.0f}" height="34" rx="14" fill="#fff" stroke="{PL}" stroke-width="3"/>'
            f'<path d="{tip}" fill="#fff" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/><path d="M-11 12h22" stroke="#fff" stroke-width="4"/>'
            f'{txt(0, 4, t, size)}</g>')


def bl(t):   # bubble over the left character
    return bubble(76, 40, t, -6, 'left')


def br(t):   # bubble over the right character
    return bubble(226, 40, t, 6, 'right')


def think_bubble(x, y, w, h, inner=''):
    return (f'<circle cx="{x+44}" cy="{y+h/2+26}" r="5" fill="#fff" stroke="{PL}" stroke-width="2.5"/>'
            f'<circle cx="{x+32}" cy="{y+h/2+12}" r="8" fill="#fff" stroke="{PL}" stroke-width="2.5"/>'
            f'<g transform="translate({x} {y})"><rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="16" fill="#fff" stroke="{PL}" stroke-width="3"/>{inner}</g>')


# ---------- small props ----------
def clock(x, y, label, r=20):
    return (f'<g transform="translate({x} {y})"><circle cx="-18" cy="-22" r="8" fill="#FFD34D" stroke="{PL}" stroke-width="3"/><circle cx="18" cy="-22" r="8" fill="#FFD34D" stroke="{PL}" stroke-width="3"/>'
            f'<circle r="{r}" fill="#fff" stroke="{PL}" stroke-width="3.5"/><path d="M0 0v-12M0 0l9 5" stroke="{PL}" stroke-width="3.5" stroke-linecap="round"/>'
            f'<rect x="-30" y="{r+4}" width="60" height="22" rx="8" fill="{PL}"/>{txt(0, r+20, label, 14, "#FFE066")}</g>')


def mini_clock(x, y, rot=0):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><circle cx="-10" cy="-12" r="5" fill="#FFD34D" stroke="{PL}" stroke-width="2.5"/><circle cx="10" cy="-12" r="5" fill="#FFD34D" stroke="{PL}" stroke-width="2.5"/>'
            f'<circle r="12" fill="#fff" stroke="{PL}" stroke-width="3"/><path d="M0 0v-7M0 0l5 3" stroke="{PL}" stroke-width="2.5" stroke-linecap="round"/></g>')


def stk(x, y, w, h, fill, rot=0, extra=''):
    return f'<g transform="translate({x} {y}) rotate({rot})"><rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="10" fill="{fill}" stroke="{PL}" stroke-width="3"/>{extra}</g>'


def label(x, y, t, fill='#FFF3B0', rot=0, size=13):
    w = text_w(t, size) + 24
    return stk(x, y, round(w), 28, fill, rot, txt(0, 5, t, size))


def flower(x, y, s=1):
    return (f'<g transform="translate({x} {y}) scale({s})">' + ''.join(
        f'<circle cx="{10*math.cos(math.radians(a)):.1f}" cy="{10*math.sin(math.radians(a)):.1f}" r="7" fill="#FF7FB6" stroke="{PL}" stroke-width="2"/>' for a in range(0, 360, 72))
        + f'<circle r="6" fill="#FFE066" stroke="{PL}" stroke-width="2"/></g>')


def burst(x, y, r=30, fill='#FFE066'):
    pts = ' '.join(f'{x + (r if i % 2 == 0 else r*0.5)*math.cos(math.radians(i*22.5)):.1f},{y + (r if i % 2 == 0 else r*0.5)*math.sin(math.radians(i*22.5)):.1f}' for i in range(16))
    return f'<polygon points="{pts}" fill="{fill}" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'


def arrow(d):
    return f'<path d="{d}" fill="none" stroke="{PL}" stroke-width="4" stroke-linecap="round" stroke-dasharray="2 9"/>'


def heart(x, y, s=1.4):
    return f'<g transform="translate({x} {y}) scale({s})"><path d="M0 6c-10-8-14-12-14-17a7 7 0 0 1 14-2a7 7 0 0 1 14 2c0 5-4 9-14 17z" fill="#FF5C8A" stroke="{PL}" stroke-width="2.5"/></g>'


def sparkle(x, y, s=1, c='#FFE066'):
    return K.sparkle(x, y, s, c)


def notes(*pts):
    return ''.join(K.note(x, y) for x, y in pts)


def qmark(x, y):
    return K.qmark(x, y)


def battery(x, y):
    return (f'<g transform="translate({x} {y}) rotate(-6)"><rect x="-30" y="-16" width="56" height="32" rx="7" fill="#fff" stroke="{PL}" stroke-width="3.5"/><rect x="27" y="-7" width="7" height="14" rx="2" fill="{PL}"/>'
            f'<rect x="-25" y="-11" width="8" height="22" rx="3" fill="#E0414E"/>{txt(6, 7, "5%", 15, "#E0414E")}</g>')


def boxes(x, y):
    one = lambda bx, by, w, h: (f'<rect x="{bx}" y="{by}" width="{w}" height="{h}" rx="3" fill="#D9A066" stroke="{PL}" stroke-width="3"/>'
                                f'<path d="M{bx+w/2-6} {by}v{h*0.45}h12v-{h*0.45}" fill="#F2D9A8" stroke="{PL}" stroke-width="2"/>')
    return f'<g transform="translate({x} {y})">{one(0, 0, 56, 40)}{one(48, 4, 46, 36)}{one(18, -34, 50, 34)}{one(26, -62, 34, 28)}</g>'


def chicken(x, y, s=1):
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M-20 4q-6-26 14-28q4-14 16-8q12 4 8 18q14 6 6 22q-8 12-30 10q-14-2-14-14z" fill="#fff" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'
            f'<path d="M6 -30q2-10 8-8q2-8 8-2q6-2 4 6z" fill="#FF5A5F" stroke="{PL}" stroke-width="2.5"/><path d="M22 -12l12 4l-12 4z" fill="#FFB627" stroke="{PL}" stroke-width="2.5" stroke-linejoin="round"/>'
            f'<circle cx="14" cy="-14" r="3" fill="{PL}"/><path d="M-6 26v10M6 26v10" stroke="#FFB627" stroke-width="4" stroke-linecap="round"/><path d="M-16 0q10 8 20 0" fill="none" stroke="{PL}" stroke-width="2.5"/></g>')


def coins(x, y):
    c = lambda cx, cy: f'<ellipse cx="{cx}" cy="{cy}" rx="14" ry="6" fill="#FFD34D" stroke="{PL}" stroke-width="2.5"/><path d="M{cx-14} {cy}v6q14 10 28 0v-6" fill="#F2B530" stroke="{PL}" stroke-width="2.5"/>'
    return f'<g transform="translate({x} {y})">{c(0, 0)}{c(0, -8)}{c(0, -16)}{c(30, 2)}{c(30, -6)}{c(14, -26)}</g>'


def crown(x, y, s=1):
    return (f'<g transform="translate({x} {y}) scale({s})"><path d="M-22 10l-4-24l12 10l14-18l14 18l12-10l-4 24z" fill="#FFD34D" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'
            f'<circle cx="0" cy="2" r="4" fill="#FF5A5F" stroke="{PL}" stroke-width="2"/></g>')


def mirror(x, y):
    return (f'<g transform="translate({x} {y})"><ellipse rx="30" ry="40" fill="#C9E9FF" stroke="{PL}" stroke-width="4"/><ellipse rx="24" ry="34" fill="none" stroke="#fff" stroke-width="2" opacity="0.7"/>'
            f'<path d="M-12 -20l20 -10M-14 -6l26 -14" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.8"/><rect x="-6" y="40" width="12" height="30" rx="4" fill="#C99A62" stroke="{PL}" stroke-width="3"/></g>')


def tv(x, y, inner=''):
    return (f'<g transform="translate({x} {y})"><rect x="-56" y="-38" width="112" height="76" rx="10" fill="#2B2F6B" stroke="{PL}" stroke-width="3.5"/>{inner}'
            f'<path d="M-20 38l-8 12M20 38l8 12" stroke="{PL}" stroke-width="4" stroke-linecap="round"/></g>')


def karaoke(x=150, y=18):
    inner = (f'<rect x="-46" y="-28" width="92" height="56" rx="6" fill="#3D2F7A"/>'
             f'<path d="M-34 -8h68M-34 8h44" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.85"/><path d="M-34 -8h30" stroke="#FFE066" stroke-width="5" stroke-linecap="round"/>')
    return tv(x, y, inner)


def news_desk():
    return (f'<rect x="40" y="186" width="220" height="44" rx="6" fill="#3D7BFF" stroke="{PL}" stroke-width="3"/>'
            f'<rect x="-10" y="232" width="320" height="26" fill="#E0414E"/>{txt(150, 251, "ข่าวด่วน · ปีใหม่มาแล้ว · ข่าวด่วน", 14, "#fff")}')


def calendar(x, y):
    return (f'<g transform="translate({x} {y}) rotate(-5)"><rect x="-34" y="-30" width="68" height="64" rx="8" fill="#fff" stroke="{PL}" stroke-width="3"/>'
            f'<rect x="-34" y="-30" width="68" height="20" rx="8" fill="#FF5A5F" stroke="{PL}" stroke-width="3"/>{txt(0, -14, "2027", 13, "#fff")}'
            + ''.join(f'<circle cx="{-20 + (i % 4) * 13}" cy="{2 + (i // 4) * 12}" r="3.5" fill="{"#FF5A5F" if i == 5 else "#C9C3DA"}"/>' for i in range(12)) + '</g>')


def bag(x, y):
    return (f'<g transform="translate({x} {y}) rotate(8)"><path d="M-14 -16q0-14 14-14t14 14" fill="none" stroke="{PL}" stroke-width="4"/>'
            f'<rect x="-24" y="-16" width="48" height="40" rx="8" fill="#A578FF" stroke="{PL}" stroke-width="3"/><path d="M-24 0h48" stroke="{PL}" stroke-width="2.5"/></g>')


def van(x, y):
    return (f'<g transform="translate({x} {y})"><path d="M0 0h96q16 0 20 18v22h-116z" fill="#7FD3FF" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'
            f'<rect x="10" y="8" width="26" height="16" rx="3" fill="#fff" stroke="{PL}" stroke-width="2.5"/><rect x="44" y="8" width="26" height="16" rx="3" fill="#fff" stroke="{PL}" stroke-width="2.5"/>'
            f'<path d="M80 8h16q8 0 12 16h-28z" fill="#fff" stroke="{PL}" stroke-width="2.5"/><circle cx="24" cy="42" r="10" fill="{PL}"/><circle cx="92" cy="42" r="10" fill="{PL}"/>'
            f'<circle cx="24" cy="42" r="4" fill="#C9CEDD"/><circle cx="92" cy="42" r="4" fill="#C9CEDD"/></g>')


def pedestal(x, w=120):
    return f'<rect x="{x-w/2}" y="214" width="{w}" height="22" rx="4" fill="#E9E4F2" stroke="{PL}" stroke-width="3"/><rect x="{x-w/2+10}" y="236" width="{w-20}" height="16" fill="#D6CFE6" stroke="{PL}" stroke-width="3"/>'


def water(x, y):
    return (f'<g transform="translate({x} {y})"><rect x="-12" y="-30" width="24" height="54" rx="8" fill="#BFE6FF" stroke="{PL}" stroke-width="3"/>'
            f'<rect x="-6" y="-40" width="12" height="12" rx="3" fill="#3D7BFF" stroke="{PL}" stroke-width="3"/><path d="M-12 -4h24" stroke="#fff" stroke-width="3"/></g>')


def scoreboard(x, y):
    rows = ''.join(f'<rect x="-40" y="{-20 + i*14}" width="{[60, 44, 26, 8][i]}" height="9" rx="4" fill="{["#FF7FB6", "#7FD3FF", "#FFE066", "#9CF0A0"][i]}"/>' for i in range(4))
    return f'<g transform="translate({x} {y})"><rect x="-50" y="-32" width="100" height="72" rx="10" fill="#fff" stroke="{PL}" stroke-width="3"/>{rows}</g>'


def plate(x, y):
    return (f'<g transform="translate({x} {y})"><ellipse rx="34" ry="10" fill="#fff" stroke="{PL}" stroke-width="3"/>'
            f'<circle cx="-12" cy="-8" r="9" fill="#FFB627" stroke="{PL}" stroke-width="2.5"/><circle cx="6" cy="-10" r="10" fill="#FF7A8A" stroke="{PL}" stroke-width="2.5"/><circle cx="18" cy="-5" r="7" fill="#9CF0A0" stroke="{PL}" stroke-width="2.5"/></g>')


def flash(x, y):
    return burst(x, y, 22, '#fff') + f'<circle cx="{x}" cy="{y}" r="6" fill="#FFE066"/>'


def coin_flip(x, y):
    return (f'<g transform="translate({x} {y})"><ellipse rx="16" ry="7" fill="#FFD34D" stroke="{PL}" stroke-width="3" transform="rotate(-20)"/>'
            f'<path d="M-30 30q10-20 24-26M22 28q-6-14-16-22" fill="none" stroke="{PL}" stroke-width="2.5" stroke-dasharray="3 6" stroke-linecap="round"/></g>')


def stare():
    return '<path d="M118 92h64" stroke="#E0414E" stroke-width="4" stroke-dasharray="6 6" stroke-linecap="round"/>' + sparkle(150, 92, 0.7, '#fff')


def paws():
    p = lambda x, y, r: (f'<g transform="translate({x} {y}) rotate({r})"><ellipse rx="8" ry="7" fill="#C9A7FF"/><circle cx="-8" cy="-10" r="3.5" fill="#C9A7FF"/><circle cx="0" cy="-13" r="3.5" fill="#C9A7FF"/><circle cx="8" cy="-10" r="3.5" fill="#C9A7FF"/></g>')
    return p(40, 250, -20) + p(80, 244, 10) + p(120, 252, -10)


def rings():
    return (f'<g transform="translate(150 40)"><circle cx="-10" r="14" fill="none" stroke="#FFD34D" stroke-width="6"/><circle cx="-10" r="14" fill="none" stroke="{PL}" stroke-width="2" opacity="0.6"/>'
            f'<circle cx="10" r="14" fill="none" stroke="#FFD34D" stroke-width="6"/><circle cx="10" r="14" fill="none" stroke="{PL}" stroke-width="2" opacity="0.6"/>{sparkle(28, -18, 0.6)}</g>')


def carpet():
    return '<path d="M30 236h120l-10 30h-130z" fill="#E0414E" stroke="#3B2B3F" stroke-width="3" stroke-linejoin="round"/>' + label(54, 0, 'VIP', '#FFD34D', -6, 15)


def dashed_circle():
    return arrow('M70 250q80 26 160 0') + f'<path d="M222 242l12 8l-14 6" fill="none" stroke="{PL}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>' + arrow('M232 -4q-80-22-160 0') + f'<path d="M80 -12l-12 8l14 6" fill="none" stroke="{PL}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>'


def countdown_text(t, x=150, y=34, size=40):
    return txt(x, y, t, size, '#ffffff', -4, PL)


# ---------- backgrounds (one per kind of place) ----------
FLOOR = '<path d="M-10 228h320v60h-320z" fill="#000" opacity="0.07"/><path d="M-10 228h320" stroke="#3B2B3F" stroke-width="2.5" opacity="0.45"/>'


def window(x, y, w, h, sky, extra=''):
    return (f'<g transform="translate({x} {y})"><rect width="{w}" height="{h}" rx="8" fill="{sky}" stroke="{PL}" stroke-width="3"/>{extra}'
            f'<path d="M{w/2} 0v{h}M0 {h/2}h{w}" stroke="{PL}" stroke-width="3"/><rect x="-6" y="{h-4}" width="{w+12}" height="8" rx="3" fill="#fff" stroke="{PL}" stroke-width="3"/></g>')


def curtain(x, flip=False):
    sx = -1 if flip else 1
    return f'<g transform="translate({x} -24) scale({sx} 1)"><path d="M0 0h46q-10 60 4 120q8 70-10 156h-40z" fill="#E0414E" stroke="{PL}" stroke-width="3"/><path d="M16 0q-6 120 4 276M32 0q-4 100 6 160" fill="none" stroke="#B8303C" stroke-width="3"/></g>'


def balloon(x, y, c):
    return (f'<path d="M{x} {y+26}q-6 20 4 40" fill="none" stroke="{PL}" stroke-width="2"/><ellipse cx="{x}" cy="{y}" rx="16" ry="20" fill="{c}" stroke="{PL}" stroke-width="3"/>'
            f'<path d="M{x-6} {y-8}q4-6 10-6" stroke="#fff" stroke-width="3" fill="none" stroke-linecap="round" opacity="0.7"/>')


def lights(y=-14):
    cols = ['#FFE066', '#FF7FB6', '#7FD3FF', '#9CF0A0']
    return (f'<path d="M-10 {y}Q150 {y+40} 310 {y}" fill="none" stroke="{PL}" stroke-width="2.5"/>'
            + ''.join(f'<circle cx="{x}" cy="{y + 40*(x+10)/320*(1-(x+10)/320)*2:.0f}" r="6" fill="{cols[i % 4]}" stroke="{PL}" stroke-width="2"/>' for i, x in enumerate(range(10, 300, 34))))


def shelf(y):
    items = ''.join(f'<rect x="{x}" y="{y-h}" width="{w}" height="{h}" rx="3" fill="{c}" stroke="{PL}" stroke-width="2"/>'
                    for x, w, h, c in [(8, 14, 26, '#7FB2FF'), (26, 18, 18, '#FFD34D'), (48, 12, 30, '#FF7A8A'), (232, 16, 22, '#9CF0A0'), (252, 14, 28, '#FFB627'), (270, 20, 16, '#C9A7FF')])
    return items + f'<rect x="-6" y="{y}" width="312" height="8" fill="#C99A62" stroke="{PL}" stroke-width="2.5"/>'


def chair(x):
    return (f'<g transform="translate({x} 214)"><rect x="-22" y="-40" width="44" height="34" rx="8" fill="#FFB627" stroke="{PL}" stroke-width="3"/>'
            f'<rect x="-26" y="-8" width="52" height="12" rx="4" fill="#FF8A00" stroke="{PL}" stroke-width="3"/><path d="M-20 4v20M20 4v20" stroke="{PL}" stroke-width="4"/></g>')


def nosign(word, x=64, y=24):
    return (f'<g transform="translate({x} {y})"><circle r="26" fill="#fff" stroke="#E0414E" stroke-width="5"/>{txt(0, 6, word, 16)}'
            f'<path d="M-18 -18l36 36" stroke="#E0414E" stroke-width="5"/></g>')


def board(t, fill='#2F6B4F'):
    w = max(108, text_w(t, 13) + 30)
    return f'<rect x="{150-w/2:.0f}" y="-14" width="{w:.0f}" height="34" rx="6" fill="{fill}" stroke="{PL}" stroke-width="3"/>' + txt(150, 9, t, 13, '#fff', weight=500)


def sky_fireworks():
    out = ''
    for x, y, r, c in [(40, 30, 24, '#FFE066'), (262, 16, 28, '#FF7FB6'), (96, -8, 14, '#7FD3FF')]:
        out += ''.join(f'<path d="M{x + r*0.35*math.cos(math.radians(a)):.0f} {y + r*0.35*math.sin(math.radians(a)):.0f}L{x + r*math.cos(math.radians(a)):.0f} {y + r*math.sin(math.radians(a)):.0f}" stroke="{c}" stroke-width="4" stroke-linecap="round"/>' for a in range(0, 360, 30))
        out += f'<circle cx="{x}" cy="{y}" r="4" fill="{c}"/>'
    return out


DAY_WIN = window(196, -12, 92, 70, '#BFE6FF', '<circle cx="66" cy="22" r="13" fill="#FFD34D" stroke="#3B2B3F" stroke-width="2.5"/>')
NIGHT_WIN = window(206, -14, 82, 64, '#2B2F6B', '<circle cx="56" cy="20" r="11" fill="#FFF3B0"/><circle cx="62" cy="16" r="10" fill="#2B2F6B"/><circle cx="20" cy="12" r="2" fill="#fff"/><circle cx="32" cy="40" r="2" fill="#fff"/>')
NIGHT_WIN_L = window(14, -14, 82, 64, '#2B2F6B', '<circle cx="56" cy="20" r="11" fill="#FFF3B0"/><circle cx="62" cy="16" r="10" fill="#2B2F6B"/><circle cx="20" cy="12" r="2" fill="#fff"/><circle cx="32" cy="40" r="2" fill="#fff"/>')
AUDIENCE = ''.join(
    f'<g transform="translate({x} 262)"><ellipse cx="0" cy="0" rx="24" ry="22" fill="#3B2B3F"/><path d="M{10 if i % 2 else -10} -18l{8 if i % 2 else -8} -34" stroke="{c}" stroke-width="7" stroke-linecap="round"/>'
    f'<path d="M{10 if i % 2 else -10} -18l{8 if i % 2 else -8} -34" stroke="#fff" stroke-width="2" stroke-linecap="round" opacity="0.7"/></g>'
    for i, (x, c) in enumerate([(22, '#FFE066'), (84, '#FF7FB6'), (150, '#7FD3FF'), (216, '#9CF0A0'), (278, '#FFE066')]))
NOTIF = '<g transform="translate(150 26)"><circle r="16" fill="#FF3B5C" stroke="#3B2B3F" stroke-width="3"/>' + txt(0, 5, '99+', 12, '#fff') + '</g>'
SPOT = '<polygon points="120,-24 180,-24 230,240 70,240" fill="#FFF7C2" opacity="0.6"/>'
SPOT_L = '<polygon points="60,-24 110,-24 170,240 10,240" fill="#FFF7C2" opacity="0.6"/>'
VS = txt(150, 100, 'VS', 90, '#fff', weight=600).replace('<text ', '<text opacity="0.8" ')
STAGE = curtain(0) + curtain(300, True) + '<polygon points="60,-24 110,-24 190,250 20,250" fill="#FFF7C2" opacity="0.55"/>'

ENV = {
    'room': FLOOR + DAY_WIN,
    'roomL': FLOOR + window(12, -12, 92, 70, '#BFE6FF', '<circle cx="26" cy="22" r="13" fill="#FFD34D" stroke="#3B2B3F" stroke-width="2.5"/>'),
    'night': FLOOR + NIGHT_WIN,
    'nightL': FLOOR + NIGHT_WIN_L,
    'party': FLOOR + balloon(236, 8, '#FF7FB6') + balloon(268, 22, '#7FB2FF') + balloon(208, 26, '#FFE066'),
    'partyL': FLOOR + balloon(34, 22, '#FF7FB6') + balloon(64, 8, '#7FB2FF') + balloon(92, 26, '#FFE066'),
    'stage': STAGE,
    'lights': FLOOR + lights(),
    'store': FLOOR + shelf(70) + shelf(130),
    'vs': FLOOR + VS,
    'chairs': FLOOR + chair(60) + chair(150) + chair(240),
    'spot': FLOOR + SPOT,
    'notif': FLOOR + NOTIF,
    'sky': '<rect x="-10" y="-30" width="320" height="140" fill="#2B2F6B" opacity="0.85"/>' + sky_fireworks() + FLOOR,
    'floor': FLOOR,
}


# ---------- props added with the second batch of cards ----------
def gift(x, y, s=1):
    return (f'<g transform="translate({x} {y}) scale({s})"><rect x="-26" y="-20" width="52" height="40" rx="5" fill="#FF7FB6" stroke="{PL}" stroke-width="3"/>'
            f'<rect x="-30" y="-30" width="60" height="14" rx="4" fill="#FF5A5F" stroke="{PL}" stroke-width="3"/><path d="M-5 -30v50h10v-50z" fill="#FFE066" stroke="{PL}" stroke-width="2.5"/>'
            f'<path d="M0 -30q-18-18-22-4q2 6 22 4q18-18 22-4q-2 6-22 4z" fill="#FFE066" stroke="{PL}" stroke-width="2.5" stroke-linejoin="round"/></g>')


def socks(x, y):
    one = lambda dx, c, r: (f'<g transform="translate({dx} 0) rotate({r})"><path d="M-8 -26h16v26q0 4 4 6l8 4q6 4 2 10h-22q-8 0-8-8z" fill="{c}" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'
                            f'<path d="M-8 -20h16" stroke="#fff" stroke-width="3"/></g>')
    return f'<g transform="translate({x} {y})">{one(-16, "#7FD3FF", -8)}{one(18, "#FFB627", 10)}</g>'


def cake(x, y):
    return (f'<g transform="translate({x} {y})"><rect x="-30" y="-14" width="60" height="30" rx="6" fill="#FFD3EC" stroke="{PL}" stroke-width="3"/>'
            f'<path d="M-30 -4q8 8 15 0t15 0t15 0t15 0" fill="none" stroke="#fff" stroke-width="3"/><rect x="-3" y="-32" width="6" height="18" rx="2" fill="#7FD3FF" stroke="{PL}" stroke-width="2"/>'
            f'<path d="M0 -36q-5-6 0-12q5 6 0 12z" fill="#FFB627" stroke="{PL}" stroke-width="2"/><ellipse cx="0" cy="18" rx="38" ry="6" fill="#fff" stroke="{PL}" stroke-width="2.5"/></g>')


def bomb(x, y):
    return (f'<g transform="translate({x} {y})"><circle r="22" fill="{PL}"/><circle cx="-7" cy="-7" r="6" fill="#fff" opacity="0.35"/>'
            f'<rect x="-7" y="-30" width="14" height="10" rx="3" fill="#8A90A6" stroke="{PL}" stroke-width="2.5"/><path d="M0 -30q6-14 18-12" fill="none" stroke="#C99A62" stroke-width="3"/>'
            f'{burst(20, -44, 9, "#FFE066")}{txt(0, 6, "20", 15, "#fff")}</g>')
