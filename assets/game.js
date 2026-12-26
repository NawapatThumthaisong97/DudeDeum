/* dudedeum: the game. Card data and drawings come from assets/data.js (built by tools/build.py). */
{
  const D = window.DD;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffled = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const SAVE_KEY = 'dudedeum.v1';
  const SAMPLE = ['แบม', 'ต้น', 'มิว', 'โอ๊ต'];
  const AV_BG = ['#FFD8A8', '#FFC6CA', '#DCCFFF', '#BDEFE4', '#C7DCFF', '#FFD3EC'];
  const ITEM = { pass: 'ผ่าน', toss: 'โยน', mirror: 'กระจก' };
  const N = D.cards.length;
  const byChip = (t) => D.cards.find((c) => c.chip === t) || D.cards[0];

  // ---------- drawing ----------
  function figure(ci, pose) {
    const c = D.chars[ci], P = D.poses[pose];
    const head = c.h1 + D.face + D.ex[P.e].split('§I').join(c.i) + c.h2;
    return P.t.split('§P').join(c.p).split('§S').join(c.s).split('§B').join(c.b).split('§H').join(head);
  }
  function sceneSVG(card, cast, label) {
    const sc = card.sc;
    const figs = sc.s.map((sl, n) => `<g transform="${sl[1]}">${figure(cast[n], sl[0])}</g>`).join('');
    return `<svg class="scene" viewBox="0 -24 300 300" role="img" aria-label="${esc(label)}">${sc.b}${figs}${sc.f}</svg>`;
  }
  function fxSVG(k) {
    return `<svg class="fx" viewBox="0 0 300 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${D.fx[k] || ''}</svg>`;
  }
  function avatar(ci) {
    const c = D.chars[ci];
    return `<svg viewBox="-84 -104 168 176" aria-hidden="true">${c.h1}${D.face}${D.ex.laugh.split('§I').join(c.i)}${c.h2}</svg>`;
  }
  function icon(cat) {
    return `<svg viewBox="0 0 24 24" aria-hidden="true">${D.icons[cat] || ''}</svg>`;
  }

  // ---------- state ----------
  let S, imgs = [], folderImgs = [];
  function fresh(names) {
    return {
      v: 1,
      players: (names || SAMPLE).map((n) => ({ name: n, sips: 0, items: [] })),
      mode: 'normal', order: shuffled([...Array(N).keys()]), pos: 0,
      cur: null, turn: 0, dir: 1, role: null, hist: [], useImgs: false,
    };
  }
  function valid(s) {
    if (!(s && s.v === 1 && Array.isArray(s.players) && s.players.length >= 2 && Array.isArray(s.order) && s.order.length <= N)) return false;
    if (s.order.length < N) {   // a game saved before new cards were added: shuffle the new ones into the cards not drawn yet
      const have = new Set(s.order), extra = [...Array(N).keys()].filter((k) => !have.has(k));
      s.order = s.order.slice(0, s.pos).concat(shuffled(s.order.slice(s.pos).concat(extra)));
      s.ended = false;
    }
    return true;
  }
  function save() {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify(S)); } catch (e) { /* private mode */ }
  }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); if (valid(s)) return s; } catch (e) { /* ignore */ }
    return null;
  }

  // ---------- helpers ----------
  const P = () => S.players;
  const nameOf = (i) => (P()[i] ? P()[i].name || `คนที่ ${i + 1}` : '');
  function sipLabel(card) {
    if (!card.sips) return 'ไม่ต้องดื่ม';
    const n = S.mode === 'light' ? Math.min(card.sips, 1) : card.sips;
    return `${D.cats[card.cat].pen} ${n} ${S.mode === 'water' ? 'จิบน้ำ' : 'จิบ'}`;
  }
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200);
  }
  const allImgs = () => folderImgs.concat(imgs);

  // ---------- actions ----------
  function draw() {
    if (S.pos >= N) { S.ended = true; save(); render(true); return; }
    const n = P().length;
    const i = S.order[S.pos];
    const card = D.cards[i];
    const drawer = ((S.turn % n) + n) % n;
    S.pos += 1;
    const cast = shuffled([0, 1, 2, 3, 4, 5]).slice(0, 2);
    const pool = allImgs();
    S.cur = { i, cast, drawer, fx: rnd(3), img: S.useImgs && pool.length ? rnd(pool.length) : null, skipped: false };
    if (card.cat === 'role') S.role = { i, holder: drawer };
    if (card.fx === 'clear') S.role = null;
    if (card.fx === 'pass' || card.fx === 'toss' || card.fx === 'mirror') P()[drawer].items.push(card.fx);
    if (card.fx === 'reverse') S.dir = -S.dir;
    S.turn = (drawer + S.dir + n) % n;
    S.hist.unshift({ i, who: drawer });
    S.hist = S.hist.slice(0, 6);
    save();
    render(true);
  }
  function reshuffle() {
    const names = P().map((p) => p.name), mode = S.mode, useImgs = S.useImgs;
    S = fresh(names); S.mode = mode; S.useImgs = useImgs;
    save(); render(true);
    toast(`สับการ์ดใหม่แล้ว ครบ ${N} ใบ`);
  }
  function addSip(pi) {
    P()[pi].sips += 1; save(); renderPlayers();
    document.querySelectorAll(`[data-p="${pi}"]`).forEach((el) => {
      const s = document.createElement('span'); s.className = 'pop'; s.textContent = '+1'; el.appendChild(s);
      setTimeout(() => s.remove(), 800);
    });
  }
  function useItem(pi, kind) {
    const it = P()[pi].items, k = it.indexOf(kind);
    if (k < 0) return;
    it.splice(k, 1);
    if (kind === 'pass' && S.cur && S.cur.drawer === pi) { S.cur.skipped = true; toast(`${nameOf(pi)} ใช้การ์ดผ่าน รอดไปหนึ่งใบ`); }
    else if (kind === 'toss') toast(`${nameOf(pi)} ใช้การ์ดโยน ชี้ให้ใครก็ได้ดื่มแทน`);
    else if (kind === 'mirror') toast(`${nameOf(pi)} ใช้การ์ดกระจก คำสั่งเด้งกลับไปหาคนสั่ง`);
    save(); render(false);
  }

  // ---------- rendering ----------
  function playerChip(p, i, on) {
    const items = p.items.length ? `<span class="items">${Object.keys(ITEM).filter((k) => p.items.includes(k)).map((k) => `<i>${ITEM[k]}${p.items.filter((x) => x === k).length > 1 ? ' ×' + p.items.filter((x) => x === k).length : ''}</i>`).join('')}</span>` : '';
    return `<button class="player${on ? ' on' : ''}" data-p="${i}" aria-label="${esc(nameOf(i))} จิบไป ${p.sips} แตะเพื่อเพิ่มหนึ่งจิบ">
      <span class="av" style="background:${AV_BG[i % 6]}">${avatar(i % 6)}</span>
      <span><b>${esc(nameOf(i))}</b><small>${on ? 'ตาคุณ · ' : ''}จิบไป ${p.sips}</small></span>${items}</button>`;
  }
  function renderPlayers() {
    const n = P().length, next = ((S.turn % n) + n) % n;
    const html = P().map((p, i) => playerChip(p, i, i === next)).join('');
    $('players').innerHTML = html;
    $('playersBig').innerHTML = html;
  }
  function renderRole() {
    const strip = $('roleStrip'), txt = $('roleText');
    if (S.role && D.cards[S.role.i]) {
      const t = `${esc(nameOf(S.role.holder))}: ${esc(D.cards[S.role.i].text)}`;
      strip.hidden = false; strip.innerHTML = `<b>โรลตอนนี้</b> · ${t}`;
      txt.innerHTML = t; txt.className = '';
    } else {
      strip.hidden = true;
      txt.textContent = 'ยังไม่มีใครได้ตำแหน่ง รอแป๊บ'; txt.className = 'empty';
    }
  }
  function renderHist() {
    const h = S.hist.slice(1, 4);
    $('hist').innerHTML = h.length ? h.map((x) => {
      const c = D.cards[x.i], cat = D.cats[c.cat];
      return `<div class="hcard"><em style="background:${cat.deep}">${cat.name}</em><p>${esc(c.text)}</p><small>โดน: ${esc(nameOf(x.who))}</small></div>`;
    }).join('') : '<p class="none">ยังไม่มีใครโดน เริ่มสุ่มเลย</p>';
  }
  function itemButtons() {
    const out = [];
    P().forEach((p, pi) => {
      [...new Set(p.items)].forEach((k) => {
        if (k === 'pass' && !(S.cur && S.cur.drawer === pi && !S.cur.skipped && !D.cards[S.cur.i].fx)) return;
        const label = k === 'pass' ? `${nameOf(pi)} ใช้การ์ดผ่าน ข้ามใบนี้` : `${nameOf(pi)} ใช้การ์ด${ITEM[k]}`;
        out.push(`<button class="${k === 'pass' ? 'hot' : ''}" data-use="${pi}:${k}">${esc(label)}</button>`);
      });
    });
    return out.length ? `<div class="card-act">${out.join('')}</div>` : '';
  }
  function renderCard(animate) {
    const el = $('card');
    let html;
    if (!S.cur) {
      const c = byChip('ชนแก้ว');
      el.style.setProperty('--bg', '#FFE9A8'); el.style.setProperty('--deep2', '#3B2B3F');
      html = `<div class="art">${fxSVG(0)}${sceneSVG(c, [0, 2], 'ตัวละครสองตัวชนแก้วฉลองปีใหม่')}<span class="chip cat">${icon('special')}dudedeum</span></div>
        <div class="card-body"><p class="card-text">พร้อมยัง? ตั้งชื่อเพื่อนในวงที่ปุ่มฟันเฟืองมุมขวาบน แล้วกดสุ่มเพื่อเปิดใบแรก</p>
        <div class="card-foot"><span class="sip">${N} ใบ · 6 หมวด</span><span class="tag">ตาแรก: ${esc(nameOf(((S.turn % P().length) + P().length) % P().length))}</span></div></div>`;
    } else {
      const card = D.cards[S.cur.i], cat = D.cats[card.cat];
      const lead = D.chars[S.cur.cast[0]].n;
      el.style.setProperty('--bg', cat.bg); el.style.setProperty('--deep2', cat.deep);
      const pool = allImgs();
      const art = S.cur.img != null && pool.length
        ? `<img src="${esc(pool[S.cur.img % pool.length])}" alt="รูปของคุณ">`
        : fxSVG(S.cur.fx) + sceneSVG(card, S.cur.cast, `ฉากการ์ด ${card.chip}`);
      const tag = card.tag.split('คนเปิดการ์ด').join(nameOf(S.cur.drawer));
      const held = card.fx === 'pass' || card.fx === 'toss' || card.fx === 'mirror'
        ? `<p class="card-note">${esc(nameOf(S.cur.drawer))} เก็บการ์ด${ITEM[card.fx]}ไว้แล้ว ดูได้ที่ชื่อผู้เล่น</p>` : '';
      const extra = card.fx === 'reverse' ? `<p class="card-note">ตาต่อไปเป็นของ ${esc(nameOf(S.turn))}</p>` : '';
      html = `<span class="stamp">${S.cur.skipped ? 'ผ่าน!' : 'ตา ' + esc(nameOf(S.cur.drawer)) + '!'}</span>
        <div class="art">${art}
          <span class="chip cat">${icon(card.cat)}${cat.name}</span>
          <span class="chip pose">${esc(card.chip)}</span>
          ${S.cur.img == null ? `<span class="chip who">${esc(lead)}</span>` : ''}
        </div>
        <div class="card-body">
          <p class="card-text"${S.cur.skipped ? ' style="text-decoration: line-through; opacity: .55"' : ''}>${esc(card.text)}</p>
          <div class="card-foot"><span class="sip">${sipLabel(card)}</span><span class="tag">${esc(tag)} · #${String(card.id).padStart(2, '0')}</span></div>
          ${held}${extra}${itemButtons()}
        </div>`;
    }
    el.innerHTML = html;
    if (animate) { el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter'); }
  }
  function renderEnd() {
    const el = $('card'), c = byChip('พักยก');
    el.style.setProperty('--bg', '#FFD3EC'); el.style.setProperty('--deep2', '#D13B88');
    const top = P().map((p, i) => [p.sips, i]).sort((a, b) => b[0] - a[0])[0];
    el.innerHTML = `<div class="art">${fxSVG(0)}${sceneSVG(c, [1, 4], 'ตัวละครพักดื่มน้ำ')}<span class="chip cat">${icon('special')}หมดกอง</span></div>
      <div class="card-body"><p class="card-text">ครบ ${N} ใบแล้ว! ${top && top[0] > 0 ? `แชมป์คืนนี้คือ ${esc(nameOf(top[1]))} จิบไป ${top[0]}` : 'ทุกคนรอดมาได้'} ดื่มน้ำสักแก้ว แล้วกดสับใหม่ถ้ายังไหว</p>
      <div class="card-act"><button class="hot" data-act="reshuffle">สับใหม่ เล่นต่อ</button></div></div>`;
    el.classList.remove('enter'); void el.offsetWidth; el.classList.add('enter');
  }
  function render(animate) {
    $('count').textContent = S.pos ? `ใบที่ ${S.pos} · เหลือ ${N - S.pos}` : `${N} ใบ`;
    document.querySelectorAll('#modes button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
    renderPlayers(); renderRole(); renderHist();
    if (S.ended) renderEnd(); else renderCard(animate);
    $('draw').textContent = S.ended ? 'หมดกองแล้ว' : S.pos >= N ? 'ดูสรุปท้ายเกม' : (S.cur ? 'สุ่มดิ รออะไร' : 'เปิดใบแรก');
  }

  // ---------- settings ----------
  function renderEdit() {
    $('editPlayers').innerHTML = P().map((p, i) => `<div class="ep">
      <span class="av" style="background:${AV_BG[i % 6]}">${avatar(i % 6)}</span>
      <input id="pn${i}" data-name="${i}" value="${esc(p.name)}" maxlength="16" aria-label="ชื่อผู้เล่นคนที่ ${i + 1}" autocomplete="off">
      <button class="step" data-sip="${i}:-1" aria-label="ลดจิบของ ${esc(nameOf(i))}">−</button>
      <span class="sips">${p.sips} จิบ</span>
      <button class="step" data-del="${i}" aria-label="ลบ ${esc(nameOf(i))} ออกจากวง"${P().length <= 2 ? ' disabled' : ''}>×</button>
    </div>`).join('');
    $('addPlayer').disabled = P().length >= 12;
    $('useImgs').checked = !!S.useImgs;
    const n = allImgs().length;
    $('imgCount').textContent = n ? `${n} รูป` : 'ยังไม่มีรูป';
    $('useImgs').disabled = !n;
  }
  function openSettings() { renderEdit(); $('settings').hidden = false; setTimeout(() => $('closeSettings').focus(), 30); }
  function closeSettings() { $('settings').hidden = true; render(false); $('openSettings').focus(); }

  // ---------- own images (IndexedDB) ----------
  function openDB(cb) {
    try {
      const r = indexedDB.open('dudedeum', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('memes', { autoIncrement: true });
      r.onsuccess = () => cb(r.result);
      r.onerror = () => cb(null);
    } catch (e) { cb(null); }
  }
  function shrink(file, cb) {
    const fr = new FileReader();
    fr.onerror = () => cb(null);
    fr.onload = () => {
      if (file.type === 'image/gif') { cb(fr.result); return; }
      const im = new Image();
      im.onerror = () => cb(null);
      im.onload = () => {
        const k = Math.min(1, 1080 / Math.max(im.width, im.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
        cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height);
        let u; try { u = cv.toDataURL('image/jpeg', 0.85); } catch (e) { u = fr.result; }
        cb(u);
      };
      im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  let db = null;
  function addFiles(list) {
    const files = Array.from(list || []).filter((f) => /^image\//.test(f.type));
    const added = [];
    const next = () => {
      if (!files.length) {
        imgs = imgs.concat(added);
        if (db) { try { const st = db.transaction('memes', 'readwrite').objectStore('memes'); added.forEach((u) => st.add(u)); } catch (e) { /* ignore */ } }
        if (added.length) { S.useImgs = true; save(); toast(`เพิ่มรูปแล้ว ${added.length} รูป`); }
        renderEdit();
        return;
      }
      shrink(files.shift(), (u) => { if (u) added.push(u); next(); });
    };
    next();
  }
  function clearImgs() {
    if (db) { try { db.transaction('memes', 'readwrite').objectStore('memes').clear(); } catch (e) { /* ignore */ } }
    imgs = []; S.useImgs = folderImgs.length > 0 && S.useImgs;
    if (S.cur) S.cur.img = null;
    save(); renderEdit(); toast('ลบรูปที่เพิ่มในเครื่องนี้แล้ว');
  }

  // ---------- decoration ----------
  function decorate() {
    const w = Math.max(320, window.innerWidth), n = Math.max(8, Math.round(w / 52)), sag = w > 800 ? 14 : 10;
    const cols = ['#FF5A5F', '#FFE066', '#3D7BFF', '#2BB5A0', '#FF7FB6', '#A578FF'];
    let s = `<path d="M0 4Q${w / 2} ${4 + sag * 2} ${w} 4" fill="none" stroke="#FFF4E8" stroke-width="2.5"/>`;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, x = w * t, y = 4 + sag * 4 * t * (1 - t);
      s += `<path d="M${(x - 12).toFixed(0)} ${y.toFixed(0)}L${(x + 12).toFixed(0)} ${y.toFixed(0)}L${x.toFixed(0)} ${(y + 22).toFixed(0)}Z" fill="${cols[i % 6]}" stroke="#3B2B3F" stroke-width="2.5" stroke-linejoin="round"/>`;
    }
    const b = $('bunting'); b.setAttribute('viewBox', `0 0 ${w} 60`); b.innerHTML = s;
    const h = Math.max(600, window.innerHeight);
    const spots = [[w * 0.86, 96, 26, '#FFE066'], [w * 0.1, 130, 18, '#FF7FB6'], [w * 0.93, h - 90, 22, '#7FD3FF'], [w * 0.05, h - 150, 16, '#FFE066'], [w * 0.5, h - 30, 14, '#FF7FB6']];
    let f = '';
    spots.forEach(([x, y, r, c]) => {
      for (let a = 0; a < 360; a += 30) {
        const ra = a * Math.PI / 180;
        f += `<path d="M${(x + r * 0.35 * Math.cos(ra)).toFixed(0)} ${(y + r * 0.35 * Math.sin(ra)).toFixed(0)}L${(x + r * Math.cos(ra)).toFixed(0)} ${(y + r * Math.sin(ra)).toFixed(0)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`;
      }
      f += `<circle cx="${x.toFixed(0)}" cy="${y}" r="3" fill="${c}"/>`;
    });
    const fw = $('fireworks'); fw.setAttribute('viewBox', `0 0 ${w} ${h}`); fw.innerHTML = f;
  }

  // ---------- events ----------
  function bind() {
    $('draw').addEventListener('click', draw);
    $('shuffle').addEventListener('click', reshuffle);
    $('modes').addEventListener('click', (e) => {
      const b = e.target.closest('button[data-mode]'); if (!b) return;
      S.mode = b.dataset.mode; save(); render(false);
    });
    const onPlayer = (e) => { const b = e.target.closest('[data-p]'); if (b) addSip(+b.dataset.p); };
    $('players').addEventListener('click', onPlayer);
    $('playersBig').addEventListener('click', onPlayer);
    $('card').addEventListener('click', (e) => {
      const u = e.target.closest('[data-use]');
      if (u) { const [pi, k] = u.dataset.use.split(':'); useItem(+pi, k); return; }
      if (e.target.closest('[data-act="reshuffle"]')) reshuffle();
    });
    $('openSettings').addEventListener('click', openSettings);
    $('closeSettings').addEventListener('click', closeSettings);
    $('doneSettings').addEventListener('click', closeSettings);
    $('settings').addEventListener('click', (e) => { if (e.target === $('settings')) closeSettings(); });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !$('settings').hidden) closeSettings();
      else if ((e.key === ' ' || e.key === 'Enter') && $('settings').hidden && document.activeElement === document.body) { e.preventDefault(); $('draw').click(); }
    });
    $('editPlayers').addEventListener('input', (e) => {
      const i = e.target.dataset.name; if (i == null) return;
      P()[+i].name = e.target.value.trim().slice(0, 16); save();
    });
    $('editPlayers').addEventListener('click', (e) => {
      const d = e.target.closest('[data-del]'), s = e.target.closest('[data-sip]');
      if (d && P().length > 2) {
        const i = +d.dataset.del;
        P().splice(i, 1);
        if (S.role) { if (S.role.holder === i) S.role = null; else if (S.role.holder > i) S.role.holder -= 1; }
        S.hist = S.hist.filter((h) => h.who !== i).map((h) => ({ i: h.i, who: h.who > i ? h.who - 1 : h.who }));
        if (S.cur && S.cur.drawer === i) S.cur = null; else if (S.cur && S.cur.drawer > i) S.cur.drawer -= 1;
        S.turn = S.turn % P().length;
        save(); renderEdit();
      } else if (s) {
        const [i, k] = s.dataset.sip.split(':').map(Number);
        P()[i].sips = Math.max(0, P()[i].sips + k); save(); renderEdit();
      }
    });
    $('addPlayer').addEventListener('click', () => {
      if (P().length >= 12) return;
      P().push({ name: `เพื่อน ${P().length + 1}`, sips: 0, items: [] }); save(); renderEdit();
      const inp = $(`pn${P().length - 1}`); if (inp) { inp.focus(); inp.select(); }
    });
    $('resetSips').addEventListener('click', () => { P().forEach((p) => { p.sips = 0; }); save(); renderEdit(); toast('ล้างแต้มจิบแล้ว'); });
    $('files').addEventListener('change', (e) => { addFiles(e.target.files); try { e.target.value = ''; } catch (er) { /* ignore */ } });
    $('clearImgs').addEventListener('click', clearImgs);
    $('useImgs').addEventListener('change', (e) => { S.useImgs = e.target.checked; save(); });
    $('newGame').addEventListener('click', () => {
      const b = $('newGame');
      if (b.dataset.sure !== '1') { b.dataset.sure = '1'; b.textContent = 'แตะอีกครั้งเพื่อยืนยัน'; setTimeout(() => { b.dataset.sure = ''; b.textContent = 'เริ่มเกมใหม่ทั้งหมด'; }, 3000); return; }
      b.dataset.sure = ''; b.textContent = 'เริ่มเกมใหม่ทั้งหมด';
      S = fresh(); save(); renderEdit(); render(true); toast('เริ่มเกมใหม่แล้ว');
    });
    let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(decorate, 120); });
  }

  // ---------- start ----------
  function start(hotData) {
    S = valid(hotData && hotData.S) ? hotData.S : (load() || fresh());
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ S }));
    decorate(); bind(); render(false);
    openDB((d) => {
      db = d; if (!d) return;
      try {
        const q = d.transaction('memes').objectStore('memes').getAll();
        q.onsuccess = () => { if (q.result && q.result.length) { imgs = q.result; if (!$('settings').hidden) renderEdit(); } };
      } catch (e) { /* ignore */ }
    });
    // optional: images listed in images/list.json, for anyone who hosts the game with their own pictures
    try {
      fetch('images/list.json').then((r) => (r.ok ? r.json() : [])).then((list) => {
        if (Array.isArray(list)) folderImgs = list.filter((x) => typeof x === 'string' && /\.(jpe?g|png|gif|webp)$/i.test(x) && !/[:\\]|\.\./.test(x)).map((x) => 'images/' + x.replace(/^\/+/, ''));
      }).catch(() => {});
    } catch (e) { /* ignore */ }
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
}
