/* สุ่มไพ่: draw playing cards one at a time from a full 52-card deck.
   No card repeats until the deck runs out; the deck and its order survive a reload. */
{
  const $ = (id) => document.getElementById(id);
  const KEY = 'dudedeum.cards.v1';
  const SUITS = [{ s: '♠', n: 'โพดำ', red: false }, { s: '♥', n: 'โพแดง', red: true }, { s: '♦', n: 'ข้าวหลามตัด', red: true }, { s: '♣', n: 'ดอกจิก', red: false }];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const card = (i) => ({ r: RANKS[i % 13], ...SUITS[Math.floor(i / 13)] });
  const shuffled = () => { const a = Array.from({ length: 52 }, (_, i) => i); for (let i = 51; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  let S;
  try { S = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { S = null; }
  if (!S || !Array.isArray(S.order) || S.order.length !== 52 || new Set(S.order).size !== 52 || !(S.pos >= 0 && S.pos <= 52)) S = { order: shuffled(), pos: 0 };
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } };

  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); }
  function face(i) {
    const c = card(i), cls = c.red ? 'red' : 'black';
    const court = 'JQK'.includes(c.r) ? ' court' : '';
    return `<span class="face ${cls}${court}"><span class="corner tl"><b>${c.r}</b><i>${c.s}</i></span>
      <span class="mid"><b>${c.r}</b><i>${c.s}</i></span><span class="corner br"><b>${c.r}</b><i>${c.s}</i></span></span>`;
  }
  const back = (txt) => `<span class="back"><span>${txt || 'dudedeum'}</span></span>`;
  function render(flip) {
    const el = $('card'), left = 52 - S.pos;
    if (S.pos === 0) { el.innerHTML = back('แตะเพื่อจั่ว'); el.setAttribute('aria-label', 'แตะเพื่อจั่วไพ่ใบแรก'); }
    else {
      const c = card(S.order[S.pos - 1]);
      el.innerHTML = face(S.order[S.pos - 1]);
      el.setAttribute('aria-label', `ไพ่ที่ได้ ${c.r} ${c.n} แตะเพื่อจั่วใบต่อไป`);
    }
    if (flip) { el.classList.remove('flip'); void el.offsetWidth; el.classList.add('flip'); }
    $('left').textContent = left ? `เหลือ ${left} ใบ` : 'หมดสำรับ';
    $('draw').textContent = left ? 'จั่วไพ่' : 'สับใหม่แล้วจั่ว';
    $('hint').textContent = left === 52 ? 'แตะไพ่หรือกดปุ่มจั่วได้เลย' : left ? `ใบที่ ${S.pos} จาก 52` : 'ครบ 52 ใบแล้ว กดสับใหม่เพื่อเริ่มสำรับใหม่';
    document.querySelector('.pile').dataset.left = String(Math.min(3, Math.ceil(left / 17)));
    $('drawn').textContent = `${S.pos} ใบ`;
    const h = S.order.slice(0, S.pos).reverse();
    $('hist').innerHTML = h.length ? h.map((i, k) => { const c = card(i); return `<span class="mini ${c.red ? 'red' : 'black'}${k === 0 ? ' last' : ''}">${c.r}<i>${c.s}</i></span>`; }).join('') : '<p class="empty">ยังไม่มีไพ่ออก</p>';
  }
  function draw() {
    if (S.pos >= 52) { S = { order: shuffled(), pos: 0 }; toast('สับสำรับใหม่แล้ว'); }
    S.pos += 1; save(); render(true);
    if (navigator.vibrate) navigator.vibrate(12);
  }
  function reshuffle() {
    if (S.pos > 0 && S.pos < 52 && !confirm(`ยังเหลือ ${52 - S.pos} ใบ จะสับใหม่ทั้งสำรับเลยไหม`)) return;
    S = { order: shuffled(), pos: 0 }; save(); render(true); toast('สับสำรับใหม่แล้ว ครบ 52 ใบ');
  }
  $('draw').addEventListener('click', draw);
  $('card').addEventListener('click', draw);
  $('reshuffle').addEventListener('click', reshuffle);
  document.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'Enter') && e.target === document.body) { e.preventDefault(); draw(); } });
  render(false);
}
