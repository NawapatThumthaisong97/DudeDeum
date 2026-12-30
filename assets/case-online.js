/* แฟ้มคดี online: one room, every friend on their own phone.
   The host's phone runs the rules (case-core.js) and sends each phone only what
   that player may know. This file draws the screens for both host and players. */
{
  const C = window.CASE, Core = window.CaseCore, Net = window.CaseNet;
  const { art, av, bullet } = window.CaseArt;
  const core = Core.make(C);
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const app = $('app');
  // ?debug=1 shows the connection log at the bottom of the page
  if (/[?&]debug=1/.test(location.search)) { const pre = document.createElement('pre'); pre.className = 'netlog'; document.body.appendChild(pre); window.CaseNetLog = (l) => { pre.textContent = l.join('\n'); }; }
  const LS = { cid: 'dudedeum.online.cid', name: 'dudedeum.online.name', host: 'dudedeum.online.host' };
  const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  const params = new URLSearchParams(location.search);
  let cid = store.get(LS.cid);
  if (!cid) { cid = 'c' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); store.set(LS.cid, cid); }

  // ---------- connection state ----------
  const M = { mode: null, code: null, v: null, status: 'idle', seat: null, started: null, waitingClaim: false, ui: {}, seenLog: 0, roleSeen: null, deadline: null };
  let host = null, link = null, net = null;
  function toast(msg) { const t = $('toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 3200); }
  function send(a) {
    if (M.mode === 'host') { const r = host.local(a); if (!r.ok) toast(r.err); return; }
    if (!link || !link.send({ t: 'act', a })) toast('ยังต่อเครื่องเจ้าของห้องไม่ได้ ลองอีกที');
    M.sentRev = M.v ? M.v.rev : null;  // fix: see the 'err' handler
  }
  function gotView(v) {
    if (M.v && v.rev < M.v.rev) return;
    const prev = M.v;
    M.v = v;
    if (v.talk && v.talk.remain != null) M.deadline = performance.now() + v.talk.remain; else M.deadline = null;
    // fix: the first view (a join, a claimed seat, a host reload) holds old log lines; they are
    // history, not news, so only lines that arrive after it become toasts
    const quiet = !M.logReady; M.logReady = true;
    for (const e of v.log || []) if (e.id > M.seenLog) { if (!quiet) toast(e.text); M.seenLog = e.id; }
    // fix: a new case starts with no sheet open (the last case's role sheet would pop up with the
    // new role on a phone left on the table), the role hint again, and the answer hidden
    if (prev && prev.phase !== 'night' && v.phase === 'night') { M.ui = {}; M.roleSeen = null; }
    if (prev && prev.phase !== v.phase) M.ui.peek = false;
    // fix: the hint used to be toasted on tap and was replaced at once by the log line of the same ask
    if (M.labHint && v.labUsed) { M.labHint = false; toast('ถามแล้ว ดูคำตอบในบทของฉัน'); }
    // a sheet closes when the game moves on underneath it
    if (M.ui.sheet && !sheetOk[M.ui.sheet]()) M.ui.sheet = null;
    // fix: render every view, also with a sheet open (render keeps the sheet's scroll and focus),
    // so seats going offline or a claim show up without closing the sheet first
    render();
  }
  const sheetOk = { role: () => true, accuse: () => V().phase === 'talk' && V().badges[me()], lab: () => V().phase === 'talk' && !V().labUsed };

  // ---------- host ----------
  function startHost(name) {
    let saved = null;
    try { saved = JSON.parse(store.get(LS.host) || 'null'); } catch (e) { saved = null; }
    const want = (params.get('host') || '').toUpperCase();
    let code = Net.okCode(want) ? want : null;
    let state = null;
    if (saved && saved.code && (!code || saved.code === code) && saved.S && saved.S.v === 1 && saved.cid === cid) { code = saved.code; state = saved.S; }
    if (!code) code = Net.newCode();
    M.mode = 'host'; M.code = code; M.seat = 0;
    history.replaceState(null, '', `?host=${code}`);
    const transport = { send: (c, m) => net.send(c, m), close: (c) => net.close(c) };
    host = Core.makeHost(core, { cid, name, state, transport,
      onChange: (S) => { store.set(LS.host, JSON.stringify({ code, cid, S })); gotView(host.localView()); } });
    if (!state) store.set(LS.host, JSON.stringify({ code, cid, S: host.S }));
    else if (name && host.S.seats[0]) host.S.seats[0].name = core.clean(name) || host.S.seats[0].name;
    net = Net.host(code, { open: (c) => host.open(c), message: (c, m) => host.message(c, m), close: (c) => host.close(c),
      status: (s) => { M.status = s; paintStatus(); } });
    setInterval(() => host.sweep(15000), 5000);
    gotView(host.localView());
  }

  // ---------- player ----------
  function startJoin(code, name) {
    M.mode = 'join'; M.code = code; M.status = 'connecting';
    history.replaceState(null, '', `?room=${code}`);
    link = Net.join(code, {
      status: (s) => { M.status = s; paintStatus(); if (s === 'nohost' && !M.v) render(); },
      opened: () => link.send({ t: 'hello', cid, name: store.get(LS.name) || name }),
      message: (m) => {
        if (!m || typeof m !== 'object') return;
        if (m.t === 'welcome') { M.seat = m.seat; M.started = null; M.waitingClaim = false; render(); }
        else if (m.t === 'view') { if (m.v.me === M.seat || M.seat == null) gotView(m.v); }
        // fix: a tap that raced another phone (speaker and forensic both end a turn) is refused
        // after the screen already moved on; its error ("not your turn") would only confuse
        else if (m.t === 'err') { if (!(M.v && M.sentRev != null && M.v.rev > M.sentRev)) toast(m.m); }
        else if (m.t === 'started') { M.started = m.free || []; M.waitingClaim = false; M.v = null; render(); }
        else if (m.t === 'denied') { M.waitingClaim = false; toast(m.why === 'host' ? 'เครื่องนี้เป็นเจ้าของห้องอยู่แล้ว' : 'เจ้าของห้องไม่อนุมัติ'); render(); }
        else if (m.t === 'full') { M.full = true; render(); }
        else if (m.t === 'kicked') { M.kicked = true; link.stop(); render(); }
        else if (m.t === 'replaced') { M.replaced = true; link.stop(); render(); }
      },
    });
    // fix: a phone that found the case started got no more news: it stayed on that screen after the
    // host went back to the lobby, and its list of free seats never refreshed. Ask again now and then.
    setInterval(() => { if (M.started && !M.waitingClaim && link) link.send({ t: 'hello', cid, name: store.get(LS.name) || name }); }, 5000);
    render();
  }

  // ---------- helpers ----------
  const V = () => M.v;
  const me = () => (V() ? V().me : M.seat);
  const nameOf = (i) => (V() && V().seats[i] ? V().seats[i].name : '?');
  const R = (id) => C.roles[id];
  const isF = () => V() && V().forensic === me();
  const canRun = () => isF() || me() === 0;
  const btns = (inner) => `<div class="btns sticky">${inner}</div>`;
  const link$ = () => `${location.origin}${location.pathname}?room=${M.code}`;
  function paintStatus() {
    const el = $('netTag'); if (!el) return;
    if (!M.mode) { el.textContent = ''; return; }
    const v = V();
    const txt = M.mode === 'host'
      ? ({ open: 'ห้องเปิดแล้ว', 'waiting-id': 'กำลังเปิดห้องเดิม', reconnecting: 'กำลังต่อเน็ตใหม่', failed: 'เปิดห้องไม่ได้', unsupported: 'เบราว์เซอร์นี้ไม่รองรับ' }[M.status] || 'กำลังเปิดห้อง')
      : ({ online: 'ต่อแล้ว', connecting: 'กำลังต่อ', lost: 'หลุด กำลังต่อใหม่', nohost: 'ยังไม่เจอห้อง', unsupported: 'เบราว์เซอร์นี้ไม่รองรับ' }[M.status] || 'กำลังต่อ');
    const on = v ? v.seats.filter((s) => s.on).length : 0;
    el.textContent = v && M.mode === 'host' ? `${txt} · ออนไลน์ ${on}/${v.seats.length}` : txt;
    el.dataset.ok = (M.mode === 'host' ? M.status === 'open' : M.status === 'online') ? '1' : '0';
  }

  // ---------- cards and tiles ----------
  function card(kind, k, o = {}) {
    const label = kind === 'ev' ? C.evidence[k] : C.weapons[k];
    const cls = `card ${kind}${o.on ? ' on' : ''}${o.sol ? ' sol' : ''}`;
    const inner = `<i>${kind === 'ev' ? 'หลักฐาน' : 'อาวุธ'}</i><b>${esc(label)}</b>`;
    return o.act ? `<button class="${cls}" data-${o.act}="${kind}:${k}" aria-pressed="${!!o.on}">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
  }
  function spread(i, o = {}) {
    const h = V().hands[i]; if (!h) return '';
    const one = (kind, k) => card(kind, k, { act: o.act, on: o.sel && o.sel(kind, k), sol: o.sol && o.sol.who === i && o.sol[kind] === k });
    return `<div class="spread"><div class="row">${h.ev.map((k) => one('ev', k)).join('')}</div><div class="row">${h.wp.map((k) => one('wp', k)).join('')}</div></div>`;
  }
  function seat(i, extra, o) {
    const v = V();
    return `<div class="seat${i === me() ? ' mine' : ''}${v.seats[i].on ? '' : ' off'}"><div class="seat-head">${av(i)}<b>${esc(nameOf(i))}${i === me() ? ' <small>ของฉัน</small>' : ''}</b>${v.seats[i].on ? '' : '<span class="badge used">หลุด</span>'}${extra || ''}</div>${spread(i, o)}</div>`;
  }
  const players = () => V().seats.map((_, i) => i).filter((i) => i !== V().forensic);
  function tileDef(t) { return t.kind === 'cause' ? C.cause : t.kind === 'place' ? C.places[t.id] : C.clues[t.id]; }
  function tileHTML(t, ti, o = {}) {
    const [title, list] = tileDef(t);
    const swap = o.swap && t.kind === 'clue';
    return `<div class="tl ${t.kind}${o.need && t.pick == null ? ' need' : ''}${o.target === ti ? ' target' : ''}">
      <h3><span>${esc(title)}</span>${swap ? `<button class="mini" data-swap="${ti}">${o.target === ti ? 'จะแทนแผ่นนี้' : 'แทนแผ่นนี้'}</button>` : ''}</h3>
      <div class="opts">${list.map((x, oi) => (o.mark
        ? `<button class="op${t.pick === oi ? ' on' : ''}" data-mark="${ti}:${oi}" aria-pressed="${t.pick === oi}">${t.pick === oi ? bullet : '<span class="slot"></span>'}${esc(x)}</button>`
        : `<span class="op${t.pick === oi ? ' on' : ''}">${t.pick === oi ? bullet : '<span class="slot"></span>'}${esc(x)}</span>`)).join('')}</div></div>`;
  }
  const solText = (s) => `${C.evidence[s.ev]} + ${C.weapons[s.wp]}`;

  // what this phone secretly knows, shown in the role sheet
  function secretLines() {
    const v = V(), s = v.secret || {}, out = [];
    if (s.sol) out.push(`คำตอบ: ฆาตกร ${esc(nameOf(s.sol.who))} · ${esc(solText(s.sol))}`);
    if (v.role === 'forensic' && s.bad) out.push(`ฝ่ายร้าย: ${s.bad.map((i) => esc(nameOf(i))).join(' และ ')}`);
    if (s.partner != null && s.partner >= 0) out.push(v.role === 'murderer' ? `ผู้สมรู้ร่วมคิดของคุณคือ ${esc(nameOf(s.partner))}` : `ฆาตกรคือ ${esc(nameOf(s.partner))}`);
    if (v.role === 'witness' && s.bad) out.push(`คุณเห็นฝ่ายร้าย: ${s.bad.map((i) => esc(nameOf(i))).join(' และ ')}${s.bad.length > 1 ? ' แต่ไม่รู้ว่าใครเป็นฆาตกร' : ''}`);
    if (s.lab) out.push(`ช่างแล็บถาม ${esc(nameOf(s.lab.who))} · ${esc(s.lab.kind === 'ev' ? C.evidence[s.lab.k] : C.weapons[s.lab.k])} · ${s.lab.yes ? 'เกี่ยวกับคดี' : 'ไม่เกี่ยว'}`);
    return out;
  }
  function roleSheet() {
    const v = V(), r = R(v.role);
    const lines = secretLines();
    return `<div class="sheet" id="roleSheet"><div class="sheet-box role-box ${r.team}">${art(v.role)}
      <p class="kicker">${esc(nameOf(me()))} คุณคือ</p><h2 class="big">${r.name}</h2><span class="team">${r.team === 'bad' ? 'ฝ่ายร้าย' : 'ฝ่ายดี'}</span>
      <p class="txt">${esc(r.goal)}</p>${lines.map((l) => `<p class="secret">${l}</p>`).join('')}
      <div class="row-btns end"><span class="note">ปิดก่อนวางมือถือ</span><button class="draw small" data-ui="closeRole">ซ่อนบท</button></div></div></div>`;
  }

  // ---------- screens ----------
  function render() {
    const v = V();
    let html;
    if (M.kicked) html = msgScreen('เจ้าของห้องเอาคุณออกจากห้องแล้ว', 'ถ้าจะกลับเข้า ให้ขอลิงก์ใหม่จากเจ้าของห้อง');
    else if (M.replaced) html = msgScreen('ที่นั่งนี้เปิดจากอีกเครื่องแล้ว', 'เล่นต่อในเครื่องที่เปิดล่าสุดได้เลย');
    else if (M.full) html = msgScreen('ห้องเต็มแล้ว', `ห้องหนึ่งเล่นได้ ${core.MAX} คน`);
    else if (!M.mode) html = renderEntry();
    else if (M.mode === 'join' && M.started) html = renderClaim();
    else if (!v) html = renderWaitHost();
    else {
      $('phaseTag').textContent = v.phase === 'lobby' ? `ห้อง ${M.code}` : v.phase === 'end' ? 'ปิดคดี' : `รอบ ${v.round} จาก ${core.ROUNDS}`;
      html = ({ lobby: renderLobby, night: renderNight, clues: renderClues, talk: renderTalk, hunt: renderHunt, end: renderEnd }[v.phase])();
      if (v.phase !== 'lobby') {
        html = `<div class="mybar"><button class="ghost" data-ui="role">บทของฉัน</button>${M.mode === 'host' && v.phase !== 'end' ? '<button class="ghost" data-ui="abort">ยกเลิกคดี</button>' : ''}</div>` + html;
      }
      if (M.mode === 'host' && host.pending.size) html = claimsHTML() + html;
      if (M.ui.sheet === 'role' && v.role) html += roleSheet();
      if (M.ui.sheet === 'accuse') html += accuseSheet();
      if (M.ui.sheet === 'lab') html += labSheet();
    }
    const key = `${M.mode}:${v ? v.phase : '-'}:${v && v.phase === 'night' ? v.stepN : ''}:${v ? v.round : ''}`;
    // fix: views arrive while someone scrolls a long sheet (12 players) or has a button focused;
    // redrawing used to throw the sheet back to the top and drop the focus
    const box0 = app.querySelector('.sheet .sheet-box'), sheet0 = box0 && box0.parentNode.id, top0 = box0 ? box0.scrollTop : 0;
    const fk = focusKey(document.activeElement);
    app.innerHTML = html;
    const box1 = app.querySelector('.sheet .sheet-box');
    if (box1 && box1.parentNode.id === sheet0) box1.scrollTop = top0;
    if (fk) { const f = app.querySelector(fk); if (f) f.focus({ preventScroll: true }); }
    if (key !== render.key) { render.key = key; window.scrollTo(0, 0); }
    paintStatus(); tick();
  }
  // a selector for a focused control in #app, from its data-* attributes (or id)
  function focusKey(el) {
    if (!el || el === document.body || !app.contains(el)) return null;
    if (el.id) return `#${el.id}`;
    const at = [...el.attributes].filter((a) => a.name.startsWith('data-')).map((a) => `[${a.name}="${a.value.replace(/["\\]/g, '\\$&')}"]`).join('');
    return at ? `${el.tagName.toLowerCase()}${at}` : null;
  }
  function msgScreen(t, sub) { return `<section class="cz pass"><h2 class="big">${esc(t)}</h2><p class="note">${esc(sub)}</p><a class="draw link-btn" href="case-online.html">กลับหน้าห้อง</a></section>`; }

  function renderEntry() {
    const room = (params.get('room') || '').toUpperCase();
    const name = store.get(LS.name) || '';
    return `<section class="cz hero">${art('cover')}<div class="cz-body"><p class="kicker">เล่นแยกมือถือ</p><h2 class="big">${room ? `เข้าห้อง ${esc(room)}` : 'ห้องคดีออนไลน์'}</h2>
        <p class="txt">ทุกคนเปิดเว็บนี้ในมือถือตัวเอง บทลับขึ้นแค่ในเครื่องของคนนั้น เครื่องเจ้าของห้องเป็นคนคุมเกม อยู่ Wi-Fi เดียวกันจะต่อติดง่ายสุด</p></div></section>
      <section class="cz pad">
        <label class="field"><span>ชื่อของคุณ</span><input id="nm" maxlength="16" value="${esc(name)}" placeholder="เช่น แบม" autocomplete="off"></label>
        ${room ? '' : '<label class="field"><span>รหัสห้อง (ถ้าจะเข้าห้องเพื่อน)</span><input id="rc" maxlength="5" placeholder="เช่น K7Q2M" autocomplete="off" autocapitalize="characters"></label>'}
      </section>
      ${btns(room ? '<button class="draw" data-ui="join">เข้าห้อง</button>' : '<button class="shuffle" data-ui="join">เข้าห้องเพื่อน</button><button class="draw" data-ui="create">สร้างห้อง</button>')}`;
  }
  function renderWaitHost() {
    const sub = M.status === 'nohost' ? 'ยังไม่เจอห้องนี้ เจ้าของห้องต้องเปิดหน้าห้องค้างไว้ ผมจะลองต่อให้เรื่อยๆ' : M.status === 'unsupported' ? 'เบราว์เซอร์นี้ต่อตรงไม่ได้ ลอง Chrome หรือ Safari รุ่นใหม่' : 'กำลังต่อกับเครื่องเจ้าของห้อง';
    return `<section class="cz pass"><p class="kicker">ห้อง ${esc(M.code)}</p><h2 class="big">รอสักครู่</h2><p class="note">${sub}</p></section>`;
  }
  function renderClaim() {
    const free = M.started;
    if (M.waitingClaim) return `<section class="cz pass"><h2 class="big">รอเจ้าของห้องอนุมัติ</h2><p class="note">บอกเจ้าของห้องให้กดอนุมัติในเครื่องเขา</p></section>`;
    return `<section class="cz pad"><p class="kicker">ห้อง ${esc(M.code)}</p><h2>คดีเริ่มไปแล้ว</h2>
      <p class="note">${free.length ? 'ถ้าคุณหลุดมาจากเครื่องอื่น เลือกชื่อเดิมของคุณ แล้วเจ้าของห้องจะกดอนุมัติให้' : 'ตอนนี้ไม่มีที่นั่งว่าง รอคดีหน้าได้เลย'}</p>
      <div class="pick-row">${free.map((f) => `<button class="who" data-claim="${f.seat}">${av(f.seat)}${esc(f.name)}</button>`).join('')}</div></section>`;
  }
  function claimsHTML() {
    const v = V();
    return [...host.pending.entries()].map(([id, p]) => `<section class="cz pad claim"><p><b>${esc(p.name || 'มีคน')}</b> ขอเข้าที่นั่งของ <b>${esc(v.seats[p.seat] ? v.seats[p.seat].name : '?')}</b></p>
      <div class="row-btns"><button class="ghost" data-deny="${esc(id)}">ไม่ให้</button><button class="draw small" data-approve="${esc(id)}">อนุมัติ</button></div></section>`).join('');
  }

  function renderLobby() {
    const v = V(), n = v.seats.length, mine = M.mode === 'host';
    const rows = v.seats.map((s, i) => `<div class="lob">${av(i)}<b>${esc(s.name)}${i === 0 ? ' <small>เจ้าของห้อง</small>' : ''}${i === me() ? ' <small>ฉัน</small>' : ''}</b>
      <span class="dot${s.on ? ' on' : ''}" aria-label="${s.on ? 'ออนไลน์' : 'หลุด'}"></span>${mine && i > 0 ? `<button class="step" data-kick="${i}" aria-label="เอา ${esc(s.name)} ออก">×</button>` : ''}</div>`).join('');
    const share = `<section class="cz pad share"><p class="kicker">ให้เพื่อนสแกนหรือเปิดลิงก์</p><div class="share-row"><div class="qr" id="qr"></div>
        <div class="share-txt"><p class="room-code">${esc(M.code)}</p><p class="note">รหัสห้อง</p><button class="ghost" data-ui="share">ส่งลิงก์</button></div></div></section>`;
    const opts = mine ? `<section class="cz pad"><h2>ตั้งค่าคดี</h2>
        <label class="switch"><input type="checkbox" data-opt="hostForensic"${v.opt.hostForensic ? ' checked' : ''}><span>ให้เจ้าของห้องเป็นนักนิติ<small>แนะนำ เพราะเครื่องเจ้าของห้องถือข้อมูลทั้งเกมอยู่แล้ว</small></span></label>
        <label class="switch"><input type="checkbox" data-opt="labtech"${v.opt.labtech ? ' checked' : ''}${n < 5 ? ' disabled' : ''}><span>ช่างเทคนิคแล็บ<small>ถามนักนิติได้ 1 ครั้ง · 5 คนขึ้นไป</small></span></label>
        <div class="talk-opt"><span>เวลาพูดคนละ</span>${[30, 45, 60].map((s) => `<button class="seg${v.opt.talk === s ? ' on' : ''}" data-talk="${s}">${s} วิ</button>`).join('')}</div></section>` : '';
    return (mine ? share : '') + `<section class="cz pad"><div class="panel-head"><h2>ในห้อง</h2><span>${n} คน · ${core.MIN} ถึง ${core.MAX} คน</span></div>
        <div class="lobby-list">${rows}</div><div class="row-btns"><button class="ghost" data-ui="rename">เปลี่ยนชื่อฉัน</button></div>
        ${mine ? '' : `<p class="note">รอ ${esc(nameOf(0))} กดเริ่มคดี</p>`}</section>${opts}
      ${v.wins.good || v.wins.bad ? `<p class="score">ฝ่ายดีชนะ ${v.wins.good} คดี · ฝ่ายร้ายชนะ ${v.wins.bad} คดี</p>` : ''}
      ${mine ? btns(`<button class="draw" data-act="start"${n < core.MIN ? ' disabled' : ''}>${n < core.MIN ? `รออีก ${core.MIN - n} คน` : 'เริ่มคดี แจกบทลับ'}</button>`) : ''}`;
  }

  const SAY = { close: 'ทุกคนหลับตา ก้มหน้าลง', 'bad-open': 'ฆาตกร{acc} ลืมตา', 'bad-close': 'ฆาตกร{acc} หลับตา', 'wit-open': 'พยาน ลืมตา', 'wit-close': 'พยาน หลับตา', open: 'ทุกคนลืมตาได้' };
  function renderNight() {
    const v = V(), s = v.secret || {};
    const line = SAY[v.step].replace('{acc}', v.hasAcc ? 'และผู้สมรู้ร่วมคิด' : '');
    let body = '';
    if (v.step === 'close' && M.roleSeen !== 'shown') body = '<p class="note">กดปุ่ม บทของฉัน ด้านบนเพื่อดูบทลับ แล้วหลับตารอฟังนักนิติ</p>';
    if (v.role === 'murderer' && v.step === 'bad-open') {
      body = `<div class="secret-box"><p class="kicker">คุณคือฆาตกร แตะการ์ดแดง 1 ใบกับฟ้า 1 ใบของคุณ</p>${spread(me(), { act: 'pick', sel: (kind, k) => s.pick && s.pick[kind] === k })}
        <p class="note">${s.pick && s.pick.ev != null && s.pick.wp != null ? 'เลือกครบแล้ว หลับตารอได้เลย เปลี่ยนใจแตะใหม่ได้จนนักนิติกดถัดไป' : 'ยังเลือกไม่ครบ'}</p></div>`;
    }
    if (v.role === 'accomplice' && v.step === 'bad-open') body = `<div class="secret-box"><p class="kicker">ฆาตกรคือ</p><p class="names">${esc(nameOf(s.partner))}</p><p class="note">คำตอบจะขึ้นในบทของฉันหลังฆาตกรเลือก</p></div>`;
    if (v.role === 'murderer' && v.step === 'bad-open' && s.partner >= 0) body += `<p class="note">ผู้สมรู้ร่วมคิดของคุณคือ ${esc(nameOf(s.partner))}</p>`;
    if (v.role === 'witness' && v.step === 'wit-open' && s.bad) body = `<div class="secret-box"><p class="kicker">คุณเห็นฝ่ายร้าย</p><p class="names">${s.bad.map((i) => esc(nameOf(i))).join(' และ ')}</p><p class="note">จำไว้ แต่อย่าให้ฝ่ายร้ายรู้ว่าคุณคือพยาน</p></div>`;
    if (v.role === 'forensic') {
      if (v.step === 'bad-open') body = `<div class="secret-box"><p class="kicker">ฆาตกร ${esc(nameOf(s.murderer))} กำลังเลือก</p>${spread(s.murderer, { sel: (kind, k) => s.pick && s.pick[kind] === k })}</div>`;
      if (v.step === 'wit-open') body = `<p class="note">พยานเห็นชื่อฝ่ายร้ายในมือถือตัวเองแล้ว ไม่ต้องชี้</p>`;
    }
    const ready = v.step !== 'bad-open' || v.picked;
    const run = canRun();
    const last = v.stepN === v.steps - 1;
    return `<section class="cz night">${v.step === 'close' || v.step === 'open' ? art('night') : ''}
        <p class="kicker">คืนเกิดเหตุ · ขั้น ${v.stepN + 1} จาก ${v.steps} · นักนิติ ${esc(nameOf(v.forensic))} อ่านออกเสียง</p>
        <h2 class="say">“${line}”</h2>${body}</section>
      ${run ? btns(`<button class="draw" data-night="${v.stepN}"${ready ? '' : ' disabled'}>${!ready ? 'รอฆาตกรเลือกให้ครบ' : last ? 'ไปวางกระสุน' : 'ถัดไป'}</button>`) : ''}`;
  }

  function renderClues() {
    const v = V(), s = v.secret || {};
    if (!isF()) {
      return `<section class="cz pad"><p class="kicker">รอบ ${v.round}</p><h2>${esc(nameOf(v.forensic))} กำลังวางกระสุน</h2><p class="note">ดูกระสุนที่ขึ้นบนแผ่นไปพร้อมกันได้เลย นักนิติห้ามพูดใบ้</p></section>
        ${v.round > 1 && v.fresh != null ? `<p class="sec">แผ่นที่เปิดใหม่</p><div class="tiles one">${tileHTML({ kind: 'clue', id: v.fresh, pick: v.freshPick }, 'fresh')}</div>` : ''}
        <div class="tiles">${v.tiles.map((t, ti) => tileHTML(t, ti, { target: v.replaceAt })).join('')}</div>`;
    }
    const peek = `<button class="peek" data-ui="peek" aria-pressed="${!!M.ui.peek}"><span class="peek-off">แตะเพื่อดูคำตอบ</span><span class="peek-on">ฆาตกร ${esc(nameOf(s.sol.who))} · ${esc(solText(s.sol))}</span></button>`;
    if (v.round === 1) {
      const all = v.tiles.every((t) => t.pick != null);
      return `<section class="cz pad"><p class="kicker">คุณคือนักนิติ</p><h2>แผ่นละ 1 นัด บนคำที่ใกล้คำตอบที่สุด</h2><p class="note">ทุกคนเห็นกระสุนขึ้นในเครื่องตัวเองทันที ห้ามพูดหรือทำท่าใบ้</p>${peek}</section>
        <div class="tiles">${v.tiles.map((t, ti) => tileHTML(t, ti, { mark: true, need: true })).join('')}</div>
        ${btns(`<button class="draw" data-act="clues"${all ? '' : ' disabled'}>${all ? 'วางครบ เริ่มรอบที่ 1' : 'วางให้ครบทั้ง 6 แผ่น'}</button>`)}`;
    }
    const nt = v.fresh == null ? null : { kind: 'clue', id: v.fresh, pick: v.freshPick };
    const ready = !nt || (v.replaceAt != null && v.freshPick != null);
    return `<section class="cz pad"><p class="kicker">ก่อนรอบที่ ${v.round}</p><h2>เลือกแผ่นส้มที่จะเอาออก แล้ววางกระสุนบนแผ่นใหม่</h2>${peek}</section>
      ${nt ? `<p class="sec">แผ่นที่เปิดใหม่</p><div class="tiles one">${tileHTML(nt, 'fresh', { mark: true, need: true })}</div>` : '<p class="note light">แผ่นเบาะแสหมดกองแล้ว ข้ามได้เลย</p>'}
      <p class="sec">แผ่นบนโต๊ะ</p><div class="tiles">${v.tiles.map((t, ti) => tileHTML(t, ti, { swap: !!nt, target: v.replaceAt })).join('')}</div>
      ${btns(`<button class="draw" data-act="clues"${ready ? '' : ' disabled'}>${ready ? `เริ่มรอบที่ ${v.round}` : v.replaceAt == null ? 'เลือกแผ่นที่จะแทนก่อน' : 'วางกระสุนบนแผ่นใหม่'}</button>`)}`;
  }

  function renderTalk() {
    const v = V();
    const done = v.talk.i >= v.order.length, cur = done ? null : v.order[v.talk.i];
    const mineTurn = cur === me(), run = canRun();
    const timing = v.talk.remain != null;
    let talk;
    if (done) talk = '<div class="talk done"><p><b>ทุกคนพูดครบรอบแล้ว</b> ใครมั่นใจกดไขคดีได้ หรือให้นักนิติไปรอบต่อไป</p></div>';
    else {
      const b = mineTurn || run
        ? `<div class="row-btns">${timing ? `<button class="ghost grow" data-talkend="${v.talk.i}">${mineTurn ? 'พูดจบแล้ว' : 'ข้ามไปคนต่อไป'}</button>` : `<button class="ghost grow" data-act="talkStart">${mineTurn ? 'เริ่มพูด จับเวลา' : 'เริ่มจับเวลาให้'}</button><button class="ghost" data-talkend="${v.talk.i}">ข้าม</button>`}</div>` : '';
      talk = `<div class="talk${mineTurn ? ' me' : ''}">${av(cur)}<div class="talk-mid"><p class="kicker">${mineTurn ? 'ตาคุณพูด' : `ตาพูด ${v.talk.i + 1} จาก ${v.order.length}`}</p><b>${esc(nameOf(cur))}</b><div class="bar"><span id="clockBar"></span></div></div><span class="clock" id="clock">${mmss(v.opt.talk)}</span></div>${b}`;
    }
    const seats = players().map((i) => seat(i, `<span class="badge${v.badges[i] ? '' : ' used'}">${v.badges[i] ? 'มีตรา' : 'ใช้ตราแล้ว'}</span>`)).join('');
    const tries = v.tries.length ? `<div class="tries">${v.tries.map((t) => `<p>${esc(nameOf(t.by))} ไข ${esc(nameOf(t.who))} · ${esc(C.evidence[t.ev])} + ${esc(C.weapons[t.wp])} <b>ไม่ใช่</b></p>`).join('')}</div>` : '';
    const lab = v.role === 'labtech' && !v.labUsed ? '<button class="ghost" data-ui="lab">ถามแล็บ</button>' : '';
    const nextR = run ? `<button class="shuffle" data-act="round">${v.round < core.ROUNDS ? 'รอบต่อไป' : 'ปิดคดี'}</button>` : '';
    const acc = v.badges[me()] ? '<button class="draw" data-ui="accuse">ไขคดี</button>' : '';
    return `<section class="round-bar"><b>รอบ ${v.round} จาก ${core.ROUNDS}</b><span>นักนิติ ${esc(nameOf(v.forensic))} · ตราตำรวจเหลือ ${v.badges.filter(Boolean).length}</span></section>
      <section class="cz pad">${talk}</section>
      <div class="tiles">${v.tiles.map((t, ti) => tileHTML(t, ti)).join('')}</div>
      ${tries}<p class="sec">การ์ดหน้าแต่ละคน</p><div class="seats">${seats}</div>
      ${lab || nextR || acc ? btns(lab + nextR + acc) : ''}`;
  }
  function accuseSheet() {
    const v = V(), a = M.ui.acc || {};
    let h = `<h3>คิดว่าใครคือฆาตกร</h3><div class="pick-row">${players().filter((i) => i !== me()).map((i) => `<button class="who${a.who === i ? ' on' : ''}" data-awho="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>`;
    if (a.who != null) h += `<h3>แดง 1 ใบ ฟ้า 1 ใบของ ${esc(nameOf(a.who))}</h3>${spread(a.who, { act: 'acard', sel: (kind, k) => a[kind] === k })}`;
    const ok = a.who != null && a.ev != null && a.wp != null;
    return `<div class="sheet" id="acc"><div class="sheet-box"><div class="sheet-head"><h2>ไขคดี</h2><button class="icon-btn" data-ui="closeSheet" aria-label="ปิด"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p class="note">คุณมีตราตำรวจใบเดียว ต้องถูกทั้งคน หลักฐาน และอาวุธ ทุกคนจะเห็นว่าคุณไขใคร</p>${h}
      <div class="row-btns end"><span></span><button class="draw small" data-ui="sendAccuse"${ok ? '' : ' disabled'}>ยื่นตรา</button></div></div></div>`;
  }
  function labSheet() {
    const L = M.ui.labPick;
    return `<div class="sheet" id="labS"><div class="sheet-box"><div class="sheet-head"><h2>ถามแล็บ 1 ครั้ง</h2><button class="icon-btn" data-ui="closeSheet" aria-label="ปิด"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p class="note">เลือกการ์ด 1 ใบบนโต๊ะ คำตอบจะขึ้นในเครื่องคุณคนเดียว และนักนิติเห็นด้วย</p>
      <div class="seats compact">${players().map((i) => seat(i, '', { act: 'lcard', sel: (kind, k) => L && L.who === i && L.kind === kind && L.k === k })).join('')}</div>
      <div class="row-btns end"><span></span><button class="draw small" data-ui="sendLab"${L ? '' : ' disabled'}>ถามเลย</button></div></div></div>`;
  }

  function renderHunt() {
    const v = V();
    const pick = v.role === 'murderer';
    const opts = players().filter((i) => !v.badTeam.includes(i));
    return `<section class="cz role bad">${art('caught')}<div class="cz-body"><p class="kicker">${esc(nameOf(v.catcher))} ไขคดีถูก</p><h2 class="big">${esc(nameOf(v.caught))} คือฆาตกร</h2>
      <p class="txt">ยังไม่จบ ฆาตกรเลือกปิดปากได้ 1 คน ถ้าคนนั้นคือพยาน ฝ่ายร้ายพลิกชนะ${v.badTeam.length > 1 ? ` ผู้สมรู้ร่วมคิดคือ ${esc(nameOf(v.badTeam.find((i) => i !== v.caught)))} ช่วยกันคิดได้` : ''}</p>
      ${pick ? `<p class="ask">คุณคิดว่าใครคือพยาน</p><div class="pick-row">${opts.map((i) => `<button class="who" data-silence="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>` : `<p class="ask">รอ ${esc(nameOf(v.caught))} เลือกในมือถือ</p>`}</div></section>`;
  }

  function renderEnd() {
    const v = V(), r = v.result, good = r.team === 'good';
    const reveal = v.seats.map((s, i) => `<div class="rv ${R(v.roles[i]).team}">${av(i)}<b>${esc(s.name)}</b><span>${R(v.roles[i]).name}</span></div>`).join('');
    return `<section class="cz role ${good ? 'good' : 'bad'}">${art(good ? 'good' : 'bad')}<div class="cz-body"><span class="team">ปิดคดี</span><h2 class="big">${good ? 'ฝ่ายดีชนะ' : 'ฝ่ายร้ายชนะ'}</h2>
      <p class="txt">${esc(r.why)}</p>${v.sol ? `<p class="secret">ฆาตกร ${esc(nameOf(v.sol.who))} · ${esc(solText(v.sol))}</p>` : ''}</div></section>
      <section class="cz pad"><h2>บทของทุกคน</h2><div class="reveal">${reveal}</div><p class="score">ฝ่ายดีชนะ ${v.wins.good} คดี · ฝ่ายร้ายชนะ ${v.wins.bad} คดี</p></section>
      ${M.mode === 'host' ? btns('<button class="shuffle" data-act="lobby">กลับห้องรอ</button><button class="draw" data-act="start">คดีใหม่ วงเดิม</button>') : `<p class="note light">รอ ${esc(nameOf(0))} เริ่มคดีใหม่</p>`}`;
  }

  // ---------- the talk clock runs on each phone from the time left the host sent ----------
  // fix: minutes and seconds; a 60 s turn used to read 0:60
  const mmss = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  function tick() {
    const el = $('clock'); if (!el || !V() || V().phase !== 'talk') return;
    const full = V().opt.talk;
    const t = M.deadline == null ? full : Math.max(0, Math.ceil((M.deadline - performance.now()) / 1000));
    el.textContent = mmss(t);
    el.classList.toggle('low', M.deadline != null && t <= 5);
    const bar = $('clockBar'); if (bar) bar.style.width = `${(t / full) * 100}%`;
  }
  setInterval(tick, 250);

  // ---------- QR code for the room link ----------
  function drawQR() {
    const el = $('qr'); if (!el || el.dataset.done) return;
    if (typeof window.qrcode !== 'function') { el.innerHTML = '<p class="note">สแกนไม่ได้ ใช้รหัสห้องแทน</p>'; return; }
    const q = window.qrcode(0, 'M'); q.addData(link$()); q.make();
    el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); el.dataset.done = '1';
  }
  new MutationObserver(drawQR).observe(app, { childList: true });

  // ---------- taps ----------
  app.addEventListener('click', (e) => {
    // fix: a tap on the dark backdrop closes a sheet, as it does for the help sheet
    if (e.target.classList.contains('sheet') && M.ui.sheet) { M.ui.sheet = null; render(); return; }
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset, v = V();
    if (d.act) { send({ t: d.act }); return; }
    if (d.night != null) { send({ t: 'night', step: +d.night }); return; }
    if (d.talkend != null) { send({ t: 'talkEnd', i: +d.talkend }); return; }
    if (d.pick) { const [kind, k] = d.pick.split(':'); send({ t: 'pick', kind, k: +k }); return; }
    if (d.mark) { const [ti, oi] = d.mark.split(':'); send({ t: 'mark', ti: ti === 'fresh' ? 'fresh' : +ti, oi: +oi }); return; }
    if (d.swap != null) { send({ t: 'replace', ti: +d.swap }); return; }
    if (d.kick != null) { if (confirm(`เอา ${nameOf(+d.kick)} ออกจากห้อง?`)) send({ t: 'kick', seat: +d.kick }); return; }
    if (d.talk != null) { send({ t: 'opt', talk: +d.talk }); return; }
    if (d.silence != null) { send({ t: 'silence', who: +d.silence }); return; }
    if (d.approve != null) { host.approve(d.approve, true); render(); return; }
    if (d.deny != null) { host.approve(d.deny, false); render(); return; }
    if (d.claim != null) { link.send({ t: 'claim', seat: +d.claim, name: store.get(LS.name) || '' }); M.waitingClaim = true; render(); return; }
    if (d.awho != null) { M.ui.acc = { who: +d.awho, ev: null, wp: null }; render(); return; }
    if (d.acard) { const [kind, k] = d.acard.split(':'); M.ui.acc[kind] = +k; render(); return; }
    if (d.lcard) { const [kind, k] = d.lcard.split(':'); const who = v.hands.findIndex((h) => h && h[kind].includes(+k)); M.ui.labPick = { who, kind, k: +k }; render(); return; }
    switch (d.ui) {
      case 'create': case 'join': {
        const nm = core.clean(($('nm') || {}).value || '');
        if (!nm) { toast('ใส่ชื่อก่อนนะ'); $('nm').focus(); return; }
        store.set(LS.name, nm);
        if (d.ui === 'create') { localStorage.removeItem(LS.host); startHost(nm); return; }
        const code = ((params.get('room') || ($('rc') || {}).value || '') + '').trim().toUpperCase();
        if (!Net.okCode(code)) { toast('รหัสห้องมี 5 ตัว'); return; }
        startJoin(code, nm); return;
      }
      case 'share': {
        const url = link$();
        if (navigator.share) navigator.share({ title: 'แฟ้มคดี', text: `มาเข้าห้องคดี ${M.code}`, url }).catch(() => {});
        else if (navigator.clipboard) navigator.clipboard.writeText(url).then(() => toast('คัดลอกลิงก์แล้ว'), () => toast(url));
        else toast(url);
        return;
      }
      case 'rename': { const nm = core.clean(prompt('ชื่อใหม่', nameOf(me())) || ''); if (nm) { store.set(LS.name, nm); send({ t: 'rename', name: nm }); } return; }
      case 'role': M.ui.sheet = 'role'; M.roleSeen = 'shown'; render(); return;
      case 'closeRole': case 'closeSheet': M.ui.sheet = null; render(); return;
      case 'abort': if (confirm('ยกเลิกคดีนี้แล้วกลับห้องรอ?')) send({ t: 'lobby' }); return;
      case 'peek': M.ui.peek = !M.ui.peek; render(); return;
      case 'accuse': M.ui.acc = { who: null, ev: null, wp: null }; M.ui.sheet = 'accuse'; render(); return;
      case 'sendAccuse': { const a = M.ui.acc; M.ui.sheet = null; send({ t: 'accuse', who: a.who, ev: a.ev, wp: a.wp }); render(); return; }
      case 'lab': M.ui.labPick = null; M.ui.sheet = 'lab'; render(); return;
      case 'sendLab': { const L = M.ui.labPick; M.ui.sheet = null; M.labHint = true; send({ t: 'lab', who: L.who, kind: L.kind, k: L.k }); render(); return; }
      default: break;
    }
  });
  app.addEventListener('change', (e) => { const o = e.target.dataset.opt; if (o) send({ t: 'opt', [o]: e.target.checked }); });
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && (e.target.id === 'nm' || e.target.id === 'rc')) { const b = app.querySelector('[data-ui="join"],[data-ui="create"]'); if (b) b.click(); } });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && M.ui.sheet) { M.ui.sheet = null; render(); } });
  $('openHelp').addEventListener('click', () => { $('help').hidden = false; });
  ['closeHelp', 'doneHelp'].forEach((id) => $(id).addEventListener('click', () => { $('help').hidden = true; }));
  $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').hidden = true; });

  // ---------- start ----------
  if (!Net.hasPeer()) { app.innerHTML = msgScreen('โหลดตัวต่อเน็ตไม่ได้', 'เช็กเน็ตแล้วรีเฟรชหน้านี้อีกครั้ง'); }
  else {
    const hc = (params.get('host') || '').toUpperCase(), name = store.get(LS.name);
    let saved = null; try { saved = JSON.parse(store.get(LS.host) || 'null'); } catch (e) { saved = null; }
    if (Net.okCode(hc) && saved && saved.code === hc && saved.cid === cid) startHost(name || '');
    // fix: a ?host= link opened on another phone (someone copied the host's address bar) showed
    // "create a room", and creating one fought the real host for its id. Treat it as the room link.
    else if (Net.okCode(hc)) { params.delete('host'); params.set('room', hc); history.replaceState(null, '', `?room=${hc}`); if (name) startJoin(hc, name); else render(); }
    else if (Net.okCode((params.get('room') || '').toUpperCase()) && name) startJoin(params.get('room').toUpperCase(), name);
    else render();
  }
}
