"""Build assets/case-data.js for the แฟ้มคดี game: cards, clue tiles and role art.

    python3 tools/cases.py
"""
import json, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from art import *

# ---------- the deck ----------
# หลักฐาน: the thing used to wreck the party
ITEMS = ('เค้กเคาท์ดาวน์ ไมค์คาราโอเกะ พลุ รีโมตแอร์ ถุงเท้า หมวกปาร์ตี้ ลูกโป่ง ป้ายไฟ ถังน้ำแข็ง ซอสพริก วาซาบิ ปากกาเมจิก '
         'กากเพชร ปลั๊กพ่วง ลำโพง ไฟฉาย เทปกาว กรรไกร ไม้เซลฟี่ ทิชชู่ หมอน ผ้าห่ม ตุ๊กตาหมี กล่องของขวัญ ริบบิ้น ซองอั่งเปา '
         'ลอตเตอรี่ บัตรคอนเสิร์ต ร่ม รองเท้าแตะ ปืนฉีดน้ำ ลิปสติก สเปรย์ผม หมูกระทะ ชานมไข่มุก ทุเรียน ปลาร้า น้ำปลา ไข่ไก่ '
         'ข้าวเหนียว มาม่า ถั่วลิสง มะนาว ส้มโอ กีตาร์ กลอง นกหวีด นาฬิกาปลุก พวงกุญแจ กุญแจรถ พาวเวอร์แบงก์ สายชาร์จ '
         'หูฟัง จอยเกม ไพ่ ลูกเต๋า หน้ากาก แก้วเบียร์ ขวดโซดา ป้ายชื่อ โดรน หม้อไฟฟ้า ไม้กวาด เสื่อ').split()
# วิธีป่วน: how it was done
METHODS = ['แอบซ่อนไว้', 'สลับกับของปลอม', 'ผสมลงในเครื่องดื่ม', 'ทาให้ทั่ว', 'ห่อเป็นของขวัญ', 'โยนลงสระ', 'แช่ช่องฟรีซ',
           'เปิดเสียงดังสุด', 'ถอดปลั๊กหนี', 'ตัดสาย', 'พันเทปกาว', 'แอบกินจนหมด', 'โพสต์ขายออนไลน์', 'ถ่ายคลิปลงโซเชียล',
           'พ่นสีทับ', 'เทน้ำใส่', 'เขย่าแรงๆ', 'ยัดใส่กระเป๋าเพื่อน', 'ตั้งปลุกตอนตีสาม', 'เปลี่ยนรหัสไวไฟ', 'ปิดไฟทั้งบ้าน',
           'ส่งผิดกลุ่มไลน์', 'แกล้งหลับ', 'ทำเป็นไม่รู้ไม่เห็น', 'ให้เพื่อนรับผิดแทน', 'หลอกว่าเป็นของฟรี', 'ยัดใต้โซฟา',
           'แขวนบนพัดลม', 'เอาไปให้หมาข้างบ้าน', 'เข้าไมโครเวฟ', 'ตัดต่อรูป', 'เปลี่ยนเพลย์ลิสต์', 'จุดผิดเวลา', 'เขียนชื่อคนอื่นไว้',
           'โรยพริก', 'ห่อฟอยล์', 'เปิดโหมดเครื่องบิน', 'วางไว้หน้าประตู', 'เอาไปคืนร้าน', 'ฝังในกระถางต้นไม้']

# แผ่นเบาะแส: the File Keeper marks one answer on each tile
FIXED_TILES = [
    ('ผลที่เกิดขึ้น', ['ทั้งวงขำ', 'มีคนน้ำตาไหล', 'ของพัง', 'งานล่ม', 'มีคนเปียก', 'ไม่มีใครรู้ตัว']),
    ('ที่เกิดเหตุ', ['ห้องนั่งเล่น', 'ครัว', 'ห้องน้ำ', 'ระเบียง', 'ลานจอดรถ', 'หน้าบ้าน']),
]
TILES = [
    ('ช่วงเวลา', ['หัวค่ำ', 'ก่อนนับถอยหลัง', 'ตอนนับถอยหลัง', 'หลังเที่ยงคืน', 'ตีสาม', 'เช้าวันใหม่']),
    ('อารมณ์คนร้าย', ['สนุก', 'แค้น', 'เมา', 'เบื่อ', 'อิจฉา', 'ไม่ได้ตั้งใจ']),
    ('สีที่เกี่ยวข้อง', ['แดง', 'เหลือง', 'เขียว', 'ฟ้า', 'ดำ', 'ขาว']),
    ('ขนาด', ['จิ๋วมาก', 'เล็ก', 'พอดีมือ', 'ใหญ่', 'ใหญ่มาก', 'ยาว']),
    ('ทำจาก', ['กระดาษ', 'พลาสติก', 'โลหะ', 'ผ้า', 'ของกิน', 'ไฟฟ้า']),
    ('เสียง', ['เงียบสนิท', 'ดังปัง', 'ซ่า', 'ครืดคราด', 'เป็นเพลง', 'เสียงหัวเราะ']),
    ('กลิ่น', ['หอม', 'เหม็น', 'ฉุนเผ็ด', 'หวาน', 'เปรี้ยว', 'ไม่มีกลิ่น']),
    ('ราคา', ['ฟรี', 'หลักสิบ', 'หลักร้อย', 'หลักพัน', 'หลักหมื่น', 'ประเมินค่าไม่ได้']),
    ('ความรู้สึกคนโดน', ['ตกใจ', 'โกรธ', 'ขำ', 'เขิน', 'เสียดาย', 'งง']),
    ('ร่องรอย', ['รอยเท้า', 'เศษอาหาร', 'คราบน้ำ', 'กากเพชร', 'ลายมือ', 'ไม่มีร่องรอย']),
    ('ส่วนของร่างกาย', ['มือ', 'ปาก', 'จมูก', 'หู', 'ตา', 'เท้า']),
    ('อุณหภูมิ', ['เย็นจัด', 'เย็น', 'ปกติ', 'อุ่น', 'ร้อน', 'ร้อนจัด']),
    ('คนที่เห็น', ['ไม่มีใคร', 'หนึ่งคน', 'สองสามคน', 'ครึ่งวง', 'เกือบทุกคน', 'ทุกคน']),
    ('ใช้เวลา', ['ไม่กี่วินาที', 'ไม่กี่นาที', 'ครึ่งชั่วโมง', 'ชั่วโมงหนึ่ง', 'ทั้งคืน', 'หลายวัน']),
    ('รสชาติ', ['หวาน', 'เค็ม', 'เผ็ด', 'เปรี้ยว', 'ขม', 'จืด']),
    ('การเคลื่อนไหว', ['หมุน', 'ตก', 'ไหล', 'ลอย', 'แตก', 'นิ่ง']),
    ('แสง', ['มืดสนิท', 'สลัว', 'กะพริบ', 'สว่างจ้า', 'หลากสี', 'แสงจากมือถือ']),
    ('ความถี่', ['ครั้งเดียว', 'สองครั้ง', 'บ่อยมาก', 'ทุกปี', 'ครั้งแรก', 'ซ้ำไปซ้ำมา']),
]

# ---------- art ----------
def magnifier(x, y, s=1, r=-30):
    return (f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><rect x="-5" y="18" width="10" height="34" rx="4" fill="#8A5A2B" stroke="{PL}" stroke-width="3"/>'
            f'<circle r="22" fill="#C9E9FF" stroke="{PL}" stroke-width="5"/><path d="M-10 -8q6-8 16-6" stroke="#fff" stroke-width="4" fill="none" stroke-linecap="round"/></g>')


def folder(x, y, rot=-6, label_t='ลับ'):
    return (f'<g transform="translate({x} {y}) rotate({rot})"><path d="M-40 -26h26l6 8h48v52h-80z" fill="#F2C46B" stroke="{PL}" stroke-width="3" stroke-linejoin="round"/>'
            f'<rect x="-40" y="-14" width="80" height="48" rx="3" fill="#FFD98A" stroke="{PL}" stroke-width="3"/>'
            f'<g transform="rotate(-8)"><rect x="-22" y="-2" width="44" height="20" rx="4" fill="none" stroke="#E0414E" stroke-width="3"/>{txt(0, 14, label_t, 14, "#E0414E")}</g></g>')


def tape():
    return ('<g transform="rotate(-8 150 250)"><rect x="-20" y="236" width="340" height="24" fill="#FFD34D" stroke="#3B2B3F" stroke-width="3"/>'
            + ''.join(f'<path d="M{x} 236l14 24" stroke="#3B2B3F" stroke-width="7"/>' for x in range(-10, 320, 34))
            + txt(150, 254, 'ห้ามผ่าน · ที่เกิดเหตุ · ห้ามผ่าน', 13, '#3B2B3F') + '</g>')


def qmarks():
    return qmark(40, 60) + qmark(250, 40) + qmark(214, 110)


def eye(x, y):
    return (f'<g transform="translate({x} {y})"><path d="M-26 0q26-24 52 0q-26 24-52 0z" fill="#fff" stroke="{PL}" stroke-width="3"/>'
            f'<circle r="9" fill="#3D7BFF" stroke="{PL}" stroke-width="2.5"/><circle r="4" fill="{PL}"/><circle cx="3" cy="-3" r="2" fill="#fff"/></g>')


SOLO_ROLE = 'translate(40 30) scale(0.86)'
# role id: name, team, pose, props behind, props in front, silhouette?, one-line goal
ROLES = {
    'keeper': dict(name='ผู้คุมแฟ้ม', team='good', pose='think', back=FLOOR, front=folder(232, 160), dark=False, bg='#FFE9A8',
                   goal='คุณรู้คำตอบ ใบ้ได้ด้วยแผ่นเบาะแสเท่านั้น ห้ามพูด ห้ามทำหน้า ห้ามมองใครเป็นพิเศษ'),
    'culprit': dict(name='คนร้าย', team='bad', pose='cool', back=FLOOR + qmarks(), front='', dark=True, bg='#FFC6CA',
                    goal='เลือกหลักฐาน 1 ใบกับวิธีป่วน 1 ใบจากการ์ดของคุณเอง แล้วเนียนให้รอดจนจบสามรอบ'),
    'accomplice': dict(name='ผู้สมรู้ร่วมคิด', team='bad', pose='phone', back=FLOOR, front='', dark=True, bg='#DCCFFF',
                       goal='คุณรู้ว่าใครคือคนร้ายและรู้คำตอบ ช่วยพาวงไปผิดทางโดยไม่ให้ตัวเองโดนจับ'),
    'witness': dict(name='พยาน', team='good', pose='gasp', back=FLOOR, front=eye(232, 40), dark=False, bg='#BDEFE4',
                    goal='คุณเห็นคนร้ายแวบเดียว ช่วยวงแบบเนียนๆ ถ้าคนร้ายจับได้ว่าคุณคือพยาน ฝ่ายร้ายจะพลิกชนะ'),
    'detective': dict(name='นักสืบ', team='good', pose='think', back=FLOOR, front=magnifier(226, 120), dark=False, bg='#C7DCFF',
                      goal='อ่านแผ่นเบาะแสให้ออก แล้วชี้ตัวให้ถูกทั้งหลักฐานและวิธีป่วน คุณชี้ได้ครั้งเดียว'),
}
CASE_SCENE = dict(b=ENV['partyL'] + qmarks(), s=[['gasp', 'translate(-20 50) scale(0.78)'], ['think', 'translate(320 50) scale(-0.78 0.78)']],
                  f=folder(150, 196, -4) + tape())

data = dict(items=ITEMS, methods=METHODS, fixed=FIXED_TILES, tiles=TILES, case=CASE_SCENE,
            roles={k: dict(name=v['name'], team=v['team'], goal=v['goal'], bg=v['bg'], dark=v['dark'],
                           sc=dict(b=v['back'], s=[[v['pose'], SOLO_ROLE]], f=v['front'])) for k, v in ROLES.items()})
assert len(set(ITEMS)) == len(ITEMS) and len(set(METHODS)) == len(METHODS)
out = os.path.join(HERE, '..', 'assets', 'case-data.js')
with open(out, 'w', encoding='utf-8') as f:
    f.write('// Generated by tools/cases.py\n')
    f.write('window.CASE = ' + json.dumps(data, ensure_ascii=False, separators=(',', ':')) + ';\n')
print('wrote', os.path.relpath(out), os.path.getsize(out), 'bytes,', len(ITEMS), 'items,', len(METHODS), 'methods,', len(TILES) + 2, 'tiles')
