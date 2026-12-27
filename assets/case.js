/* แฟ้มคดี: a hidden-role detective party game, pass-and-play on one device.
   Drawings come from assets/data.js, cards and tiles from assets/case-data.js. */
{
  const D = window.DD, C = window.CASE;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffled = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const KEY = 'dudedeum.case.v1';
  const AV_BG = ['#FFD8A8', '#FFC6CA', '#DCCFFF', '#BDEFE4', '#C7DCFF', '#FFD3EC'];
  const ROUNDS = 3, MIN = 4, MAX = 12;
  const app = $('app');

  // ---------- drawing ----------
  function figure(ci, pose) {
    const c = D.chars[ci], P = D.poses[pose];
    const head = c.h1 + D.face + D.ex[P.e].split('§I').join(c.i) + c.h2;
    return P.t.split('§P').join(c.p).split('§S').join(c.s).split('§B').join(c.b).split('§H').join(head);
  }
  let fid = 0;
  function scene(sc, cast, dark, label) {
    const id = 'dk' + (++fid);
    const f = dark ? ` filter="url(#${id})"` : '';
    const figs = sc.s.map((sl, n) => `<g transform="${sl[1]}"${f}>${figure(cast[n % cast.length], sl[0])}</g>`).join('');
    return `<svg class="scene" viewBox="0 -24 300 300" role="img" aria-label="${esc(label)}"><defs><filter id="${id}"><feColorMatrix values="0 0 0 0 .14 0 0 0 0 .07 0 0 0 0 .21 0 0 0 1 0"/></filter></defs>${sc.b}${figs}${sc.f}</svg>`;
  }
  function avatar(ci) {
    const c = D.chars[ci];
    return `<svg viewBox="-84 -104 168 176" aria-hidden="true">${c.h1}${D.face}${D.ex.laugh.split('§I').join(c.i)}${c.h2}</svg>`;
  }
  const av = (i) => `<span class="av" style="background:${AV_BG[i % 6]}">${avatar(i % 6)}</span>`;

  // ---------- state ----------
  let S;
  function defaultNames() {
    try { const d = JSON.parse(localStorage.getItem('dudedeum.v1') || 'null'); if (d && Array.isArray(d.players) && d.players.length >= MIN) return d.players.map((p) => p.name).slice(0, MAX); } catch (e) { /* ignore */ }
    return ['แบม', 'ต้น', 'มิว', 'โอ๊ต', 'ฟ้า'];
  }
  function fresh(names) {
    return { v: 1, phase: 'setup', names: names || defaultNames(), keeper: 0, opt: { accomplice: true, witness: true }, wins: { good: 0, bad: 0 } };
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 1 && Array.isArray(s.names)) return s; } catch (e) { /* ignore */ }
    return null;
  }
  const nameOf = (i) => (S.names[i] || `คนที่ ${i + 1}`);
  const suspects = () => S.names.map((_, i) => i).filter((i) => i !== S.keeper);
  const roleOf = (i) => S.roles[i];
  const R = (id) => C.roles[id];
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600);
  }
  const tile = (id) => (id[0] === 'F' ? C.fixed[+id.slice(1)] : C.tiles[+id.slice(1)]);

  // ---------- game setup ----------
  function startCase() {
    const sus = suspects(), n = sus.length;
    const pool = ['culprit'];
    if (S.opt.accomplice && n >= 5) pool.push('accomplice');
    if (S.opt.witness && n >= 5) pool.push('witness');
    while (pool.length < n) pool.push('detective');
    const roles = shuffled(pool);
    S.roles = S.names.map(() => null);
    sus.forEach((p, k) => { S.roles[p] = roles[k]; });
    S.roles[S.keeper] = 'keeper';
    const items = shuffled(C.items.map((_, i) => i)), methods = shuffled(C.methods.map((_, i) => i));
    S.hands = S.names.map((_, i) => (i === S.keeper ? null : { items: items.splice(0, 4), methods: methods.splice(0, 4) }));
    S.sol = null; S.pick = { item: null, method: null };
    S.pass = 1; S.queue = sus; S.qi = 0; S.shown = false;
    S.tiles = ['F0', 'F1'].concat(shuffled(C.tiles.map((_, i) => 'T' + i)).slice(0, 4)).map((id) => ({ id, pick: null }));
    S.used = S.tiles.map((t) => t.id);
    S.round = 1; S.badges = S.names.map((_, i) => i !== S.keeper); S.tries = []; S.result = null; S.replaced = false;
    S.phase = 'deal';
    save(); render();
  }
  function caught() {
    const hasWitness = S.roles.includes('witness');
    if (hasWitness) { S.phase = 'witness'; } else { finish('good', 'วงจับคนร้ายได้ ถูกทั้งหลักฐานและวิธีป่วน'); return; }
    save(); render();
  }
  function finish(team, why) {
    S.result = { team, why }; S.phase = 'end'; S.wins[team] = (S.wins[team] || 0) + 1;
    save(); render();
  }

  // ---------- screens ----------
  const phaseName = { setup: 'ตั้งวง', deal: 'แจกบทลับ', keeper: 'ผู้คุมแฟ้ม', play: '', witness: 'ล่าพยาน', end: 'ปิดคดี' };
  function render() {
    $('phaseTag').textContent = S.phase === 'play' ? `รอบ ${S.round} จาก ${ROUNDS}` : phaseName[S.phase];
    const f = { setup: renderSetup, deal: renderDeal, keeper: renderKeeper, play: renderPlay, witness: renderWitness, end: renderEnd }[S.phase];
    app.innerHTML = f();
    window.scrollTo(0, 0);
  }

  function renderSetup() {
    const rows = S.names.map((n, i) => `<div class="ep">${av(i)}
      <input id="cn${i}" data-name="${i}" value="${esc(n)}" maxlength="16" aria-label="ชื่อผู้เล่นคนที่ ${i + 1}" autocomplete="off">
      <button class="keep${S.keeper === i ? ' on' : ''}" data-keeper="${i}" aria-pressed="${S.keeper === i}">ผู้คุมแฟ้ม</button>
      <button class="step" data-del="${i}" aria-label="ลบ ${esc(nameOf(i))}"${S.names.length <= MIN ? ' disabled' : ''}>×</button></div>`).join('');
    const n = S.names.length - 1;
    return `<section class="case-card hero">
        <div class="art" style="--bg:#FFE9A8">${scene(C.case, [1, 4], false, 'ที่เกิดเหตุในปาร์ตี้ มีแฟ้มลับและเทปกั้น')}<span class="chip cat" style="--deep2:#3B2B3F">แฟ้มลับ</span></div>
        <div class="card-body"><p class="card-text">มีคนป่วนปาร์ตี้ปีใหม่ และคนร้ายอยู่ในวงนี้แหละ ตั้งวง เลือกผู้คุมแฟ้มหนึ่งคน แล้วเปิดคดีได้เลย</p></div>
      </section>
      <section class="panel">
        <div class="panel-head"><h2>ผู้เล่น</h2><span>${S.names.length} คน · ${MIN} ถึง ${MAX} คน เรียงตามที่นั่ง</span></div>
        <div class="edit-players">${rows}</div>
        <div class="row-btns"><button class="soft" data-act="add"${S.names.length >= MAX ? ' disabled' : ''}>เพิ่มผู้เล่น</button></div>
        <p class="note">ผู้คุมแฟ้มเป็นคนเดียวที่ทุกคนรู้บท ควรเป็นคนที่เข้าใจวิธีเล่น อ่านวิธีเล่นได้ที่ปุ่ม ? มุมขวาบน</p>
      </section>
      <section class="panel">
        <h2>บทเสริม <small>ใช้ได้เมื่อมีผู้ต้องสงสัย 5 คนขึ้นไป</small></h2>
        <label class="switch"><input type="checkbox" data-opt="accomplice"${S.opt.accomplice ? ' checked' : ''}${n < 5 ? ' disabled' : ''}><span>ผู้สมรู้ร่วมคิด</span></label>
        <label class="switch"><input type="checkbox" data-opt="witness"${S.opt.witness ? ' checked' : ''}${n < 5 ? ' disabled' : ''}><span>พยาน</span></label>
      </section>
      ${S.wins.good || S.wins.bad ? `<p class="score">ฝ่ายดีชนะ ${S.wins.good} คดี · ฝ่ายร้ายชนะ ${S.wins.bad} คดี</p>` : ''}
      <div class="btns sticky"><button class="draw" data-act="start">เปิดคดี</button></div>`;
  }

  function handHTML(i, selectable) {
    const h = S.hands[i];
    const chip = (kind, k, label) => {
      const on = selectable && S.pick[kind] === k;
      return selectable
        ? `<button class="cc ${kind}${on ? ' on' : ''}" data-pick="${kind}:${k}" aria-pressed="${on}">${esc(label)}</button>`
        : `<span class="cc ${kind}${S.sol && S.phase === 'keeper' && S.sol.who === i && S.sol[kind] === k ? ' on' : ''}">${esc(label)}</span>`;
    };
    return `<div class="hand"><div class="hrow"><em>หลักฐาน</em>${h.items.map((k) => chip('item', k, C.items[k])).join('')}</div>
      <div class="hrow"><em>วิธีป่วน</em>${h.methods.map((k) => chip('method', k, C.methods[k])).join('')}</div></div>`;
  }
  function roleCard(i, extra) {
    const id = roleOf(i), r = R(id);
    return `<section class="case-card role ${r.team}">
      <div class="art" style="--bg:${r.bg}">${scene(r.sc, [i % 6], r.dark, `บท${r.name}`)}<span class="chip cat" style="--deep2:${r.team === 'bad' ? '#C22F3B' : '#3463D6'}">${r.team === 'bad' ? 'ฝ่ายร้าย' : 'ฝ่ายดี'}</span><span class="chip pose">${esc(nameOf(i))}</span></div>
      <div class="card-body"><p class="role-name">คุณคือ${r.name}</p><p class="card-text">${esc(r.goal)}</p>${extra || ''}</div></section>`;
  }
  function badTeamNames() { return S.names.map((_, i) => i).filter((i) => R(roleOf(i)).team === 'bad'); }
  function solText() { return S.sol ? `${C.items[S.sol.item]} + ${C.methods[S.sol.method]}` : ''; }

  function renderDeal() {
    const p = S.queue[S.qi];
    if (!S.shown) {
      return `<section class="pass">${av(p)}<p class="pass-sub">${S.pass === 1 ? 'แจกบทลับ' : 'ดูข้อมูลลับรอบสอง'} · ${S.qi + 1} จาก ${S.queue.length}</p>
        <h2>ส่งมือถือให้ ${esc(nameOf(p))}</h2><p class="note">คนอื่นอย่าแอบดูนะ</p>
        <button class="draw" data-act="show">ฉันคือ ${esc(nameOf(p))} ดูบทลับ</button></section>`;
    }
    const id = roleOf(p);
    let extra = '';
    if (S.pass === 1) {
      if (id === 'culprit') extra = `<p class="ask">แตะเลือกหลักฐาน 1 ใบกับวิธีป่วน 1 ใบ นี่คือคำตอบของคดี</p>${handHTML(p, true)}`;
      else extra = `<p class="ask">นี่คือการ์ดของคุณ ทุกคนจะเห็นการ์ดชุดนี้ แตะเลือกใบที่คิดว่าเนียนที่สุดไว้หลอกคนข้างๆ ก็ได้</p>${handHTML(p, true)}`;
      if (id === 'witness') extra += witnessInfo();
    } else {
      if (id === 'accomplice') extra = `<div class="secret"><b>คนร้ายคือ ${esc(nameOf(S.sol.who))}</b><span>คำตอบ: ${esc(solText())}</span></div>`;
      else if (id === 'culprit') extra = `<div class="secret"><b>คำตอบที่คุณเลือก</b><span>${esc(solText())}</span>${badTeamNames().length > 1 ? `<span>ผู้สมรู้ร่วมคิดของคุณคือ ${esc(nameOf(badTeamNames().find((x) => x !== p)))}</span>` : ''}</div>`;
      else if (id === 'witness') extra = witnessInfo();
      else extra = '<div class="secret quiet"><b>ไม่มีข้อมูลเพิ่ม</b><span>ทำหน้านิ่งๆ ไว้ แล้วกดส่งต่อ</span></div>';
    }
    const ready = S.pass === 2 || (S.pick.item != null && S.pick.method != null);
    return roleCard(p, extra) + `<div class="btns sticky"><button class="draw" data-act="hide"${ready ? '' : ' disabled'}>${ready ? 'ซ่อนแล้วส่งต่อ' : 'เลือกให้ครบก่อน'}</button></div>`;
  }
  function witnessInfo() {
    const bad = shuffled(badTeamNames()).map(nameOf);
    return `<div class="secret"><b>คุณเห็นแวบหนึ่ง</b><span>ฝ่ายร้ายคือ ${bad.map(esc).join(' กับ ')}${bad.length > 1 ? ' แต่คุณไม่รู้ว่าใครเป็นใคร' : ''}</span></div>`;
  }

  function tilesHTML(edit) {
    return `<div class="tiles">${S.tiles.map((t, ti) => {
      const [title, opts] = tile(t.id);
      const fixed = t.id[0] === 'F';
      return `<div class="tile${fixed ? ' fixed' : ''}${edit && t.pick == null ? ' need' : ''}"><h3>${esc(title)}${edit && S.phase === 'keeper' && S.round > 1 && !fixed && !S.replaced ? `<button class="swap" data-swap="${ti}">เปลี่ยนแผ่นนี้</button>` : ''}</h3>
        <div class="opts">${opts.map((o, oi) => edit
          ? `<button class="opt${t.pick === oi ? ' on' : ''}" data-mark="${ti}:${oi}" aria-pressed="${t.pick === oi}">${esc(o)}</button>`
          : `<span class="opt${t.pick === oi ? ' on' : ''}">${esc(o)}</span>`).join('')}</div></div>`;
    }).join('')}</div>`;
  }
  function renderKeeper() {
    const k = S.keeper;
    if (!S.shown) {
      return `<section class="pass">${av(k)}<p class="pass-sub">${S.round === 1 ? 'ผู้คุมแฟ้มเปิดแฟ้ม' : `เตรียมรอบที่ ${S.round}`}</p>
        <h2>ส่งมือถือให้ผู้คุมแฟ้ม ${esc(nameOf(k))}</h2><p class="note">คนอื่นอย่าแอบดูนะ</p>
        <button class="draw" data-act="show">ฉันคือ ${esc(nameOf(k))} เปิดแฟ้ม</button></section>`;
    }
    const all = S.tiles.every((t) => t.pick != null);
    const needSwap = S.round > 1 && !S.replaced;
    return `<section class="case-card keeper">
        <div class="card-body"><p class="role-name">แฟ้มลับ อ่านคนเดียว</p>
        <div class="secret"><b>คนร้ายคือ ${esc(nameOf(S.sol.who))}</b><span>คำตอบ: ${esc(solText())}</span></div>
        <p class="ask">${needSwap ? 'รอบนี้เลือกแผ่นเบาะแสหนึ่งแผ่นที่จะเปลี่ยน แล้วเลือกคำตอบบนแผ่นใหม่' : 'เลือกคำตอบบนแต่ละแผ่นที่ใกล้กับคำตอบของคดีที่สุด ทุกคนจะเห็นสิ่งที่คุณเลือก'}</p></div>
      </section>
      ${tilesHTML(true)}
      <div class="btns sticky"><button class="draw" data-act="reveal"${all && !needSwap ? '' : ' disabled'}>${needSwap ? 'เลือกแผ่นที่จะเปลี่ยนก่อน' : all ? 'ปิดแฟ้ม แล้วโชว์ทุกคน' : 'เลือกให้ครบทุกแผ่น'}</button></div>`;
  }

  function renderPlay() {
    const left = S.badges.filter(Boolean).length;
    const sus = suspects().map((i) => `<div class="sus">
        <div class="sus-head">${av(i)}<b>${esc(nameOf(i))}</b><span class="badge${S.badges[i] ? '' : ' used'}">${S.badges[i] ? 'ชี้ตัวได้' : 'ใช้สิทธิ์แล้ว'}</span></div>
        ${handHTML(i, false)}</div>`).join('');
    const tries = S.tries.length ? `<div class="tries">${S.tries.map((t) => `<p>${esc(nameOf(t.by))} ชี้ ${esc(nameOf(t.who))}: ${esc(C.items[t.item])} + ${esc(C.methods[t.method])} <b>ไม่ใช่</b></p>`).join('')}</div>` : '';
    return `<section class="round-bar"><b>รอบ ${S.round} จาก ${ROUNDS}</b><span>ผู้คุมแฟ้ม: ${esc(nameOf(S.keeper))} · เหลือสิทธิ์ชี้ ${left}</span></section>
      <p class="note light">ผลัดกันพูดทีละคนว่าคิดว่าเป็นการ์ดใบไหนเพราะอะไร ผู้คุมแฟ้มห้ามพูดใบ้</p>
      ${tilesHTML(false)}
      ${tries}
      <h2 class="sec">ผู้ต้องสงสัย</h2>
      <div class="sus-list">${sus}</div>
      <div class="btns sticky"><button class="shuffle" data-act="next">${S.round < ROUNDS ? 'จบรอบนี้' : 'ปิดคดีเลย'}</button><button class="draw" data-act="accuse"${left ? '' : ' disabled'}>ชี้ตัวคนร้าย</button></div>
      <div class="sheet" id="acc" hidden></div>`;
  }
  function accuseHTML() {
    const a = S.acc;
    const by = suspects().filter((i) => S.badges[i]);
    const step1 = `<h3>ใครเป็นคนชี้</h3><div class="pick-row">${by.map((i) => `<button class="who${a.by === i ? ' on' : ''}" data-by="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>`;
    const step2 = a.by == null ? '' : `<h3>ชี้ว่าใครคือคนร้าย</h3><div class="pick-row">${suspects().filter((i) => i !== a.by).map((i) => `<button class="who${a.who === i ? ' on' : ''}" data-who="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>`;
    const h = a.who == null ? null : S.hands[a.who];
    const step3 = !h ? '' : `<h3>หลักฐานกับวิธีป่วนของ ${esc(nameOf(a.who))}</h3><div class="hand">
      <div class="hrow"><em>หลักฐาน</em>${h.items.map((k) => `<button class="cc item${a.item === k ? ' on' : ''}" data-ai="${k}">${esc(C.items[k])}</button>`).join('')}</div>
      <div class="hrow"><em>วิธีป่วน</em>${h.methods.map((k) => `<button class="cc method${a.method === k ? ' on' : ''}" data-am="${k}">${esc(C.methods[k])}</button>`).join('')}</div></div>`;
    const ok = a.by != null && a.who != null && a.item != null && a.method != null;
    return `<div class="sheet-box"><div class="sheet-head"><h2>ชี้ตัวคนร้าย</h2><button class="icon-btn" data-act="closeAcc" aria-label="ปิด"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p class="note">ชี้ได้คนละครั้ง ต้องถูกทั้งคน หลักฐาน และวิธีป่วน</p>${step1}${step2}${step3}
      <div class="row-btns end"><span></span><button class="draw small" data-act="confirmAcc"${ok ? '' : ' disabled'}>ยืนยันการชี้ตัว</button></div></div>`;
  }

  function renderWitness() {
    const c = S.sol.who;
    const opts = suspects().filter((i) => R(roleOf(i)).team !== 'bad');
    return `<section class="case-card role bad">
        <div class="art" style="--bg:#FFC6CA">${scene(R('culprit').sc, [c % 6], false, 'คนร้ายถูกจับได้')}<span class="chip cat" style="--deep2:#C22F3B">จับได้แล้ว</span><span class="chip pose">${esc(nameOf(c))}</span></div>
        <div class="card-body"><p class="role-name">${esc(nameOf(c))} คือคนร้าย!</p>
        <p class="card-text">ยังไม่จบ ฝ่ายร้ายมีโอกาสพลิก ถ้าทายถูกว่าใครคือพยาน ฝ่ายร้ายชนะ ${badTeamNames().length > 1 ? 'ผู้สมรู้ร่วมคิดเปิดตัวแล้วช่วยกันเลือกได้' : ''}</p>
        <p class="ask">ให้ ${esc(nameOf(c))} เลือกว่าใครคือพยาน</p>
        <div class="pick-row">${opts.map((i) => `<button class="who" data-wit="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div></div>
      </section>`;
  }

  function renderEnd() {
    const r = S.result;
    const good = r.team === 'good';
    const reveal = S.names.map((_, i) => `<div class="rv ${R(roleOf(i)).team}">${av(i)}<b>${esc(nameOf(i))}</b><span>${R(roleOf(i)).name}</span></div>`).join('');
    return `<section class="case-card end ${good ? 'good' : 'bad'}">
        <div class="art" style="--bg:${good ? '#BDEFE4' : '#FFC6CA'}">${scene({ b: C.case.b, s: [[good ? 'cheer' : 'cool', 'translate(-20 50) scale(0.78)'], [good ? 'cheer' : 'gasp', 'translate(320 50) scale(-0.78 0.78)']], f: '' }, [S.sol.who % 6, (S.sol.who + 1) % 6], false, 'ปิดคดี')}<span class="chip cat" style="--deep2:${good ? '#17917C' : '#C22F3B'}">ปิดคดี</span></div>
        <div class="card-body"><p class="role-name">${good ? 'ฝ่ายดีชนะ!' : 'ฝ่ายร้ายชนะ!'}</p><p class="card-text">${esc(r.why)}</p>
        <div class="secret"><b>คนร้ายคือ ${esc(nameOf(S.sol.who))}</b><span>คำตอบ: ${esc(solText())}</span></div></div>
      </section>
      <section class="panel"><h2>บทของทุกคน</h2><div class="reveal">${reveal}</div>
      <p class="score">ฝ่ายดีชนะ ${S.wins.good} คดี · ฝ่ายร้ายชนะ ${S.wins.bad} คดี</p></section>
      <div class="btns sticky"><button class="shuffle" data-act="setup">แก้ชื่อวง</button><button class="draw" data-act="again">คดีใหม่ วงเดิม</button></div>`;
  }

  // ---------- events ----------
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.keeper != null) { S.keeper = +d.keeper; save(); render(); return; }
    if (d.del != null) {
      if (S.names.length <= MIN) return;
      S.names.splice(+d.del, 1); if (S.keeper >= S.names.length) S.keeper = 0; else if (S.keeper > +d.del) S.keeper -= 1;
      save(); render(); return;
    }
    if (d.pick) { const [kind, k] = d.pick.split(':'); S.pick[kind] = +k; save(); render(); return; }
    if (d.mark) { const [ti, oi] = d.mark.split(':').map(Number); S.tiles[ti].pick = oi; save(); render(); return; }
    if (d.swap != null) {
      const pool = C.tiles.map((_, i) => 'T' + i).filter((id) => !S.used.includes(id));
      const id = pool.length ? pool[rnd(pool.length)] : S.tiles[+d.swap].id;
      S.tiles[+d.swap] = { id, pick: null }; S.used.push(id); S.replaced = true;
      save(); render(); toast('เปลี่ยนแผ่นแล้ว เลือกคำตอบบนแผ่นใหม่'); return;
    }
    if (d.by != null) { S.acc = { by: +d.by, who: null, item: null, method: null }; drawAcc(); return; }
    if (d.who != null) { S.acc.who = +d.who; S.acc.item = null; S.acc.method = null; drawAcc(); return; }
    if (d.ai != null) { S.acc.item = +d.ai; drawAcc(); return; }
    if (d.am != null) { S.acc.method = +d.am; drawAcc(); return; }
    if (d.wit != null) {
      if (roleOf(+d.wit) === 'witness') finish('bad', `จับคนร้ายได้ แต่ฝ่ายร้ายทายถูกว่า ${nameOf(+d.wit)} คือพยาน เลยพลิกชนะ`);
      else finish('good', `จับคนร้ายได้ และฝ่ายร้ายทายพยานผิด พยานตัวจริงคือ ${nameOf(S.roles.indexOf('witness'))}`);
      return;
    }
    switch (d.act) {
      case 'add': if (S.names.length < MAX) { S.names.push(`เพื่อน ${S.names.length + 1}`); save(); render(); const inp = $(`cn${S.names.length - 1}`); if (inp) { inp.focus(); inp.select(); } } break;
      case 'start': startCase(); break;
      case 'show': S.shown = true; save(); render(); break;
      case 'hide': {
        const p = S.queue[S.qi];
        if (S.pass === 1 && roleOf(p) === 'culprit') S.sol = { who: p, item: S.pick.item, method: S.pick.method };
        S.pick = { item: null, method: null }; S.shown = false; S.qi += 1;
        if (S.qi >= S.queue.length) { if (S.pass === 1) { S.pass = 2; S.qi = 0; } else { S.phase = 'keeper'; } }
        save(); render(); break;
      }
      case 'reveal': S.shown = false; S.phase = 'play'; save(); render(); toast('ผู้คุมแฟ้มเลือกเบาะแสแล้ว เริ่มคุยกันได้'); break;
      case 'next':
        if (S.round >= ROUNDS) { finish('bad', 'ครบสามรอบแล้วยังไม่มีใครชี้ถูก คนร้ายรอดไปได้'); break; }
        S.round += 1; S.replaced = false; S.shown = false; S.phase = 'keeper'; save(); render(); break;
      case 'accuse': S.acc = { by: null, who: null, item: null, method: null }; drawAcc(); break;
      case 'closeAcc': $('acc').hidden = true; break;
      case 'confirmAcc': {
        const a = S.acc; S.badges[a.by] = false;
        if (a.who === S.sol.who && a.item === S.sol.item && a.method === S.sol.method) { S.catcher = a.by; caught(); break; }
        S.tries.push(a); save(); render(); toast(`ไม่ใช่! ${nameOf(a.by)} ใช้สิทธิ์ชี้ตัวไปแล้ว`);
        if (!S.badges.some(Boolean)) finish('bad', 'สิทธิ์ชี้ตัวหมดแล้ว ไม่มีใครชี้ถูก คนร้ายรอดไปได้');
        break;
      }
      case 'again': startCase(); break;
      case 'setup': S.phase = 'setup'; save(); render(); break;
      default: break;
    }
  }
  function drawAcc() { const s = $('acc'); s.innerHTML = accuseHTML(); s.hidden = false; }

  // ---------- decoration (same sky as the drinking game) ----------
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
    let f = '';
    [[w * 0.86, 110, 24, '#FFE066'], [w * 0.08, 150, 16, '#FF7FB6'], [w * 0.93, h - 90, 20, '#7FD3FF'], [w * 0.05, h - 150, 14, '#FFE066']].forEach(([x, y, r, c]) => {
      for (let a = 0; a < 360; a += 30) { const ra = a * Math.PI / 180; f += `<path d="M${(x + r * .35 * Math.cos(ra)).toFixed(0)} ${(y + r * .35 * Math.sin(ra)).toFixed(0)}L${(x + r * Math.cos(ra)).toFixed(0)} ${(y + r * Math.sin(ra)).toFixed(0)}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`; }
    });
    const fw = $('fireworks'); fw.setAttribute('viewBox', `0 0 ${w} ${h}`); fw.innerHTML = f;
  }

  function start(hot) {
    S = (hot && hot.S && hot.S.v === 1) ? hot.S : (load() || fresh());
    S.shown = false;   // never reopen a secret screen after a reload
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ S }));
    app.addEventListener('click', onClick);
    app.addEventListener('input', (e) => { const i = e.target.dataset.name; if (i != null) { S.names[+i] = e.target.value.trim().slice(0, 16); save(); } });
    app.addEventListener('change', (e) => { const o = e.target.dataset.opt; if (o) { S.opt[o] = e.target.checked; save(); } });
    $('openHelp').addEventListener('click', () => { $('help').hidden = false; });
    ['closeHelp', 'doneHelp'].forEach((id) => $(id).addEventListener('click', () => { $('help').hidden = true; }));
    $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('help').hidden = true; const a = $('acc'); if (a) a.hidden = true; } });
    let rz; window.addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(decorate, 120); });
    if (location.hash === '#preview-board' || location.hash === '#preview-keeper') {   // PREVIEW ONLY, removed before merge
      S = fresh(['แบม', 'ต้น', 'มิว', 'โอ๊ต', 'ฟ้า', 'เจ']); startCase();
      S.sol = { who: S.roles.indexOf('culprit'), item: S.hands[S.roles.indexOf('culprit')].items[1], method: S.hands[S.roles.indexOf('culprit')].methods[2] };
      S.phase = location.hash === '#preview-board' ? 'play' : 'keeper'; S.shown = true;
      if (S.phase === 'play') S.tiles.forEach((t) => { t.pick = rnd(6); });
    }
    decorate(); render();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
}
