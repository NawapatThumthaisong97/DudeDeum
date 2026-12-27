/* แฟ้มคดี: a hidden-role murder mystery for a party, played on one phone.
   One player is dealt the forensic scientist and runs the game with this phone:
   the night where everyone closes their eyes, the bullets on the scene tiles,
   and the answer to every accusation. Cards and tiles come from assets/case-data.js. */
{
  const C = window.CASE;
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const rnd = (n) => Math.floor(Math.random() * n);
  const shuffled = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = rnd(i + 1); [b[i], b[j]] = [b[j], b[i]]; } return b; };
  const KEY = 'dudedeum.case.v2';
  const ROUNDS = 3, MIN = 4, MAX = 12, HAND = 4;
  const RIM = ['#FF4D5A', '#3B9BFF', '#FFC23D', '#2FD08A', '#C77DFF', '#FF8A3D', '#4FE0E0', '#FF6FB5', '#B8E04F', '#FFFFFF', '#8C9CFF', '#FFB0A0'];
  const app = $('app');

  // ---------- art: noir silhouettes, drawn here so they stay original ----------
  let uid = 0;
  function city(id, glow) {
    const rain = Array.from({ length: 26 }, (_, i) => { const x = (i * 37) % 330, y = (i * 53) % 200; return `<path d="M${x} ${y}l-6 18" stroke="#9FB4D8" stroke-opacity=".28" stroke-width="1.2"/>`; }).join('');
    return `<defs><linearGradient id="${id}s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#0B0A12"/><stop offset=".7" stop-color="#1A1426"/><stop offset="1" stop-color="#0B0A10"/></linearGradient>
      <radialGradient id="${id}g" cx=".5" cy=".55" r=".6"><stop offset="0" stop-color="${glow}" stop-opacity=".55"/><stop offset="1" stop-color="${glow}" stop-opacity="0"/></radialGradient>
      <filter id="${id}b" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter></defs>
      <rect width="320" height="220" fill="url(#${id}s)"/>
      <path d="M0 150V96h22V70h18v26h14V58h26v92zM96 150V80h16V62h30v88zM150 150V90h24V44h22v46h12v60zM214 150V74h30v-12h20v88zM270 150V86h22V66h28v84z" fill="#130F1C"/>
      <g fill="#FFD98A" opacity=".5">${[[10, 104], [28, 80], [62, 70], [104, 90], [124, 72], [158, 100], [182, 56], [222, 84], [250, 70], [280, 96], [300, 76]].map(([x, y]) => `<rect x="${x}" y="${y}" width="5" height="7"/>`).join('')}</g>
      <rect width="320" height="220" fill="url(#${id}g)"/>
      <path d="M0 196h320v24H0z" fill="#07060B"/>${rain}`;
  }
  function body(x, y, s, kind, rim, id) {
    // one standing figure in shadow, outlined by the light behind it
    const coat = 'M-30 0q-6-30 30-34q36 4 30 34l14 98h-88z';
    let head = '<circle cx="0" cy="-52" r="19"/>';
    if (kind === 'fedora') head += '<path d="M-36 -62q36-10 72 0q-36 8-72 0z"/><path d="M-18 -64q0-22 18-22t18 22z"/>';
    if (kind === 'hood') head = '<path d="M-30 -28q-8-40 30-58q38 18 30 58q-30 12-60 0z"/><path d="M-15 -40q15-22 30 0q-15 9-30 0z" fill="#000" stroke="none"/>';
    if (kind === 'cap') head += '<path d="M-20 -58q0-20 20-20t20 20z"/><path d="M12 -60q14-2 24 2l-2 4h-22z"/>';
    if (kind === 'lab') head += '<path d="M-12 -55h10M2 -55h10" stroke="' + rim + '" stroke-width="2.5"/>';
    const fill = kind === 'lab' ? '#2A3136' : '#05040A';
    return `<g transform="translate(${x} ${y}) scale(${s})"><g fill="none" stroke="${rim}" stroke-width="5" filter="url(#${id}b)" opacity=".9"><path d="${coat}"/>${head.replace(/<path d="M-12[^>]*>/, '')}</g>
      <g fill="${fill}" stroke="${rim}" stroke-width="1.6"><path d="${coat}"/>${head}</g>
      ${kind === 'lab' ? `<path d="M-10 -30l10 20l10-20" fill="none" stroke="#9AA6AE" stroke-width="2"/><path d="M0 -10v60" stroke="#9AA6AE" stroke-width="1.5"/>` : ''}</g>`;
  }
  const eyes = (x, y, c, id) => `<g filter="url(#${id}b)"><circle cx="${x - 7}" cy="${y}" r="3.4" fill="${c}"/><circle cx="${x + 7}" cy="${y}" r="3.4" fill="${c}"/></g><circle cx="${x - 7}" cy="${y}" r="2" fill="#fff"/><circle cx="${x + 7}" cy="${y}" r="2" fill="#fff"/>`;
  const glass = (x, y, c) => `<g transform="translate(${x} ${y}) rotate(-35)"><rect x="-3" y="14" width="6" height="22" rx="2" fill="#6B4A2C"/><circle r="15" fill="${c}" fill-opacity=".25" stroke="#D9E2EA" stroke-width="3.5"/></g>`;
  const tent = (x, y, n) => `<g transform="translate(${x} ${y})"><path d="M-12 0l6-20h12l6 20z" fill="#FFD23F" stroke="#000" stroke-width="1.5"/><text x="0" y="-5" font-size="11" font-weight="700" text-anchor="middle" fill="#000">${n}</text></g>`;
  const bulletIcon = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 -5h16q9 0 13 5q-4 5-13 5h-16z" fill="#E2B04A" stroke="#7A5512" stroke-width="1.2"/><rect x="-6" y="-5" width="7" height="10" rx="1" fill="#B9862C" stroke="#7A5512" stroke-width="1.2"/></g>`;
  const tapeSvg = (y, rot) => `<g transform="rotate(${rot} 160 ${y})"><rect x="-30" y="${y - 11}" width="380" height="22" fill="#FFD23F"/>${Array.from({ length: 4 }, (_, i) => `<text x="${i * 104 - 6}" y="${y + 5}" font-size="12" font-weight="700" fill="#111">ที่เกิดเหตุ ห้ามผ่าน</text>`).join('')}</g>`;

  function art(kind) {
    const id = 'n' + (++uid);
    let glow = '#FF3B47', fig = '';
    switch (kind) {
      case 'forensic': glow = '#2FD0B0';
        fig = body(130, 120, 0.95, 'lab', '#7DF5DA', id) + `<g transform="translate(206 150)"><path d="M-24 -32h48v50h-48z" fill="#E6EEF2" fill-opacity=".85" stroke="#7DF5DA" stroke-width="1.5"/><rect x="-24" y="-32" width="48" height="9" fill="#E5383B"/><text x="0" y="0" font-size="10" text-anchor="middle" fill="#111">หลักฐาน</text></g>`
          + `<g transform="translate(260 166)"><path d="M-6 -36h12v14l14 26q3 8-6 8h-28q-9 0-6-8l14-26z" fill="#2FD08A" fill-opacity=".55" stroke="#7DF5DA" stroke-width="1.5"/></g>`; break;
      case 'murderer': glow = '#FF2E3B';
        fig = body(160, 118, 1, 'hood', '#FF4D5A', id) + eyes(160, 72, '#FF2E3B', id); break;
      case 'accomplice': glow = '#B05CFF';
        fig = body(120, 128, 0.8, 'hood', '#7A3FB0', id) + eyes(120, 86, '#B05CFF', id) + body(196, 116, 0.95, 'cap', '#C77DFF', id); break;
      case 'witness': glow = '#FFC23D';
        fig = `<rect x="70" y="40" width="180" height="140" rx="4" fill="#FFC23D" fill-opacity=".22" stroke="#FFC23D" stroke-width="2"/>`
          + Array.from({ length: 9 }, (_, i) => (i === 4 ? '' : `<rect x="72" y="${44 + i * 15}" width="176" height="9" fill="#0B0A10" stroke="#3A2F1A"/>`)).join('')
          + eyes(160, 108, '#FFE9A8', id); break;
      case 'labtech': glow = '#3BFF8E';
        fig = body(112, 124, 0.85, 'lab', '#7DF5B0', id) + `<g transform="translate(222 172)" fill="#0A0A10" stroke="#7DF5B0" stroke-width="2"><path d="M-30 18h60v8h-60z"/><path d="M-6 18v-24l18-36l10 6l-16 32v22z"/><circle cx="18" cy="-50" r="7"/></g>`
          + `<circle cx="250" cy="120" r="5" fill="#3BFF8E" filter="url(#${id}b)"/><circle cx="262" cy="104" r="3.5" fill="#3BFF8E" filter="url(#${id}b)"/>`; break;
      case 'investigator': glow = '#3B9BFF';
        fig = body(146, 118, 1, 'fedora', '#6FB8FF', id) + glass(214, 128, '#3B9BFF'); break;
      case 'cover': glow = '#FF2E3B';
        fig = `<path d="M96 182q-8-22 14-30q4-18 22-14l24 6q10-14 24-6q14 8 6 20l30 10q16 6 8 18z" fill="none" stroke="#F4F1EA" stroke-width="3" stroke-dasharray="7 5" opacity=".85"/>`
          + tent(84, 192, 1) + tent(236, 186, 2) + tent(160, 206, 3) + bulletIcon(196, 170, 0.8) + bulletIcon(120, 196, 0.7) + body(260, 116, 0.62, 'fedora', '#6FB8FF', id) + tapeSvg(40, -6); break;
      case 'caught': glow = '#FF2E3B';
        fig = `<path d="M100 0h120l40 220H60z" fill="#FFF3C8" fill-opacity=".14"/>` + body(160, 120, 1, 'hood', '#FF4D5A', id) + eyes(160, 74, '#FF2E3B', id) + tapeSvg(190, 4); break;
      case 'good': glow = '#3B9BFF';
        fig = body(110, 124, 0.9, 'fedora', '#6FB8FF', id) + body(206, 124, 0.9, 'lab', '#7DF5DA', id) + `<g transform="translate(158 92)"><path d="M0 -22l18 8v14q0 16-18 24q-18-8-18-24v-14z" fill="#FFD23F" stroke="#7A5512" stroke-width="2"/><path d="M-6 0l5 5l9-10" fill="none" stroke="#7A5512" stroke-width="3"/></g>`; break;
      case 'night': glow = '#5B6CFF';
        fig = `<circle cx="250" cy="52" r="22" fill="#E9ECFF" opacity=".85"/><circle cx="260" cy="46" r="20" fill="#120F1C"/>`
          + [[110, 120], [210, 120]].map(([x, y]) => `<path d="M${x - 30} ${y}q30 22 60 0" fill="none" stroke="#C9CFFF" stroke-width="4" stroke-linecap="round"/>` + [-20, -7, 7, 20].map((d) => `<path d="M${x + d} ${y + 10}l${d / 4} 10" stroke="#C9CFFF" stroke-width="3" stroke-linecap="round"/>`).join('')).join(''); break;
      default: glow = '#FF2E3B';
        fig = body(214, 128, 0.85, 'hood', '#FF4D5A', id) + eyes(214, 88, '#FF2E3B', id) + `<path d="M0 220L170 150h40L150 220z" fill="#FF2E3B" fill-opacity=".1"/>`;
    }
    return `<svg class="noir" viewBox="0 0 320 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${city(id, glow)}${fig}</svg>`;
  }
  function av(i) {
    const c = RIM[i % RIM.length];
    return `<span class="av" style="--rim:${c}"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="15" r="7" fill="#05040A" stroke="${c}" stroke-width="1.6"/><path d="M6 40q0-15 14-15t14 15z" fill="#05040A" stroke="${c}" stroke-width="1.6"/></svg></span>`;
  }
  const bullet = '<svg class="bl" viewBox="-8 -7 40 14" aria-hidden="true"><path d="M0 -5h16q9 0 13 5q-4 5-13 5h-16z" fill="#E2B04A" stroke="#7A5512" stroke-width="1.2"/><rect x="-6" y="-5" width="7" height="10" rx="1" fill="#B9862C" stroke="#7A5512" stroke-width="1.2"/></svg>';

  // ---------- state ----------
  let S;
  function defaultNames() {
    try { const d = JSON.parse(localStorage.getItem('dudedeum.v1') || 'null'); if (d && Array.isArray(d.players) && d.players.length >= MIN) return d.players.map((p) => p.name).slice(0, MAX); } catch (e) { /* ignore */ }
    return ['แบม', 'ต้น', 'มิว', 'โอ๊ต', 'ฟ้า', 'เจ'];
  }
  function fresh(names) { return { v: 2, phase: 'setup', names: names || defaultNames(), opt: { labtech: false, talk: 30 }, wins: { good: 0, bad: 0 } }; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* private mode */ } }
  function load() {
    try { const s = JSON.parse(localStorage.getItem(KEY) || 'null'); if (s && s.v === 2 && Array.isArray(s.names)) return s; } catch (e) { /* ignore */ }
    return null;
  }
  const nameOf = (i) => (S.names[i] || `คนที่ ${i + 1}`);
  const R = (id) => C.roles[id];
  const roleOf = (i) => S.roles[i];
  const has = (role) => S.roles.includes(role);
  const players = () => S.names.map((_, i) => i).filter((i) => i !== S.forensic);
  const badTeam = () => S.names.map((_, i) => i).filter((i) => R(roleOf(i)).team === 'bad');
  const seatOrder = () => { const n = S.names.length; return Array.from({ length: n - 1 }, (_, k) => (S.forensic + 1 + k) % n); };
  const tileDef = (t) => (t.kind === 'cause' ? C.cause : t.kind === 'place' ? C.places[t.id] : C.clues[t.id]);
  const solText = () => `${C.evidence[S.sol.ev]} + ${C.weapons[S.sol.wp]}`;
  function toast(msg) {
    const t = $('toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2800);
  }
  function rolesFor(n) {
    const r = ['forensic', 'murderer'];
    if (n >= 6) r.push('accomplice', 'witness');
    if (S.opt.labtech && n >= 5) r.push('labtech');
    while (r.length < n) r.push('investigator');
    return r;
  }

  // ---------- game flow ----------
  function startCase() {
    stopTimer();
    const n = S.names.length;
    S.roles = shuffled(rolesFor(n));
    S.forensic = S.roles.indexOf('forensic');
    const ev = shuffled(C.evidence.map((_, i) => i)), wp = shuffled(C.weapons.map((_, i) => i));
    S.hands = S.names.map((_, i) => (i === S.forensic ? null : { ev: ev.splice(0, HAND), wp: wp.splice(0, HAND) }));
    S.sol = null; S.pick = { ev: null, wp: null };
    S.qi = 0; S.shown = false; S.step = 0;
    const clues = shuffled(C.clues.map((_, i) => i));
    S.tiles = [{ kind: 'cause', id: 0, pick: null }, { kind: 'place', id: rnd(C.places.length), pick: null }]
      .concat(clues.splice(0, 4).map((id) => ({ kind: 'clue', id, pick: null })));
    S.deck = clues; S.fresh = null; S.round = 1;
    S.badges = S.names.map((_, i) => i !== S.forensic);
    S.tries = []; S.result = null; S.lab = { used: false, card: null, step: 0 };
    S.talk = 0; S.phase = 'deal';
    save(); render();
  }
  function nightSteps() {
    const acc = has('accomplice');
    const st = [{ say: 'ทุกคนหลับตา ก้มหน้าลง', hint: 'อ่านออกเสียงให้ทุกคนได้ยิน แล้วรอจนทุกคนหลับตา' },
      { say: acc ? 'ฆาตกรและผู้สมรู้ร่วมคิด ลืมตา' : 'ฆาตกร ลืมตา', hint: 'ให้ฆาตกรชี้การ์ดแดง 1 ใบกับการ์ดฟ้า 1 ใบหน้าตัวเอง แล้วคุณแตะตาม', pick: true },
      { say: acc ? 'ฆาตกรและผู้สมรู้ร่วมคิด หลับตา' : 'ฆาตกร หลับตา', hint: 'จำคำตอบไว้ให้ดี' }];
    if (has('witness')) st.push({ say: 'พยาน ลืมตา', hint: 'ชี้มือไปที่ฝ่ายร้ายให้พยานเห็น โดยไม่ต้องบอกว่าใครเป็นใคร', point: true }, { say: 'พยาน หลับตา', hint: '' });
    st.push({ say: 'ทุกคนลืมตาได้', hint: 'ต่อไปคุณจะวางกระสุนบนแผ่นที่เกิดเหตุ ทุกคนดูได้' });
    return st;
  }
  function caught(by) {
    S.catcher = by;
    if (has('witness')) { S.phase = 'hunt'; save(); render(); } else finish('good', `${nameOf(by)} ไขคดีถูกทั้งคน หลักฐาน และอาวุธ`);
  }
  function finish(team, why) { stopTimer(); S.result = { team, why }; S.phase = 'end'; S.wins[team] = (S.wins[team] || 0) + 1; save(); render(); }
  function endRound() {
    stopTimer();
    if (S.round >= ROUNDS) { finish('bad', 'ครบ 3 รอบแล้วยังไม่มีใครไขคดีถูก ฆาตกรลอยนวล'); return; }
    S.round += 1; S.talk = 0; S.fresh = S.deck.length ? S.deck.shift() : null; S.replaceAt = null;
    S.phase = 'clues'; save(); render();
  }

  // ---------- talk timer (not saved) ----------
  let timer = null, left = 0, running = false;
  function stopTimer() { clearInterval(timer); timer = null; running = false; }
  function startTimer() {
    stopTimer(); left = S.opt.talk; running = true; paintTimer();
    timer = setInterval(() => {
      left -= 1; paintTimer();
      if (left <= 0) { stopTimer(); paintTimer(); if (navigator.vibrate) navigator.vibrate(200); }
    }, 1000);
  }
  function paintTimer() {
    const el = $('clock'); if (!el) return;
    const t = S.timed ? Math.max(0, left) : S.opt.talk;
    el.textContent = `0:${String(t).padStart(2, '0')}`;
    el.classList.toggle('low', S.timed && t <= 5);
    const bar = $('clockBar'); if (bar) bar.style.width = `${(t / S.opt.talk) * 100}%`;
    const go = $('talkGo'); if (go) go.textContent = running ? 'พูดจบแล้ว คนต่อไป' : S.timed ? 'หมดเวลา คนต่อไป' : 'เริ่มจับเวลา';
  }

  // ---------- screens ----------
  const phaseName = { setup: 'ตั้งวง', deal: 'แจกบท', table: 'โต๊ะคดี', night: 'คืนเกิดเหตุ', clues: 'วางกระสุน', play: '', lab: 'แล็บ', hunt: 'ปิดปากพยาน', end: 'ปิดคดี' };
  function render() {
    $('phaseTag').textContent = S.phase === 'play' || S.phase === 'clues' ? `รอบ ${S.round} จาก ${ROUNDS}` : phaseName[S.phase];
    const f = { setup: renderSetup, deal: renderDeal, table: renderTable, night: renderNight, clues: renderClues, play: renderPlay, lab: renderLab, hunt: renderHunt, end: renderEnd }[S.phase];
    app.innerHTML = f();
    if (S.phase === 'play') paintTimer();
    const key = S.phase + ':' + (S.qi || 0) + ':' + (S.step || 0) + ':' + (S.shown ? 1 : 0) + ':' + (S.round || 0) + ':' + ((S.lab && S.lab.step) || 0);
    if (key !== render.key) { render.key = key; window.scrollTo(0, 0); }
  }
  const btns = (inner) => `<div class="btns sticky">${inner}</div>`;

  function renderSetup() {
    const n = S.names.length;
    const rows = S.names.map((nm, i) => `<div class="ep">${av(i)}
      <input id="cn${i}" data-name="${i}" value="${esc(nm)}" maxlength="16" aria-label="ชื่อผู้เล่นคนที่ ${i + 1}" autocomplete="off">
      <button class="step" data-del="${i}" aria-label="ลบ ${esc(nameOf(i))}"${n <= MIN ? ' disabled' : ''}>×</button></div>`).join('');
    const mix = rolesFor(n).reduce((m, r) => { m[r] = (m[r] || 0) + 1; return m; }, {});
    const mixText = Object.entries(mix).map(([r, k]) => `${R(r).name}${k > 1 ? ` ${k}` : ''}`).join(' · ');
    return `<section class="cz hero">${art('cover')}
        <div class="cz-body"><p class="kicker">แฟ้มลับคดีปริศนา</p><h2 class="big">ฆาตกรนั่งอยู่ในวงนี้</h2>
        <p class="txt">ทุกคนมีการ์ดหลักฐานสีแดง 4 ใบกับอาวุธสีฟ้า 4 ใบวางหงายให้เห็น ฆาตกรแอบเลือกของตัวเองอย่างละใบ นักนิติวิทยาศาสตร์รู้คำตอบแต่พูดไม่ได้ ใบ้ได้ด้วยกระสุนบนแผ่นที่เกิดเหตุเท่านั้น</p></div>
      </section>
      <section class="cz pad">
        <div class="panel-head"><h2>ผู้เล่น</h2><span>${n} คน · ${MIN} ถึง ${MAX} คน เรียงตามที่นั่ง</span></div>
        <div class="edit-players">${rows}</div>
        <div class="row-btns"><button class="ghost" data-act="add"${n >= MAX ? ' disabled' : ''}>เพิ่มผู้เล่น</button></div>
        <p class="mix"><b>บทในวงนี้</b>${mixText}</p>
        <p class="note">4 ถึง 5 คนมีแค่นักนิติ ฆาตกร และผู้สืบสวน 6 คนขึ้นไปเพิ่มพยานกับผู้สมรู้ร่วมคิดให้เอง</p>
      </section>
      <section class="cz pad">
        <h2>ภาคเสริม</h2>
        <label class="switch"><input type="checkbox" data-opt="labtech"${S.opt.labtech ? ' checked' : ''}${n < 5 ? ' disabled' : ''}><span>ช่างเทคนิคแล็บ<small>ถามนักนิติได้ 1 ครั้งว่าการ์ดใบหนึ่งเกี่ยวกับคดีไหม · 5 คนขึ้นไป</small></span></label>
        <div class="talk-opt"><span>เวลาพูดคนละ</span>${[30, 45, 60].map((s) => `<button class="seg${S.opt.talk === s ? ' on' : ''}" data-talk="${s}" aria-pressed="${S.opt.talk === s}">${s} วิ</button>`).join('')}</div>
      </section>
      ${S.wins.good || S.wins.bad ? `<p class="score">ฝ่ายดีชนะ ${S.wins.good} คดี · ฝ่ายร้ายชนะ ${S.wins.bad} คดี</p>` : ''}
      ${btns('<button class="draw" data-act="start">แจกบทลับ</button>')}`;
  }

  function roleCard(i, extra) {
    const id = roleOf(i), r = R(id);
    return `<section class="cz role ${r.team}">${art(id)}
      <div class="cz-body"><span class="team">${r.team === 'bad' ? 'ฝ่ายร้าย' : 'ฝ่ายดี'}</span><p class="kicker">${esc(nameOf(i))} คุณคือ</p><h2 class="big">${r.name}</h2><p class="txt">${esc(r.goal)}</p>${extra || ''}</div></section>`;
  }
  function renderDeal() {
    const p = S.qi;
    if (!S.shown) {
      return `<section class="cz pass">${av(p)}<p class="kicker">แจกบทลับ · ${p + 1} จาก ${S.names.length}</p>
        <h2 class="big">ส่งมือถือให้ ${esc(nameOf(p))}</h2><p class="note">คนอื่นหันหน้าหนีก่อนนะ</p>
        <button class="draw" data-act="show">ฉันคือ ${esc(nameOf(p))} ดูบทลับ</button></section>`;
    }
    const extra = roleOf(p) === 'forensic' ? '<p class="secret">บทนี้เปิดตัวได้เลย พอแจกครบ คุณจะเป็นคนถือมือถือเครื่องนี้คุมเกม</p>' : '';
    return roleCard(p, extra) + btns(`<button class="draw" data-act="hide">${p + 1 < S.names.length ? 'ซ่อนแล้วส่งต่อ' : 'ซ่อน แจกครบแล้ว'}</button>`);
  }

  function cardHTML(kind, k, opts = {}) {
    const label = kind === 'ev' ? C.evidence[k] : C.weapons[k];
    const cls = `card ${kind}${opts.on ? ' on' : ''}${opts.sol ? ' sol' : ''}${opts.dim ? ' dim' : ''}`;
    const inner = `<i>${kind === 'ev' ? 'หลักฐาน' : 'อาวุธ'}</i><b>${esc(label)}</b>`;
    return opts.act ? `<button class="${cls}" data-${opts.act}="${kind}:${k}" aria-pressed="${!!opts.on}">${inner}</button>` : `<span class="${cls}">${inner}</span>`;
  }
  function spread(i, opts = {}) {
    const h = S.hands[i];
    const one = (kind, k) => cardHTML(kind, k, { act: opts.act, on: opts.sel && opts.sel(kind, k), sol: opts.sol && S.sol && S.sol.who === i && S.sol[kind] === k });
    return `<div class="spread"><div class="row">${h.ev.map((k) => one('ev', k)).join('')}</div><div class="row">${h.wp.map((k) => one('wp', k)).join('')}</div></div>`;
  }
  function seat(i, extra = '', opts = {}) {
    return `<div class="seat"><div class="seat-head">${av(i)}<b>${esc(nameOf(i))}</b>${extra}</div>${spread(i, opts)}</div>`;
  }
  function renderTable() {
    const f = S.forensic;
    return `<section class="cz pad reveal-f">${av(f)}<div><p class="kicker">นักนิติวิทยาศาสตร์ของคดีนี้</p><h2 class="big">${esc(nameOf(f))}</h2></div></section>
      <p class="note light">นี่คือการ์ดที่วางหงายหน้าแต่ละคน ทุกคนดูของตัวเองและของเพื่อนได้ ฆาตกรจะเลือกจากการ์ดของตัวเองตอนทุกคนหลับตา</p>
      <div class="seats">${players().map((i) => seat(i)).join('')}</div>
      ${btns(`<button class="draw" data-act="night">ให้ ${esc(nameOf(f))} ถือมือถือ เริ่มคืนเกิดเหตุ</button>`)}`;
  }

  function renderNight() {
    const st = nightSteps(), s = st[S.step];
    let body = '';
    if (s.pick) {
      const m = S.roles.indexOf('murderer');
      body = `<div class="secret-box"><p class="kicker">การ์ดของฆาตกร ${esc(nameOf(m))}</p>${spread(m, { act: 'pick', sel: (kind, k) => S.pick[kind] === k })}</div>`;
    }
    if (s.point) body = `<div class="secret-box"><p class="kicker">ชี้ไปที่สองคนนี้</p><p class="names">${shuffled(badTeam()).map((i) => esc(nameOf(i))).join(' และ ')}</p></div>`;
    const ready = !s.pick || (S.pick.ev != null && S.pick.wp != null);
    const last = S.step === st.length - 1;
    return `<section class="cz night">${S.step === 0 || s.say === 'ทุกคนลืมตาได้' ? art('night') : ''}<p class="kicker">คืนเกิดเหตุ · ขั้น ${S.step + 1} จาก ${st.length} · ${esc(nameOf(S.forensic))} อ่านออกเสียง</p>
        <h2 class="say">“${s.say}”</h2>${s.hint ? `<p class="note">${s.hint}</p>` : ''}${body}</section>
      ${btns(`<button class="draw" data-act="nightNext"${ready ? '' : ' disabled'}>${ready ? (last ? 'ไปวางกระสุน' : 'ถัดไป') : 'แตะการ์ดแดงและฟ้าให้ครบ'}</button>`)}`;
  }

  function tileHTML(t, ti, opts = {}) {
    const [title, list] = tileDef(t);
    const mark = opts.mark && (t.pick == null || opts.remark);
    const swap = opts.swap && t.kind === 'clue';
    return `<div class="tl ${t.kind}${opts.need && t.pick == null ? ' need' : ''}${opts.target === ti ? ' target' : ''}">
      <h3><span>${esc(title)}</span>${swap ? `<button class="mini" data-swap="${ti}">${opts.target === ti ? 'จะแทนแผ่นนี้' : 'แทนแผ่นนี้'}</button>` : ''}</h3>
      <div class="opts">${list.map((o, oi) => (mark
        ? `<button class="op${t.pick === oi ? ' on' : ''}" data-mark="${ti}:${oi}" aria-pressed="${t.pick === oi}">${t.pick === oi ? bullet : '<span class="slot"></span>'}${esc(o)}</button>`
        : `<span class="op${t.pick === oi ? ' on' : ''}">${t.pick === oi ? bullet : '<span class="slot"></span>'}${esc(o)}</span>`)).join('')}</div></div>`;
  }
  function peek() {
    return `<button class="peek" data-act="peek" aria-pressed="false"><span class="peek-off">แตะเพื่อดูคำตอบ ของนักนิติคนเดียว</span><span class="peek-on">ฆาตกร ${esc(nameOf(S.sol.who))} · ${esc(solText())}</span></button>`;
  }
  function renderClues() {
    const f = esc(nameOf(S.forensic));
    if (S.round === 1) {
      const all = S.tiles.every((t) => t.pick != null);
      return `<section class="cz pad"><p class="kicker">${f} วางกระสุน</p><h2>แผ่นละ 1 นัด บนคำที่ใกล้คำตอบที่สุด</h2>
          <p class="note">ทุกคนเห็นตอนคุณวางได้ แต่ห้ามพูดหรือทำท่าใบ้ แผ่นชมพูคือสาเหตุการตาย แผ่นเขียวคือสถานที่ แผ่นส้มคือเบาะแส</p>${peek()}</section>
        <div class="tiles">${S.tiles.map((t, ti) => tileHTML(t, ti, { mark: true, remark: true, need: true })).join('')}</div>
        ${btns(`<button class="draw" data-act="cluesDone"${all ? '' : ' disabled'}>${all ? 'วางครบ เริ่มรอบที่ 1' : 'วางให้ครบทั้ง 6 แผ่น'}</button>`)}`;
    }
    const nt = S.fresh == null ? null : { kind: 'clue', id: S.fresh, pick: S.freshPick == null ? null : S.freshPick };
    const ready = S.replaceAt != null && (nt == null || nt.pick != null);
    return `<section class="cz pad"><p class="kicker">${f} เปิดแผ่นใหม่ ก่อนรอบที่ ${S.round}</p><h2>เลือกแผ่นส้มที่จะเอาออก แล้ววางกระสุนบนแผ่นใหม่</h2>${peek()}</section>
      ${nt ? `<p class="sec">แผ่นที่เปิดใหม่</p><div class="tiles one">${tileHTML(nt, 'fresh', { mark: true, remark: true, need: true }).replace(/data-mark="fresh:/g, 'data-fmark="')}</div>` : '<p class="note light">แผ่นเบาะแสหมดกองแล้ว ข้ามได้เลย</p>'}
      <p class="sec">แผ่นบนโต๊ะ</p>
      <div class="tiles">${S.tiles.map((t, ti) => tileHTML(t, ti, { swap: nt != null, target: S.replaceAt })).join('')}</div>
      ${btns(`<button class="draw" data-act="swapDone"${ready || nt == null ? '' : ' disabled'}>${ready || nt == null ? `เริ่มรอบที่ ${S.round}` : S.replaceAt == null ? 'เลือกแผ่นที่จะแทนก่อน' : 'วางกระสุนบนแผ่นใหม่'}</button>`)}`;
  }

  function renderPlay() {
    const order = seatOrder();
    const done = S.talk >= order.length;
    const cur = done ? null : order[S.talk];
    const nBadge = S.badges.filter(Boolean).length;
    const talk = done
      ? `<div class="talk done"><p><b>ทุกคนพูดครบรอบแล้ว</b> จะไขคดีก่อนก็ได้ หรือไปรอบต่อไป</p></div>`
      : `<div class="talk">${av(cur)}<div class="talk-mid"><p class="kicker">ตาพูด ${S.talk + 1} จาก ${order.length}</p><b>${esc(nameOf(cur))}</b><div class="bar"><span id="clockBar"></span></div></div><span class="clock" id="clock">0:${S.opt.talk}</span></div>
         <div class="row-btns"><button class="ghost grow" id="talkGo" data-act="talk">เริ่มจับเวลา</button><button class="ghost" data-act="skip">ข้าม</button></div>`;
    const seats = players().map((i) => seat(i, `<span class="badge${S.badges[i] ? '' : ' used'}">${S.badges[i] ? 'มีตรา' : 'ใช้ตราแล้ว'}</span>`)).join('');
    const tries = S.tries.length ? `<div class="tries">${S.tries.map((t) => `<p>${esc(nameOf(t.by))} ไข ${esc(nameOf(t.who))} · ${esc(C.evidence[t.ev])} + ${esc(C.weapons[t.wp])} <b>ไม่ใช่</b></p>`).join('')}</div>` : '';
    const lab = has('labtech') && !S.lab.used ? '<button class="ghost" data-act="lab">ช่างแล็บถาม</button>' : '';
    return `<section class="round-bar"><b>รอบ ${S.round} จาก ${ROUNDS}</b><span>นักนิติ ${esc(nameOf(S.forensic))} · ตราตำรวจเหลือ ${nBadge}</span></section>
      <section class="cz pad">${talk}<p class="note">พูดไล่จากคนทางซ้ายของนักนิติ บอกว่าคิดว่าเป็นการ์ดใบไหนเพราะอะไร นักนิติห้ามพูด</p></section>
      <div class="tiles">${S.tiles.map((t, ti) => tileHTML(t, ti)).join('')}</div>
      ${tries}
      <p class="sec">การ์ดหน้าแต่ละคน</p>
      <div class="seats">${seats}</div>
      ${btns(`${lab}<button class="shuffle" data-act="endRound">${S.round < ROUNDS ? 'ไปรอบต่อไป' : 'ปิดคดี'}</button><button class="draw" data-act="accuse"${nBadge ? '' : ' disabled'}>ไขคดี</button>`)}
      <div class="sheet" id="acc" hidden></div>`;
  }
  function accuseHTML() {
    const a = S.acc;
    const by = players().filter((i) => S.badges[i]);
    let h = `<h3>ใครยื่นตราตำรวจ</h3><div class="pick-row">${by.map((i) => `<button class="who${a.by === i ? ' on' : ''}" data-by="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>`;
    if (a.by != null) h += `<h3>คิดว่าใครคือฆาตกร</h3><div class="pick-row">${players().filter((i) => i !== a.by).map((i) => `<button class="who${a.who === i ? ' on' : ''}" data-who="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div>`;
    if (a.who != null) h += `<h3>แดง 1 ใบ ฟ้า 1 ใบของ ${esc(nameOf(a.who))}</h3>${spread(a.who, { act: 'acc', sel: (kind, k) => a[kind] === k })}`;
    const ok = a.by != null && a.who != null && a.ev != null && a.wp != null;
    return `<div class="sheet-box"><div class="sheet-head"><h2>ไขคดี</h2><button class="icon-btn" data-act="closeAcc" aria-label="ปิด"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>
      <p class="note">แต่ละคนมีตราตำรวจใบเดียว ต้องถูกทั้งคน หลักฐาน และอาวุธ ถ้าผิดใบเดียว นักนิติตอบว่าไม่ใช่</p>${h}
      <div class="row-btns end"><span></span><button class="draw small" data-act="confirmAcc"${ok ? '' : ' disabled'}>ยื่นตรา ให้นักนิติตอบ</button></div></div>`;
  }
  function drawAcc() { const s = $('acc'); s.innerHTML = accuseHTML(); s.hidden = false; }

  function renderLab() {
    const L = S.lab;
    const t = has('labtech') ? S.roles.indexOf('labtech') : -1;
    const steps = ['ทุกคนหลับตา ก้มหน้าลง', 'ช่างเทคนิคแล็บ ลืมตา แล้วชี้การ์ด 1 ใบ', 'ช่างเทคนิคแล็บ หลับตา', 'ทุกคนลืมตาได้'];
    let body = '';
    if (L.step === 1) {
      body = `<p class="note">แตะการ์ดใบที่ช่างแล็บชี้ จะเป็นของใครก็ได้</p><div class="seats compact">${players().filter((i) => i !== t).map((i) => seat(i, '', { act: 'lab', sel: (kind, k) => L.card && L.card[0] === kind && L.card[1] === k && L.card[2] === i })).join('')}</div>`;
      if (L.card) {
        const [kind, k, who] = L.card;
        const yes = S.sol.who === who && S.sol[kind] === k;
        body += `<div class="secret-box answer ${yes ? 'yes' : 'no'}"><p class="kicker">ตอบด้วยการพยักหน้าหรือส่ายหน้า</p><p class="names">${yes ? 'เกี่ยวกับคดี' : 'ไม่เกี่ยว'}</p></div>`;
      }
    }
    const ready = L.step !== 1 || L.card;
    return `<section class="cz night"><p class="kicker">ช่างแล็บถาม · ${esc(nameOf(S.forensic))} อ่านออกเสียง</p><h2 class="say">“${steps[L.step]}”</h2>${body}</section>
      ${btns(`<button class="draw" data-act="labNext"${ready ? '' : ' disabled'}>${L.step === 3 ? 'กลับไปเล่นต่อ' : ready ? 'ถัดไป' : 'แตะการ์ดที่ช่างแล็บชี้'}</button>`)}`;
  }

  function renderHunt() {
    const m = S.sol.who;
    const opts = players().filter((i) => R(roleOf(i)).team !== 'bad');
    const acc = badTeam().find((i) => i !== m);
    return `<section class="cz role bad">${art('caught')}
        <div class="cz-body"><p class="kicker">${esc(nameOf(S.catcher))} ไขคดีถูก</p><h2 class="big">${esc(nameOf(m))} คือฆาตกร</h2>
        <p class="txt">คำตอบคือ ${esc(solText())} แต่ยังไม่จบ ฆาตกรเลือกปิดปากได้ 1 คน ถ้าคนนั้นคือพยาน ฝ่ายร้ายพลิกชนะ${acc != null ? ` ผู้สมรู้ร่วมคิด ${esc(nameOf(acc))} เปิดตัวแล้วช่วยกันคิดได้` : ''}</p>
        <p class="ask">ให้ ${esc(nameOf(m))} เลือกคนที่คิดว่าเป็นพยาน</p>
        <div class="pick-row">${opts.map((i) => `<button class="who" data-wit="${i}">${av(i)}${esc(nameOf(i))}</button>`).join('')}</div></div>
      </section>`;
  }

  function renderEnd() {
    const r = S.result, good = r.team === 'good';
    const reveal = S.names.map((_, i) => `<div class="rv ${R(roleOf(i)).team}">${av(i)}<b>${esc(nameOf(i))}</b><span>${R(roleOf(i)).name}</span></div>`).join('');
    return `<section class="cz role ${good ? 'good' : 'bad'}">${art(good ? 'good' : 'bad')}
        <div class="cz-body"><span class="team">ปิดคดี</span><h2 class="big">${good ? 'ฝ่ายดีชนะ' : 'ฝ่ายร้ายชนะ'}</h2><p class="txt">${esc(r.why)}</p>
        <p class="secret">ฆาตกร ${esc(nameOf(S.sol.who))} · ${esc(solText())}</p></div>
      </section>
      <section class="cz pad"><h2>บทของทุกคน</h2><div class="reveal">${reveal}</div>
      <p class="score">ฝ่ายดีชนะ ${S.wins.good} คดี · ฝ่ายร้ายชนะ ${S.wins.bad} คดี</p></section>
      ${btns('<button class="shuffle" data-act="setup">แก้ชื่อวง</button><button class="draw" data-act="again">คดีใหม่ วงเดิม</button>')}`;
  }

  // ---------- events ----------
  function onClick(e) {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.del != null) { if (S.names.length > MIN) { S.names.splice(+d.del, 1); save(); render(); } return; }
    if (d.talk != null && !d.act) { S.opt.talk = +d.talk; save(); render(); return; }
    if (d.pick) { const [kind, k] = d.pick.split(':'); S.pick[kind] = +k; save(); render(); return; }
    if (d.mark) { const [ti, oi] = d.mark.split(':').map(Number); S.tiles[ti].pick = oi; save(); render(); return; }
    if (d.fmark != null) { S.freshPick = +d.fmark; save(); render(); return; }
    if (d.swap != null) { S.replaceAt = +d.swap; save(); render(); return; }
    if (d.by != null) { S.acc = { by: +d.by, who: null, ev: null, wp: null }; drawAcc(); return; }
    if (d.who != null) { S.acc.who = +d.who; S.acc.ev = null; S.acc.wp = null; drawAcc(); return; }
    if (d.acc) { const [kind, k] = d.acc.split(':'); S.acc[kind] = +k; drawAcc(); return; }
    if (d.lab) {
      const [kind, k] = d.lab.split(':');
      const who = S.hands.findIndex((h) => h && h[kind].includes(+k));
      S.lab.card = [kind, +k, who]; save(); render(); return;
    }
    if (d.wit != null) {
      const w = +d.wit;
      if (roleOf(w) === 'witness') finish('bad', `ฝ่ายร้ายปิดปาก ${nameOf(w)} ได้ถูกตัว พยานหายไป คดีพลิก`);
      else finish('good', `${nameOf(S.catcher)} ไขคดีถูก และฝ่ายร้ายเดาพยานผิด พยานตัวจริงคือ ${nameOf(S.roles.indexOf('witness'))}`);
      return;
    }
    switch (d.act) {
      case 'add': if (S.names.length < MAX) { S.names.push(`เพื่อน ${S.names.length + 1}`); save(); render(); const inp = $(`cn${S.names.length - 1}`); if (inp) { inp.focus(); inp.select(); } } break;
      case 'start': case 'again': startCase(); break;
      case 'show': S.shown = true; save(); render(); break;
      case 'hide': S.shown = false; S.qi += 1; if (S.qi >= S.names.length) S.phase = 'table'; save(); render(); break;
      case 'night': S.phase = 'night'; S.step = 0; save(); render(); break;
      case 'nightNext': {
        const st = nightSteps();
        if (st[S.step].pick) S.sol = { who: S.roles.indexOf('murderer'), ev: S.pick.ev, wp: S.pick.wp };
        if (S.step < st.length - 1) S.step += 1; else S.phase = 'clues';
        save(); render(); break;
      }
      case 'peek': b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') === 'true' ? 'false' : 'true'); break;
      case 'cluesDone': S.phase = 'play'; S.talk = 0; S.timed = false; save(); render(); toast('รอบที่ 1 เริ่ม ผลัดกันพูดได้เลย'); break;
      case 'swapDone':
        if (S.fresh != null && S.replaceAt != null) S.tiles[S.replaceAt] = { kind: 'clue', id: S.fresh, pick: S.freshPick };
        S.fresh = null; S.freshPick = null; S.replaceAt = null; S.phase = 'play'; S.talk = 0; S.timed = false;
        save(); render(); toast(`รอบที่ ${S.round} เริ่ม`); break;
      case 'talk':
        if (S.timed) { stopTimer(); S.talk += 1; S.timed = false; left = 0; save(); render(); }
        else { S.timed = true; startTimer(); }
        break;
      case 'skip': stopTimer(); S.talk += 1; S.timed = false; left = 0; save(); render(); break;
      case 'endRound': endRound(); break;
      case 'lab': stopTimer(); S.lab = { used: false, card: null, step: 0 }; S.phase = 'lab'; save(); render(); break;
      case 'labNext':
        if (S.lab.step < 3) S.lab.step += 1; else { S.lab.used = true; S.phase = 'play'; }
        save(); render(); break;
      case 'accuse': S.acc = { by: null, who: null, ev: null, wp: null }; drawAcc(); break;
      case 'closeAcc': $('acc').hidden = true; break;
      case 'confirmAcc': {
        const a = S.acc; S.badges[a.by] = false;
        if (a.who === S.sol.who && a.ev === S.sol.ev && a.wp === S.sol.wp) { caught(a.by); break; }
        S.tries.push(a); save(); render(); toast(`นักนิติตอบว่า ไม่ใช่ · ${nameOf(a.by)} ใช้ตราไปแล้ว`);
        if (!S.badges.some(Boolean)) finish('bad', 'ตราตำรวจหมดทุกใบแล้ว ไม่มีใครไขคดีถูก ฆาตกรลอยนวล');
        break;
      }
      case 'setup': stopTimer(); S.phase = 'setup'; save(); render(); break;
      default: break;
    }
  }

  function start(hot) {
    S = (hot && hot.S && hot.S.v === 2) ? hot.S : (load() || fresh());
    S.shown = false; S.timed = false;   // never reopen a secret screen or a stale timer after a reload
    if (window.claude && window.claude.hot && window.claude.hot.snapshot) window.claude.hot.snapshot(() => ({ S }));
    app.addEventListener('click', onClick);
    app.addEventListener('input', (e) => { const i = e.target.dataset.name; if (i != null) { S.names[+i] = e.target.value.trim().slice(0, 16); save(); } });
    app.addEventListener('change', (e) => { const o = e.target.dataset.opt; if (o) { S.opt[o] = e.target.checked; save(); render(); } });
    $('openHelp').addEventListener('click', () => { $('help').hidden = false; });
    ['closeHelp', 'doneHelp'].forEach((id) => $(id).addEventListener('click', () => { $('help').hidden = true; }));
    $('help').addEventListener('click', (e) => { if (e.target === $('help')) $('help').hidden = true; });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('help').hidden = true; const a = $('acc'); if (a) a.hidden = true; } });
    render();
  }
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start); else start(hot && hot.data ? hot.data : {});
}
