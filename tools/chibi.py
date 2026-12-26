# Modular original chibi system: 6 archetype characters x per-card poses. viewBox 0 0 240 260.
O = '#3B2B3F'; SKIN = '#FFE3D1'; BLUSH = '#FF8FA0'; MOUTH = '#7A2E3A'; TONGUE = '#FF7A8A'

def limb(pts, color, w=12):
    d = 'M' + ' L'.join(f'{x} {y}' for x, y in pts)
    return (f'<path d="{d}" fill="none" stroke="{O}" stroke-width="{w+6}" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="none" stroke="{color}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round"/>'
            f'<path d="{d}" fill="none" stroke="#000" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round" opacity="0.08" transform="translate(2 2)"/>')
def hand(x, y, r=8):
    return f'<circle cx="{x}" cy="{y}" r="{r}" fill="{SKIN}" stroke="{O}" stroke-width="3"/>'

FACE = f'<path d="M-70 -4Q-70 -64 0 -66Q70 -64 70 -4Q70 44 32 62Q0 76 -32 62Q-70 44 -70 -4Z" fill="{SKIN}" stroke="{O}" stroke-width="3.5"/>'
FACE += '<path d="M-68 -14Q0 -44 68 -14Q66 -4 0 -26Q-66 -4 -68 -14Z" fill="#F2B9A0" opacity="0.5"/><path d="M-3 26q3 3 6 0" fill="none" stroke="#E39A80" stroke-width="2.5" stroke-linecap="round"/><path d="M40 50q14-10 20-28" fill="none" stroke="#F2B9A0" stroke-width="5" stroke-linecap="round" opacity="0.8"/>'

def a_eye(cx, cy, iris, look=0, lid=0):
    rx, ry = 15, 19; ix = cx + look
    s = (f'<ellipse cx="{cx}" cy="{cy}" rx="{rx}" ry="{ry}" fill="#fff"/><ellipse cx="{ix}" cy="{cy+2}" rx="12" ry="16" fill="{iris}"/>'
         f'<path d="M{ix-12} {cy}a12 16 0 0 1 24 0z" fill="#000" opacity="0.28"/><ellipse cx="{ix}" cy="{cy+3}" rx="5" ry="7" fill="#2A1A2A"/>'
         f'<ellipse cx="{ix}" cy="{cy+11}" rx="8" ry="4.5" fill="#fff" opacity="0.35"/><circle cx="{ix+4}" cy="{cy-5}" r="5.5" fill="#fff"/><circle cx="{ix-5}" cy="{cy+8}" r="2.2" fill="#fff"/>')
    if lid:
        s += (f'<path d="M{cx-18} {cy-ry-2}H{cx+18}V{cy-ry+lid}Q{cx} {cy-ry+lid+4} {cx-18} {cy-ry+lid}Z" fill="{SKIN}"/>'
              f'<path d="M{cx-18} {cy-ry+lid}Q{cx} {cy-ry+lid+4} {cx+18} {cy-ry+lid}" fill="none" stroke="{O}" stroke-width="5" stroke-linecap="round"/>')
    else:
        s += f'<path d="M{cx-17} {cy-ry+5}Q{cx} {cy-ry-6} {cx+17} {cy-ry+4}" fill="none" stroke="{O}" stroke-width="5" stroke-linecap="round"/>'
    return s
def blush(heavy=False):
    if heavy:
        return f'<ellipse cx="0" cy="30" rx="54" ry="11" fill="#FF5C7A" opacity="0.5"/><path d="M-42 26l-5 8M-32 26l-5 8M-22 26l-5 8M28 26l-5 8M38 26l-5 8M48 26l-5 8" stroke="#E0405F" stroke-width="2.5" stroke-linecap="round"/>'
    return f'<ellipse cx="-40" cy="32" rx="11" ry="6" fill="{BLUSH}" opacity="0.6"/><ellipse cx="40" cy="32" rx="11" ry="6" fill="{BLUSH}" opacity="0.6"/>'
ARC = lambda cx, cy, up=True: f'<path d="M{cx-14} {cy+3}q14 {-16 if up else 14} 28 0" fill="none" stroke="{O}" stroke-width="5" stroke-linecap="round"/>'
BIGMOUTH = f'<path d="M-20 36q20 40 40 0z" fill="{MOUTH}" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M-10 54q10-7 20 0q-4 8-10 8t-10-8z" fill="{TONGUE}"/>'

def expr(kind, iris):
    if kind == 'laugh':
        return ARC(-30, 14) + ARC(30, 14) + blush() + BIGMOUTH
    if kind == 'shout':
        return (f'<path d="M-50 -10l30 9M50 -10l-30 9" stroke="{O}" stroke-width="6" stroke-linecap="round"/>' + a_eye(-30, 16, iris) + a_eye(30, 16, iris) + blush()
                + f'<ellipse cx="0" cy="48" rx="16" ry="14" fill="{MOUTH}" stroke="{O}" stroke-width="3"/><ellipse cx="0" cy="54" rx="9" ry="5" fill="{TONGUE}"/>')
    if kind == 'smug':
        return (a_eye(-30, 16, iris, look=6, lid=14) + a_eye(30, 16, iris, look=6, lid=14) + blush()
                + f'<path d="M-16 42q8 8 16 0q8 8 16 0" fill="none" stroke="{O}" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round"/>')
    if kind == 'sleep':
        return (ARC(-30, 12, False) + ARC(30, 12, False) + blush()
                + f'<ellipse cx="2" cy="44" rx="7" ry="6" fill="{MOUTH}" stroke="{O}" stroke-width="2.5"/><path d="M8 48q4 10 0 16q-6-4-2-14" fill="#BFE6FF" stroke="{O}" stroke-width="2"/>')
    if kind == 'shock':
        return (f'<ellipse cx="-30" cy="14" rx="17" ry="20" fill="#fff" stroke="{O}" stroke-width="3.5"/><circle cx="-30" cy="16" r="3" fill="{O}"/>'
                f'<ellipse cx="30" cy="14" rx="17" ry="20" fill="#fff" stroke="{O}" stroke-width="3.5"/><circle cx="30" cy="16" r="3" fill="{O}"/>'
                f'<path d="M-40 -38v16M-24 -42v20M-8 -44v22M8 -44v22M24 -42v20M40 -38v16" stroke="#5566DD" stroke-width="3" stroke-linecap="round" opacity="0.7"/>'
                f'<path d="M-13 36q13-6 26 0l-2 30q-11 8-22 0z" fill="{MOUTH}" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>')
    if kind == 'cry':
        return (f'<path d="M-44 6l18 8l-18 8M44 6l-18 8l18 8" fill="none" stroke="{O}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>'
                f'<path d="M-40 24q-6 20-2 40q8 4 12-2q-2-20-2-36z" fill="#8FD3FF" stroke="{O}" stroke-width="2.5"/><path d="M40 24q6 20 2 40q-8 4-12-2q2-20 2-36z" fill="#8FD3FF" stroke="{O}" stroke-width="2.5"/>'
                f'<path d="M-22 34q22 44 44 0z" fill="{MOUTH}" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M-20 36h40l-2 6h-36z" fill="#fff"/><path d="M-10 56q10-6 20 0q-4 8-10 8t-10-8z" fill="{TONGUE}"/>')
    if kind == 'think':
        return (f'<path d="M-44 10q14-6 28 0" fill="none" stroke="{O}" stroke-width="5" stroke-linecap="round"/>' + a_eye(30, 14, iris, look=4) + blush()
                + f'<path d="M-50 -14l26 4M48 -20l-24 6" stroke="{O}" stroke-width="5" stroke-linecap="round"/>'
                + f'<path d="M-12 46q6-5 12 0t12 0" fill="none" stroke="{O}" stroke-width="3.5" stroke-linecap="round"/>')
    if kind == 'drink':
        return ARC(-30, 12) + ARC(30, 12) + blush(heavy=True)
    if kind == 'wink':
        return (ARC(-30, 14) + a_eye(30, 14, iris) + blush()
                + f'<path d="M-18 38q18 22 36 0z" fill="{MOUTH}" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M-16 39h32l-2 5h-28z" fill="#fff"/>')
    if kind == 'relief':
        return (ARC(-30, 14) + ARC(30, 14) + blush()
                + f'<path d="M-10 40q10 8 20 0" fill="none" stroke="{O}" stroke-width="3.5" stroke-linecap="round"/>')
    if kind == 'pout':
        return (a_eye(-30, 18, iris, look=-4, lid=16) + a_eye(30, 18, iris, look=-4, lid=16)
                + f'<path d="M-12 50q12-10 24 0" fill="none" stroke="{O}" stroke-width="3.5" stroke-linecap="round"/>'
                + f'<path d="M-46 -30v18M-32 -34v18M-18 -36v18" stroke="#7A6A9A" stroke-width="3" stroke-linecap="round" opacity="0.7"/>')
    return ''

# ---------- characters (head-local hair & accessories, body extras) ----------
def C(name, desc, skin_note, iris, shirt, pants, back, front, acc, body_extra=lambda: '', after=''):
    return dict(name=name, desc=desc, iris=iris, shirt=shirt, pants=pants, back=back, front=front, acc=acc, body_extra=body_extra, after=after)
CAP = 'M-72 -2Q-74 -74 0 -74Q74 -74 72 -2'

hero = C('ฮีโร่สายเลือดร้อน', 'ตะโกนชื่อท่าก่อนทำทุกภารกิจ', '', '#3D7BFF', '#3CB371', '#3B3F66',
  back=f'<path d="M-74 0L-98 -28L-72 -40L-94 -78L-52 -66L-52 -106L-16 -78L0 -114L18 -78L52 -106L52 -66L94 -78L72 -40L98 -28L74 0Z" fill="#2D3A8C" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  front=f'<path d="{CAP}L60 -22L48 -6L36 -30L22 -12L8 -34L-8 -12L-22 -34L-34 -10L-48 -30L-60 -8Z" fill="#2D3A8C" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  acc=f'<path d="M-72 -34Q0 -56 72 -34L71 -20Q0 -42 -71 -20Z" fill="#FF5A5F" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M70 -28l30 4l-6 10zM70 -26l24 18l-10 6z" fill="#FF5A5F" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>')
ninja = C('นินจาขี้อาย', 'หายตัวได้ทุกครั้งที่ต้องจ่ายค่าเหล้า', '', '#6B5BD6', '#3E3A5C', '#2E2B45',
  back=f'<path d="M-84 6Q-92 -90 0 -92Q92 -90 84 6Q78 60 0 70Q-78 60 -84 6Z" fill="#3E3A5C" stroke="{O}" stroke-width="3"/>',
  front=f'<path d="M-72 -2Q-74 -80 0 -80Q74 -80 72 -2Q62 -36 0 -38Q-62 -36 -72 -2Z" fill="#3E3A5C" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M-50 -36q-6-12 6-10M50 -36q6-12-6-10" fill="none" stroke="#6B6890" stroke-width="3" stroke-linecap="round"/>',
  acc=f'<path d="M66 -60q30-14 40 -2q-16 2-28 14z" fill="#3E3A5C" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  body_extra=lambda: f'<path d="M92 148Q120 162 148 148L150 160Q120 176 90 160Z" fill="#FF5A5F" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M98 160q-24 10-40 4q10 14 34 6z" fill="#FF5A5F" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>')
magic = C('สาวน้อยเวทมนตร์', 'ร่ายเวทให้แก้วเพื่อนเต็มตลอด', '', '#E0407A', '#FF8FC8', '#7A4DFF',
  back=f'<path d="M-62 -44Q-122 -12 -102 72Q-86 52 -76 30Z" fill="#FF7FB6" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M62 -44Q122 -12 102 72Q86 52 76 30Z" fill="#FF7FB6" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M-74 -4Q-74 -76 0 -76Q74 -76 74 -4Z" fill="#FF7FB6" stroke="{O}" stroke-width="3"/>',
  front=f'<path d="{CAP}Q54 -22 40 -42Q30 -20 10 -36Q0 -18 -12 -36Q-30 -20 -40 -42Q-54 -22 -72 -2Z" fill="#FF7FB6" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  acc=f'<path d="M-50 -66l5 11l12 1l-9 8l3 12l-11-7l-11 7l3-12l-9-8l12-1z" fill="#FFE066" stroke="{O}" stroke-width="2.5" stroke-linejoin="round"/>',
  body_extra=lambda: f'<path d="M120 160l-18-10v20zM120 160l18-10v20z" fill="#FFE066" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><circle cx="120" cy="160" r="5" fill="#FF5A5F" stroke="{O}" stroke-width="2.5"/>')
pirate = C('กัปตันขาเมา', 'ล่าสมบัติไม่เจอ เจอแต่ขวดเปล่า', '', '#2BA88E', '#D6453D', '#2E2B45',
  back=f'<path d="M-74 -4Q-78 -60 0 -64Q78 -60 74 -4L70 30L58 10L-58 10L-70 30Z" fill="#8A3B2A" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  front=f'<path d="{CAP}Q40 -30 0 -32Q-40 -30 -72 -2Z" fill="#8A3B2A" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  acc=(f'<path d="M-100 -40Q0 -20 100 -40Q74 -62 54 -96Q0 -122 -54 -96Q-74 -62 -100 -40Z" fill="#2B2240" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>'
       f'<path d="M-92 -42Q0 -24 92 -42" fill="none" stroke="#FFD34D" stroke-width="4"/><circle cx="0" cy="-74" r="11" fill="#fff" stroke="{O}" stroke-width="2.5"/><circle cx="-4" cy="-76" r="2.5" fill="{O}"/><circle cx="4" cy="-76" r="2.5" fill="{O}"/><path d="M-16 -58l32 -10M-16 -68l32 10" stroke="#fff" stroke-width="4" stroke-linecap="round"/>'),
  after=f'<path d="M-66 -18L64 36" stroke="{O}" stroke-width="3"/><ellipse cx="30" cy="16" rx="18" ry="16" fill="#2B2240" stroke="{O}" stroke-width="3"/>',
  body_extra=lambda: f'<path d="M110 150v40M130 150v40" stroke="#FFD34D" stroke-width="3"/><circle cx="110" cy="174" r="3" fill="#FFD34D"/><circle cx="130" cy="174" r="3" fill="#FFD34D"/>')
pilot = C('นักบินหุ่นยนต์', 'บังคับหุ่นได้ แต่บังคับใจตัวเองไม่ได้', '', '#1FA3C7', '#F4F6FF', '#3D7BFF',
  back='',
  front=f'<path d="M-60 -26Q-40 -6 -30 -30Q-10 -10 0 -32Q14 -10 30 -30Q42 -8 60 -26Q40 -48 0 -48Q-40 -48 -60 -26Z" fill="#2BB5A0" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  acc=(f'<path d="M-80 4Q-86 -90 0 -92Q86 -90 80 4L70 4Q70 -76 0 -78Q-70 -76 -70 4Z" fill="#F4F6FF" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>'
       f'<path d="M-62 -50Q0 -70 62 -50L58 -38Q0 -56 -58 -38Z" fill="#9FE0FF" stroke="{O}" stroke-width="3" opacity="0.95"/><path d="M-30 -56l14 -4" stroke="#fff" stroke-width="3" stroke-linecap="round"/>'
       f'<circle cx="-76" cy="6" r="14" fill="#3D7BFF" stroke="{O}" stroke-width="3"/><circle cx="76" cy="6" r="14" fill="#3D7BFF" stroke="{O}" stroke-width="3"/><path d="M60 -80l12-20" stroke="{O}" stroke-width="3"/><circle cx="74" cy="-102" r="5" fill="#FF5A5F" stroke="{O}" stroke-width="2"/>'),
  body_extra=lambda: f'<path d="M96 160h48M98 172h44" stroke="#3D7BFF" stroke-width="5"/><circle cx="120" cy="186" r="5" fill="#FF5A5F" stroke="{O}" stroke-width="2"/>')
detective = C('นักสืบจิ๋ว', 'สืบได้ทุกเรื่อง ยกเว้นว่าใครแอบกินขนม', '', '#8A5A2B', '#4CAF7A', '#5B4636',
  back=f'<path d="M-74 0Q-78 -60 0 -64Q78 -60 74 0Z" fill="#6B4226" stroke="{O}" stroke-width="3"/>',
  front=f'<path d="{CAP}Q50 -14 30 -26Q20 -10 0 -24Q-20 -10 -30 -26Q-50 -14 -72 -2Z" fill="#6B4226" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>',
  acc=(f'<path d="M-78 -30Q-78 -94 0 -96Q78 -94 78 -30Q0 -46 -78 -30Z" fill="#C99A62" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>'
       f'<path d="M-50 -88v52M-20 -95v54M10 -95v54M40 -90v52M-74 -60h148" stroke="#8A6236" stroke-width="2.5" opacity="0.8"/>'
       f'<path d="M-42 -32Q0 -18 42 -32L54 -20Q0 -4 -54 -20Z" fill="#B0844F" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>'),
  body_extra=lambda: f'<path d="M104 150l16 14l16-14" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>')
SHINE = '<path d="M12 -72q18-8 34 2" fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.55"/><path d="M52 -62l5 6" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity="0.55"/>'
for _c in (hero, ninja, magic, pirate, pilot, detective):
    _c['acc'] = _c['acc'] + SHINE
CAST = [hero, ninja, magic, pirate, pilot, detective]

# ---------- props ----------
def mug(x, y, rot=0):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><path d="M-14 -18h28v34q0 6-6 6h-16q-6 0-6-6z" fill="#FFB627" stroke="{O}" stroke-width="3"/>'
            f'<path d="M14 -10q12 0 12 11t-12 11" fill="none" stroke="{O}" stroke-width="7"/><path d="M14 -10q12 0 12 11t-12 11" fill="none" stroke="#FFE7A8" stroke-width="2"/>'
            f'<path d="M-17 -16q-4-10 6-12q2-8 12-6q8-6 14 2q10 0 6 14z" fill="#fff" stroke="{O}" stroke-width="3" stroke-linejoin="round"/></g>')
def mic(x, y, rot=0):
    return f'<g transform="translate({x} {y}) rotate({rot})"><rect x="-5" y="0" width="10" height="30" rx="4" fill="#3B2B3F"/><circle cx="0" cy="-4" r="11" fill="#C9CEDD" stroke="{O}" stroke-width="3"/><path d="M-7 -8h14M-8 -2h16" stroke="#8A90A6" stroke-width="2"/></g>'
def phone(x, y):
    return f'<rect x="{x-14}" y="{y-22}" width="28" height="40" rx="6" fill="#3B2B3F" stroke="{O}" stroke-width="3"/><rect x="{x-9}" y="{y-16}" width="18" height="26" rx="2" fill="#9FE0FF"/><path d="M{x-5} {y-8}h10M{x-5} {y-2}h7" stroke="#fff" stroke-width="2"/>'
def whistle(x, y):
    return f'<circle cx="{x}" cy="{y}" r="8" fill="#FFD34D" stroke="{O}" stroke-width="3"/><rect x="{x-20}" y="{y-5}" width="16" height="9" rx="3" fill="#FFD34D" stroke="{O}" stroke-width="3"/>'
def sparkle(x, y, s=1, c='#FFE066'):
    return f'<path transform="translate({x} {y}) scale({s})" d="M0 -14l4 10l10 4l-10 4l-4 10l-4-10l-10-4l10-4z" fill="{c}" stroke="{O}" stroke-width="2.5" stroke-linejoin="round"/>'
def zzz(x, y):
    return f'<text x="{x}" y="{y}" font-family="Mitr, sans-serif" font-weight="600" font-size="22" fill="#fff" stroke="{O}" stroke-width="4" paint-order="stroke">Z</text><text x="{x+18}" y="{y-16}" font-family="Mitr, sans-serif" font-weight="600" font-size="16" fill="#fff" stroke="{O}" stroke-width="4" paint-order="stroke">z</text>'
def sweat(x, y):
    return f'<path d="M{x} {y}q10 12 4 20q-10 2-10-8z" fill="#9FD9FF" stroke="{O}" stroke-width="2.5" stroke-linejoin="round"/>'
def qmark(x, y):
    return f'<text x="{x}" y="{y}" font-family="Mitr, sans-serif" font-weight="600" font-size="34" fill="#FFE066" stroke="{O}" stroke-width="5" paint-order="stroke">?</text>'
def note(x, y):
    return f'<g transform="translate({x} {y})"><path d="M0 0v-24l14-4v22" fill="none" stroke="{O}" stroke-width="3"/><ellipse cx="-4" cy="2" rx="6" ry="4.5" fill="{O}"/><ellipse cx="10" cy="-2" rx="6" ry="4.5" fill="{O}"/></g>'
def lines(pts):
    return ''.join(f'<path d="M{a} {b}L{c} {d}" stroke="{O}" stroke-width="3" stroke-linecap="round"/>' for a, b, c, d in pts)
def heart(x, y):
    return f'<path transform="translate({x} {y})" d="M0 6c-10-8-14-12-14-17a7 7 0 0 1 14-2a7 7 0 0 1 14 2c0 5-4 9-14 17z" fill="#FF5C8A" stroke="{O}" stroke-width="2.5"/>'

def legs(l, r, pants):
    return (limb(l, pants, 13) + limb(r, pants, 13)
            + f'<ellipse cx="{l[-1][0]}" cy="{l[-1][1]+4}" rx="11" ry="6" fill="#3B2B3F"/><ellipse cx="{r[-1][0]}" cy="{r[-1][1]+4}" rx="11" ry="6" fill="#3B2B3F"/>')
def torso(shirt):
    return (f'<path d="M90 150Q120 140 150 150L154 202Q120 210 86 202Z" fill="{shirt}" stroke="{O}" stroke-width="3" stroke-linejoin="round"/>'
            '<path d="M138 147Q149 149 150 150L154 202Q145 206 134 205Q143 176 138 147Z" fill="#000" opacity="0.14"/>'
            '<path d="M100 151q20 12 40 0" fill="none" stroke="#000" stroke-width="6" stroke-linecap="round" opacity="0.13"/>'
            '<path d="M96 160q-2 18 0 36" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity="0.35"/>')

STAND = ([(108, 200), (106, 236)], [(132, 200), (134, 236)])
# pose: head (x,y,rot,expr), arms [(pts, hand?)], legs, props_before_head, props_after, whole transform
POSES = {
  'yawn':   dict(head=(120, 92, -8, 'sleep'), arms=[[(94, 152), (74, 132), (84, 96)], [(146, 152), (164, 176), (146, 182)]], legs=STAND,
                 after=lambda: mug(146, 176) + zzz(176, 52)),
  'chug':   dict(head=(116, 90, -18, 'drink'), arms=[[(94, 152), (74, 172), (92, 186)], [(146, 152), (176, 132), (160, 104)]], legs=STAND,
                 after=lambda: mug(146, 118, -50) + '<path d="M130 132q-2 10 4 14M140 140q0 8 6 10" fill="none" stroke="#FFB627" stroke-width="4" stroke-linecap="round"/>' + sparkle(196, 70, 0.9)),
  'mc':     dict(head=(114, 90, -8, 'shout'), arms=[[(94, 152), (80, 142), (100, 130)], [(146, 152), (170, 120), (180, 82)]], legs=STAND,
                 after=lambda: mic(104, 122, 30) + sparkle(196, 66) + lines([(60, 120, 46, 112), (58, 136, 42, 136), (62, 150, 48, 158)])),
  'cool':   dict(head=(120, 92, 6, 'wink'), arms=[[(94, 152), (68, 160), (60, 138)], [(146, 152), (172, 160), (180, 138)]], legs=STAND,
                 after=lambda: f'<path d="M56 136v-12M184 136v-12" stroke="{O}" stroke-width="9" stroke-linecap="round"/><path d="M56 136v-12M184 136v-12" stroke="{SKIN}" stroke-width="4" stroke-linecap="round"/>' + sparkle(40, 90) + sparkle(204, 96, 0.8)),
  'whistle': dict(head=(116, 92, -6, 'shout'), arms=[[(94, 152), (88, 146), (106, 136)], [(146, 152), (178, 148), (206, 136)]], legs=STAND,
                 after=lambda: whistle(116, 132) + f'<path d="M206 136l18-6" stroke="{O}" stroke-width="9" stroke-linecap="round"/><path d="M206 136l18-6" stroke="{SKIN}" stroke-width="4" stroke-linecap="round"/>' + lines([(214, 110, 226, 100), (224, 124, 238, 122), (214, 150, 226, 160)])),
  'finger': dict(head=(120, 92, 8, 'smug'), arms=[[(94, 152), (72, 140), (58, 118)], [(146, 152), (168, 140), (182, 118)]], legs=STAND,
                 after=lambda: f'<path d="M58 118l-8-14M182 118l8-14" stroke="{O}" stroke-width="9" stroke-linecap="round"/><path d="M58 118l-8-14M182 118l8-14" stroke="{SKIN}" stroke-width="4" stroke-linecap="round"/>' + heart(36, 86) + heart(204, 86)),
  'collapse': dict(head=(120, 92, 0, 'sleep'), arms=[[(94, 152), (70, 166), (62, 190)], [(146, 152), (170, 166), (178, 190)]], legs=STAND,
                 wrap='translate(30 25) translate(120 170) scale(0.85) translate(-120 -170) rotate(-84 120 170)', after=lambda: zzz(138, 40), outside=lambda: '<ellipse cx="112" cy="248" rx="100" ry="7" fill="#000" opacity="0.08"/>'),
  'phone':  dict(head=(120, 94, 10, 'smug'), arms=[[(94, 152), (96, 180), (110, 172)], [(146, 152), (144, 180), (130, 172)]], legs=STAND,
                 after=lambda: phone(120, 172) + heart(176, 60) + sparkle(56, 70, 0.8)),
  'think':  dict(head=(120, 90, -10, 'think'), arms=[[(94, 152), (110, 180), (142, 174)], [(146, 152), (160, 172), (138, 146)]], legs=STAND,
                 after=lambda: qmark(176, 70) + sweat(60, 66)),
  'rps':    dict(head=(110, 92, -6, 'shout'), arms=[[(94, 152), (70, 142), (54, 122)], [(146, 152), (172, 150), (188, 140)]],
                 legs=([(108, 200), (88, 236)], [(132, 200), (158, 236)]),
                 after=lambda: f'<circle cx="192" cy="138" r="17" fill="{SKIN}" stroke="{O}" stroke-width="3"/><path d="M182 132h16M182 140h16" stroke="{O}" stroke-width="2"/>' + lines([(218, 120, 236, 116), (220, 138, 238, 138), (218, 156, 236, 162)])),
  'dance':  dict(head=(124, 90, 12, 'laugh'), arms=[[(94, 152), (66, 150), (48, 132)], [(146, 152), (166, 126), (176, 96)]],
                 legs=([(108, 200), (98, 236)], [(132, 200), (156, 210), (166, 186)]),
                 after=lambda: mug(178, 86, 10) + note(44, 96) + note(208, 150)),
  'wai':    dict(head=(120, 96, 8, 'relief'), arms=[[(94, 152), (96, 178), (114, 168)], [(146, 152), (144, 178), (126, 168)]], legs=STAND,
                 after=lambda: f'<ellipse cx="120" cy="160" rx="8" ry="16" fill="{SKIN}" stroke="{O}" stroke-width="3"/><path d="M120 146v28" stroke="{O}" stroke-width="2"/>' + sweat(176, 54) + sparkle(56, 80, 0.8) + sparkle(190, 100, 0.7)),
}
POSE_KEYS = list(POSES.keys())
SIDE = {
  'gasp':  dict(head=(120, 92, 0, 'shock'), arms=[[(94, 152), (66, 146), (80, 126)], [(146, 152), (174, 146), (160, 126)]], legs=STAND,
                after=lambda: hand(82, 126, 9) + hand(158, 126, 9) + sweat(176, 50)),
  'lol':   dict(head=(118, 92, -12, 'cry'), arms=[[(94, 152), (84, 178), (110, 184)], [(146, 152), (178, 146), (204, 136)]], legs=STAND,
                after=lambda: f'<path d="M204 136l18-6" stroke="{O}" stroke-width="9" stroke-linecap="round"/><path d="M204 136l18-6" stroke="{SKIN}" stroke-width="4" stroke-linecap="round"/>'),
  'cheer': dict(head=(120, 92, 0, 'laugh'), arms=[[(94, 152), (74, 124), (68, 94)], [(146, 152), (166, 124), (172, 94)]], legs=([(108, 200), (100, 236)], [(132, 200), (142, 236)]),
                after=lambda: sparkle(46, 70, 0.9) + sparkle(196, 66, 0.8, '#FF7FB6')),
  'film':  dict(head=(116, 94, -6, 'smug'), arms=[[(94, 152), (128, 148), (162, 124)], [(146, 152), (172, 142), (172, 118)]], legs=STAND,
                after=lambda: phone(172, 112) + '<circle cx="182" cy="96" r="5" fill="#FF3B5C" stroke="#3B2B3F" stroke-width="2"/>'),
}
SIDE['sulk'] = dict(head=(120, 96, 6, 'pout'), arms=[[(94, 152), (112, 176), (142, 166)], [(146, 152), (128, 174), (98, 166)]], legs=STAND,
                after=lambda: f'<path d="M60 40q10-14 26-8q8-12 22-4q14-2 14 12q10 8 0 16h-58q-12-6-4-16z" fill="#C9C3DA" stroke="{O}" stroke-width="3" stroke-linejoin="round"/><path d="M70 74l-4 10M86 74l-4 10M102 74l-4 10" stroke="#7FA8FF" stroke-width="3" stroke-linecap="round"/>')
SIDE_KEYS = list(SIDE.keys())
POSES.update(SIDE)

POSE_TH = {'yawn': 'หาวยาวๆ', 'chug': 'ยกซด', 'mc': 'พิธีกรจำเป็น', 'cool': 'เยส!', 'whistle': 'ปี๊ด!', 'finger': 'นายนั่นแหละ', 'collapse': 'สลบ',
           'phone': 'ส่งสติกเกอร์', 'think': 'คิดไม่ออก', 'rps': 'เป่ายิ้งฉุบ', 'dance': 'ฉลองงง', 'wai': 'รอดแล้ว'}
POSE_TH.update({'gasp': 'ว้าย', 'lol': 'ขำ', 'cheer': 'เชียร์', 'film': 'ถ่ายไว้', 'sulk': 'งอน'})

def figure(ch, pose_key):
    P = POSES[pose_key]; c = ch
    hx, hy, hr, ex = P['head']
    s = legs(P['legs'][0], P['legs'][1], c['pants']) + torso(c['shirt']) + c['body_extra']()
    for arm in P['arms']:
        s += limb(arm, c['shirt'], 12) + hand(arm[-1][0], arm[-1][1])
    head = c['back'] + FACE + expr(ex, c['iris']) + c['front'] + c['acc'] + c['after']
    s += f'<g transform="translate({hx} {hy}) rotate({hr}) scale(0.8)">{head}</g>'
    s += P['after']()
    if P.get('wrap'):
        s = f'<g transform="{P["wrap"]}">{s}</g>'
    if P.get('outside'):
        s = s + P['outside']()
    return s

