#!/usr/bin/env node
/* Bot playtest for the online แฟ้มคดี browser UI (case-online.html + assets/case-online.js).

   Every phone is its own JSDOM window with its own localStorage. PeerJS and the QR
   library are faked: one in-process registry of peers shared by all windows, data
   delivered asynchronously after a JSON round trip, on one virtual clock that also
   drives every window's setTimeout / setInterval / Date.now / performance.now.
   Bots play by clicking the rendered buttons. After every step each phone is checked
   for uncaught errors, the right screen, the right buttons and secrecy (DOM and the
   raw messages it received).

       node tests/ui.js            full run, exit 0 when every check passes
       node tests/ui.js --verbose  print each step

   Needs jsdom; by default from /tmp/jt/node_modules (override with JSDOM_PATH). */
'use strict';
const fs = require('fs'), path = require('path');
const { JSDOM, VirtualConsole } = require(process.env.JSDOM_PATH || '/tmp/jt/node_modules/jsdom');
const ROOT = path.join(__dirname, '..');
const VERBOSE = process.argv.includes('--verbose');
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// the page without its <script> tags (the CDN ones are replaced by fakes, ours are run by hand)
const HTML = read('case-online.html').replace(/<script\b[^>]*>[\s\S]*?<\/script>/g, '');
const SCRIPTS = ['assets/case-data.js', 'assets/case-art.js', 'assets/case-core.js', 'assets/case-net.js', 'assets/case-online.js'].map((f) => ({ f, src: read(f) }));
const CASE = (() => { const w = {}; new Function('window', read('assets/case-data.js'))(w); return w.CASE; })();
const NIGHT = ['close', 'bad-open', 'bad-close', 'wit-open', 'wit-close', 'open'];
const team = (r) => (r && CASE.roles[r] ? CASE.roles[r].team : null);
const nightSteps = (S) => NIGHT.filter((s) => !s.startsWith('wit') || S.roles.includes('witness'));
const order = (S) => { const n = S.seats.length; return Array.from({ length: n - 1 }, (_, k) => (S.forensic + 1 + k) % n); };
// Thai names, one with characters that need escaping, none a prefix of another
const NAMES = ['แบม', 'ต้นข้าว', 'ฝนพรำ', 'เจ้านาย', 'บอสใหญ่', 'มายด์', 'ปอปั้น', 'นิวเวฟ', 'กิ๊ฟซี่', `โอ๊ต"&'`, 'ออมสิน', 'ภูมิใจ', 'น้ำหวาน', 'เอิร์ธ', 'แป้งร่ำ'];

function mulberry32(a) {
  a >>>= 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const R = mulberry32(20261230);   // the harness's own choices and network latency

// ---------- failures ----------
const FAIL = new Map();
let STEP = '';
function fail(kind, detail) {
  const f = FAIL.get(kind) || { n: 0, first: [] };
  f.n += 1; if (f.first.length < 3) f.first.push(`[${STEP}] ${detail}`);
  FAIL.set(kind, f);
}
let CHECKS = 0;
function expect(cond, kind, detail) { CHECKS += 1; if (!cond) fail(kind, detail); return !!cond; }
const NOTE = [];
const ERRS = new Map();
// error replies a careful player can still cause: a second tap on a turn that already moved on
const EXPECTED_ERR = new Set(['ข้ามไปแล้ว', 'ขั้นนี้ผ่านไปแล้ว']);
// ...and what the same race answers on the last turn or to a speaker whose turn just ended
const RACE_ERR = new Set(['พูดครบแล้ว', 'ยังไม่ถึงตาคุณ']);
let RACE = false;

// ---------- one virtual clock for every window ----------
class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  peek() { return this.a[0]; }
  less(i, j) { const x = this.a[i], y = this.a[j]; return x.time < y.time || (x.time === y.time && x.seq < y.seq); }
  push(e) { const a = this.a; a.push(e); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && this.less(l, m)) m = l; if (r < a.length && this.less(r, m)) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
    return top;
  }
}
const T0 = 1767052800000;
const CLOCK = { now: T0, seq: 0, q: new Heap(), live: new Map() };
function at(ms, fn, owner, every) {
  const id = ++CLOCK.seq;
  const e = { id, seq: id, time: CLOCK.now + Math.max(0, Number(ms) || 0), fn, owner, every };
  CLOCK.q.push(e); CLOCK.live.set(id, e); return id;
}
function cancel(id) { CLOCK.live.delete(id); }
const tick = () => new Promise((r) => setImmediate(r));   // lets jsdom's microtasks (MutationObserver) run
async function advance(ms) {
  const end = CLOCK.now + ms;
  while (CLOCK.q.size && CLOCK.q.peek().time <= end) {
    const e = CLOCK.q.pop();
    if (CLOCK.live.get(e.id) !== e) continue;
    if (e.owner && e.owner.dead) { CLOCK.live.delete(e.id); continue; }
    CLOCK.now = e.time;
    if (e.every != null) { const n = { ...e, seq: ++CLOCK.seq, time: e.time + Math.max(1, e.every) }; CLOCK.live.set(e.id, n); CLOCK.q.push(n); } else CLOCK.live.delete(e.id);
    try { e.fn(); } catch (err) { if (e.owner) e.owner.errors.push(`uncaught in timer: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`); else throw err; }
    await tick();
  }
  CLOCK.now = end; await tick();
}
const settle = (ms = 400) => advance(ms);
const lat = () => 2 + Math.floor(R() * 25);

// ---------- fake PeerJS: one registry shared by every window ----------
const REG = new Map();   // peer id -> FakePeer (a zombie is a reloaded page the server still remembers)
let autoId = 0, allConns = [];
class Emitter {
  constructor(phone) { this.phone = phone; this.hs = {}; }
  on(ev, fn) { (this.hs[ev] = this.hs[ev] || []).push(fn); return this; }
  off(ev, fn) { this.hs[ev] = (this.hs[ev] || []).filter((f) => f !== fn); }
  emit(ev, ...a) {
    if (this.phone.dead) return;
    for (const fn of (this.hs[ev] || []).slice()) {
      try { fn(...a); } catch (err) { this.phone.errors.push(`uncaught in ${ev} handler: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`); }
    }
  }
}
class FakeConn extends Emitter {
  constructor(peer, remoteId, opts) {
    super(peer.phone); this.p = peer; this.peer = remoteId; this.opts = opts || {}; this.open = false; this.closed = false;
    this.other = null; this.broken = false; this.lastDeliver = 0; this.label = 'dc'; this.serialization = (opts && opts.serialization) || 'json';
    allConns.push(this);
  }
  send(obj) {
    if (!this.open) { at(0, () => this.emit('error', { type: 'not-open-yet', message: 'Connection is not open.' }), this.phone); return; }
    const data = JSON.parse(JSON.stringify(obj));
    const o = this.other; if (this.broken || !o) return;   // a link that died without telling this side
    const t = Math.max(this.lastDeliver, CLOCK.now + lat()); this.lastDeliver = t;
    at(t - CLOCK.now, () => { if (o.closed || o.broken) return; o.deliver(data); }, o.phone);
  }
  deliver(data) {
    const ph = this.phone;
    if (ph.kind === 'client') { ph.recv.push(data); checkRaw(ph, data); }
    const t0 = process.hrtime.bigint();
    this.emit('data', data);
    if (ph.kind === 'client' && data && data.t === 'view') ph.handleNs.push([Number(process.hrtime.bigint() - t0), data.v.phase, !!ph.d.querySelector('#app .sheet')]);
  }
  close() {
    if (this.closed) return;
    if (this.open && this.phone.kind === 'client' && !this.phone.dead) this.phone.selfCloses = (this.phone.selfCloses || 0) + 1;
    this.closed = true; this.open = false;
    at(0, () => this.emit('close'), this.phone);
    const o = this.other;
    if (o && !o.closed && !this.broken) {
      const t = Math.max(this.lastDeliver, CLOCK.now + lat());
      at(t - CLOCK.now, () => { if (o.closed) return; o.closed = true; o.open = false; o.emit('close'); }, o.phone);
    }
  }
}
function makePeerClass(phone) {
  return class Peer extends Emitter {
    constructor(a, b) {
      super(phone);
      const want = typeof a === 'string' ? a : null;
      this.opts = (want ? b : a) || {};
      this.id = want || `auto-${phone.label}-${++autoId}`;
      this.destroyed = false; this.disconnected = false; this.conns = [];
      phone.peers.push(this);
      at(lat(), () => {
        if (this.destroyed) return;
        const cur = REG.get(this.id);
        if (cur && cur !== this) { this.emit('error', { type: 'unavailable-id', message: `ID "${this.id}" is taken` }); this.destroy(); return; }
        REG.set(this.id, this); this.emit('open', this.id);
      }, phone);
    }
    connect(id, opts) {
      const local = new FakeConn(this, id, opts); this.conns.push(local);
      at(lat(), () => {
        if (this.destroyed || local.closed) return;
        const target = REG.get(id);
        if (!target || target.destroyed) { this.emit('error', { type: 'peer-unavailable', message: `Could not connect to peer ${id}` }); return; }
        if (target.zombie || target.disconnected) return;   // the offer goes nowhere: the connection just never opens
        const remote = new FakeConn(target, this.id, opts); target.conns.push(remote);
        local.other = remote; remote.other = local;
        target.emit('connection', remote);
        at(lat(), () => {
          if (local.closed || remote.closed) return;
          local.open = remote.open = true; remote.emit('open'); local.emit('open');
        }, null);
      }, phone);
      return local;
    }
    destroy() {
      if (this.destroyed) return;
      this.destroyed = true; this.disconnected = true;
      if (REG.get(this.id) === this) REG.delete(this.id);
      for (const c of this.conns) c.close();
    }
    disconnect() { if (this.disconnected) return; this.disconnected = true; at(0, () => this.emit('disconnected', this.id), phone); }
    reconnect() { if (this.destroyed) throw new Error('destroyed'); this.disconnected = false; at(lat(), () => this.emit('open', this.id), phone); }
  };
}
function qrStub() {
  return function qrcode() {
    let d = ''; return { addData(s) { d = s; }, make() {}, createSvgTag() { return `<svg data-qr="${String(d).replace(/"/g, '&quot;')}"></svg>`; } };
  };
}

// ---------- phones ----------
const PHONES = [];
function makePhone(label, url, storage, kind) {
  const ph = { label, url, kind, errors: [], errSeen: 0, recv: [], handleNs: [], toasts: [], scrolls: [], peers: [], dead: false, seat: null, confirms: [], firstViewToasts: null };
  const vc = new VirtualConsole();
  vc.on('jsdomError', (e) => ph.errors.push(`jsdomError: ${e && e.message}${e && e.detail ? ' ' + String(e.detail).split('\n')[0] : ''}`));
  vc.on('error', (...a) => ph.errors.push(`console.error: ${a.map(String).join(' ')}`));
  const dom = new JSDOM(HTML, { url, runScripts: 'outside-only', virtualConsole: vc });
  const w = dom.window;
  ph.dom = dom; ph.w = w; ph.d = w.document;
  if (storage) for (const [k, v] of Object.entries(storage)) w.localStorage.setItem(k, v);
  w.setTimeout = (fn, ms, ...x) => at(ms, () => fn(...x), ph);
  w.setInterval = (fn, ms, ...x) => at(ms, () => fn(...x), ph, Number(ms) || 1);
  w.clearTimeout = w.clearInterval = (id) => { if (id != null) cancel(id); };
  w.Date.now = () => CLOCK.now;
  Object.defineProperty(w.performance, 'now', { value: () => CLOCK.now - T0, configurable: true });
  w.scrollTo = () => ph.scrolls.push(STEP);
  w.confirm = (m) => { ph.confirms.push(m); return ph.confirmAnswer !== false; };
  w.prompt = (m, def) => (ph.promptAnswer != null ? ph.promptAnswer : def);
  w.Math.random = mulberry32(label.split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 7) >>> 0);
  w.Peer = makePeerClass(ph);
  w.qrcode = qrStub();
  w.addEventListener('error', (ev) => ph.errors.push(`window error: ${ev.message}`));
  // count every toast the page shows
  const toast = w.document.getElementById('toast');
  const desc = Object.getOwnPropertyDescriptor(w.Node.prototype, 'textContent');
  Object.defineProperty(toast, 'textContent', { get() { return desc.get.call(this); }, set(v) { ph.toasts.push({ at: STEP, text: String(v), rev: ph.lastView ? ph.lastView.rev : null }); desc.set.call(this, v); }, configurable: true });
  for (const s of SCRIPTS) {
    try { w.eval(`${s.src}\n//# sourceURL=${s.f}`); } catch (err) { ph.errors.push(`script ${s.f}: ${err && err.stack ? err.stack.split('\n').slice(0, 3).join(' | ') : err}`); }
  }
  PHONES.push(ph);
  return ph;
}
const q = (ph, sel) => ph.d.querySelector(sel);
const qa = (ph, sel) => [...ph.d.querySelectorAll(sel)];
const appText = (ph) => ph.d.getElementById('app').textContent;
function visibleText(ph) {
  const t = ph.d.getElementById('toast');
  return appText(ph) + (t.classList.contains('show') ? ' ' + t.textContent : '') + ' ' + ph.d.getElementById('phaseTag').textContent;
}
function kill(ph) {   // the tab is closed or reloaded: timers stop, its links die
  ph.dead = true;
  for (const p of ph.peers) {
    if (p.destroyed) continue;
    p.destroyed = true; p.disconnected = true;
    for (const c of p.conns) {
      c.closed = true; c.open = false;
      const o = c.other; if (o && !o.closed) at(1500, () => { if (o.closed) return; o.closed = true; o.open = false; o.emit('close'); }, o.phone);
    }
    if (REG.get(p.id) === p) { p.zombie = true; at(6000, () => { if (REG.get(p.id) === p) REG.delete(p.id); }, null); }
  }
  try { ph.w.close(); } catch (e) { /* fine */ }
}
function storageOf(ph) { const o = {}; const ls = ph.w.localStorage; for (let i = 0; i < ls.length; i++) { const k = ls.key(i); o[k] = ls.getItem(k); } return o; }
function openConn(ph) { for (const p of ph.peers) for (const c of p.conns) if (c.open && !c.closed) return c; return null; }

// ---------- clicks ----------
async function click(ph, sel, what, o = {}) {
  const el = typeof sel === 'string' ? q(ph, sel) : sel;
  if (!el) { fail('missing button', `${ph.label}: ${what || sel}`); return false; }
  if (el.disabled) { fail('button disabled', `${ph.label}: ${what || sel}`); return false; }
  const tb = room && room.host && !room.host.dead ? truth() : null, before = tb ? tb.rev : null;
  if (VERBOSE) console.log(`  ${ph.label} taps ${what || sel}`);
  el.click();
  await settle(o.wait || 400);
  if (o.rev && before != null) expect(truth().rev > before, 'tap did nothing', `${ph.label}: ${what || sel} did not change the game`);
  return true;
}
async function typeAndPress(ph, name, btn) {
  const nm = q(ph, '#nm'); if (!nm) { fail('missing input', `${ph.label}: name box`); return; }
  nm.value = name;
  await click(ph, `[data-ui="${btn}"]`, btn);
}

// ---------- the room and the truth ----------
let room = null;
function truth() { const s = room && room.host && room.host.w.localStorage.getItem('dudedeum.online.host'); const o = s ? JSON.parse(s) : null; return o ? o.S : null; }
const lastStart = (log) => { let id = 0; for (const e of log || []) if (e.kind === 'start') id = e.id; return id; };
function phoneOf(seat) { if (seat === 0) return room.host; return room.phones.find((p) => !p.dead && p.seat === seat && p.kind === 'client' && !p.unseated); }
const solText = (s) => `${CASE.evidence[s.ev]} + ${CASE.weapons[s.wp]}`;

// what a role may know at a point of the game
function perms(role, phase, step) {
  const ni = phase === 'night' ? NIGHT.indexOf(step) : 99;
  const pub = phase === 'end', hunt = phase === 'hunt';
  const bad = role === 'murderer' || role === 'accomplice';
  return {
    sol: pub || role === 'forensic' || (bad && ni >= 2),
    murderer: pub || hunt || role === 'forensic' || role === 'murderer' || (role === 'accomplice' && ni >= 1),
    badTeam: pub || hunt || role === 'forensic' || (bad && ni >= 1) || (role === 'witness' && ni >= 3),
    pick: (role === 'forensic' || role === 'murderer') && phase === 'night',
    lab: pub || role === 'forensic' || role === 'labtech',
  };
}
const VIEW_KEYS = new Set(['v', 'rev', 'phase', 'me', 'host', 'opt', 'wins', 'seats', 'log', 'role', 'forensic', 'hands', 'tiles', 'round', 'badges', 'tries', 'order', 'talk', 'labUsed', 'hasLab', 'hasWitness', 'hasAcc', 'step', 'stepN', 'steps', 'picked', 'fresh', 'freshPick', 'replaceAt', 'secret', 'catcher', 'caught', 'badTeam', 'result', 'roles', 'sol', 'lab']);
const MSG_KEYS = { view: ['t', 'v'], welcome: ['t', 'seat'], started: ['t', 'free'], err: ['t', 'm'], denied: ['t', 'why'], full: ['t'], kicked: ['t'], replaced: ['t'], pong: ['t'] };

// every raw message a client phone receives
function checkRaw(ph, m) {
  if (!m || typeof m !== 'object' || !MSG_KEYS[m.t]) { fail('raw: unknown message', `${ph.label}: ${JSON.stringify(m).slice(0, 80)}`); return; }
  for (const k of Object.keys(m)) if (!MSG_KEYS[m.t].includes(k)) fail('raw: extra field', `${ph.label}: ${m.t}.${k}`);
  if (m.t === 'welcome') { ph.seat = m.seat; ph.unseated = false; }
  if (m.t === 'started') { ph.unseated = true; for (const f of m.free || []) for (const k of Object.keys(f)) if (!['seat', 'name'].includes(k)) fail('raw: started leaks', `${ph.label}: free.${k}`); }
  if (m.t === 'err') { ph.errs = (ph.errs || 0) + 1; ERRS.set(m.m, (ERRS.get(m.m) || 0) + 1); if (!EXPECTED_ERR.has(m.m) && !(RACE && RACE_ERR.has(m.m))) fail('unexpected error reply', `${ph.label}: ${m.m}`); }
  if (m.t !== 'view') return;
  const v = m.v;
  if (ph.lastView == null) ph.firstViewAt = ph.toasts.length;
  ph.lastView = v;
  for (const k of Object.keys(v)) if (!VIEW_KEYS.has(k)) fail('raw: unknown view field', `${ph.label}: ${k}`);
  for (const s of v.seats || []) for (const k of Object.keys(s)) if (!['name', 'on'].includes(k)) fail('raw: seat leaks', `${ph.label}: seats[].${k}`);
  if (v.phase === 'lobby') { for (const k of ['role', 'secret', 'hands', 'roles', 'sol']) if (k in v) fail('raw: lobby leaks', `${ph.label}: ${k}`); return; }
  const P = perms(v.role, v.phase, v.step), s = v.secret || {};
  if (v.phase !== 'end') for (const k of ['roles', 'sol', 'result', 'lab']) if (k in v) fail('raw: end-only field early', `${ph.label} (${v.role}, ${v.phase}): ${k}`);
  if (!['hunt', 'end'].includes(v.phase)) for (const k of ['badTeam', 'caught', 'catcher']) if (k in v) fail('raw: hunt field early', `${ph.label}: ${k}`);
  if ('sol' in s && !P.sol) fail('raw: solution leaked', `${ph.label} (${v.role}, ${v.phase}/${v.step})`);
  if ('murderer' in s && v.role !== 'forensic') fail('raw: murderer leaked', `${ph.label} (${v.role})`);
  if ('bad' in s && !(v.role === 'forensic' || (v.role === 'witness' && P.badTeam))) fail('raw: bad team leaked', `${ph.label} (${v.role}, ${v.phase}/${v.step})`);
  if ('pick' in s && !P.pick) fail('raw: murderer pick leaked', `${ph.label} (${v.role}, ${v.phase})`);
  if ('partner' in s && !((v.role === 'murderer' || v.role === 'accomplice') && P.badTeam)) fail('raw: partner leaked', `${ph.label} (${v.role}, ${v.phase}/${v.step})`);
  if ('lab' in s && !(v.role === 'forensic' || v.role === 'labtech')) fail('raw: lab answer leaked', `${ph.label} (${v.role})`);
  if (!room || !room.host || room.host.dead || !truth()) return;
  // the role in the view is this seat's real role (same case only)
  const S = truth();
  if (S.phase !== 'lobby' && S.roles && lastStart(v.log) === lastStart(S.log) && v.me >= 0) {
    if (v.role !== S.roles[v.me]) fail('raw: wrong role', `${ph.label}: view says ${v.role}, seat ${v.me} is ${S.roles[v.me]}`);
    if ('sol' in s && S.sol && JSON.stringify(s.sol) !== JSON.stringify(S.sol)) fail('raw: wrong solution', ph.label);
    if ('lab' in s && v.role === 'labtech' && s.lab.by !== v.me) fail('raw: other lab answer', ph.label);
  }
}

// ---------- checks on every phone after every step ----------
const phaseTagFor = (S) => (S.phase === 'lobby' ? `ห้อง ${room.code}` : S.phase === 'end' ? 'ปิดคดี' : `รอบ ${S.round} จาก 3`);
function readTiles(ph, sel = '.tiles:not(.one) .tl') {
  return qa(ph, sel).map((tl) => { const ops = [...tl.querySelectorAll('.op')]; const i = ops.findIndex((o) => o.classList.contains('on')); return i < 0 ? null : i; });
}
function checkPhone(ph, S, synced) {
  if (ph.errors.length > ph.errSeen) { for (const e of ph.errors.slice(ph.errSeen)) fail('uncaught error', `${ph.label}: ${e}`); ph.errSeen = ph.errors.length; }
  const seat = ph.kind === 'host' ? 0 : ph.seat;
  if (seat == null || ph.unseated) return;
  const app = q(ph, '#app');
  // broken text: replacement characters, undefined/null/NaN, unescaped markup, Thai marks without a base
  const txt = appText(ph);
  if (/\uFFFD|undefined|\bNaN\b|\[object /.test(txt)) fail('broken text', `${ph.label}: ${txt.match(/.{0,20}(\uFFFD|undefined|NaN|\[object ).{0,20}/)[0]}`);
  if (/(^|[\s"'(:·])[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(txt)) fail('broken Thai', `${ph.label}: a Thai mark with no letter before it`);
  if (app.querySelector('script, [onerror], [onclick]')) fail('markup injected', ph.label);
  const v = ph.kind === 'host' ? null : ph.lastView;
  const phase = synced ? S.phase : (v ? v.phase : S.phase);
  if (phase === 'lobby') {
    if (synced) {
      expect(qa(ph, '.lob').length === S.seats.length, 'lobby list wrong', `${ph.label}: ${qa(ph, '.lob').length} rows for ${S.seats.length} seats`);
      expect(q(ph, '#phaseTag').textContent === phaseTagFor(S), 'phase tag wrong', `${ph.label}: ${q(ph, '#phaseTag').textContent}`);
    }
    expect(!!q(ph, '[data-act="start"]') === (seat === 0), 'lobby buttons', `${ph.label}: start button`);
    expect(!!q(ph, '[data-opt]') === (seat === 0), 'lobby buttons', `${ph.label}: options`);
    expect(!q(ph, '[data-ui="role"]'), 'lobby buttons', `${ph.label}: role button in lobby`);
    expect(!q(ph, '#roleSheet'), 'sheet stays', `${ph.label}: role sheet open in the lobby`);
    return;
  }
  if (!S.roles) return;
  const role = S.roles[seat];
  const step = phase === 'night' ? (synced ? nightSteps(S)[S.step] : v && v.step) : null;
  const P = perms(role, phase, step);
  const isF = S.forensic === seat, isHost = seat === 0;
  const has = (sel) => !!q(ph, sel);
  const btn = (sel, want, what) => expect(has(sel) === want, 'wrong buttons for role', `${ph.label} (${role}${isHost ? ', host' : ''}) ${phase}: ${what} ${want ? 'missing' : 'shown'}`);
  // ----- secrecy on the screen -----
  const vt = visibleText(ph);
  const mName = S.seats[S.roles.indexOf('murderer')].name;
  const acc = S.roles.indexOf('accomplice'), accName = acc >= 0 ? S.seats[acc].name : null;
  if (S.sol && !P.sol && vt.includes(solText(S.sol))) fail('screen: solution shown', `${ph.label} (${role}, ${phase})`);
  if (!P.murderer) for (const f of [`ฆาตกร ${mName}`, `ฆาตกรคือ ${mName}`, `${mName} คือฆาตกร`]) if (vt.includes(f)) fail('screen: murderer shown', `${ph.label} (${role}, ${phase}/${step}): "${f}"`);
  if (!P.badTeam) {
    for (const f of ['ฝ่ายร้าย:', 'คุณเห็นฝ่ายร้าย']) if (vt.includes(f)) fail('screen: bad team shown', `${ph.label} (${role}, ${phase}/${step}): "${f}"`);
    if (accName) for (const f of [`ผู้สมรู้ร่วมคิดคือ ${accName}`, `ผู้สมรู้ร่วมคิดของคุณคือ ${accName}`]) if (vt.includes(f)) fail('screen: accomplice shown', `${ph.label} (${role})`);
  }
  if (!P.lab && vt.includes('ช่างแล็บถาม')) fail('screen: lab answer shown', `${ph.label} (${role})`);
  const onCards = qa(ph, '.card.on, .card.sol').filter((c) => !c.closest('#acc, #labS'));
  if (onCards.length && !P.pick) fail('screen: pick shown', `${ph.label} (${role}, ${phase})`);
  if (phase !== 'end' && has('.rv')) fail('screen: roles revealed early', ph.label);
  const rs = q(ph, '#roleSheet .big');
  if (rs && synced) expect(rs.textContent === CASE.roles[role].name, 'role sheet wrong', `${ph.label}: shows ${rs.textContent}, is ${CASE.roles[role].name}`);
  if (!synced) return;
  // ----- the screen matches the phase -----
  expect(q(ph, '#phaseTag').textContent === phaseTagFor(S), 'phase tag wrong', `${ph.label}: "${q(ph, '#phaseTag').textContent}" in ${S.phase} r${S.round}`);
  const screen = { night: '.cz.night', clues: '.tiles', talk: '.round-bar', hunt: '.cz.role.bad', end: '.reveal' }[phase];
  expect(has(screen), 'wrong screen', `${ph.label}: ${phase} screen missing`);
  btn('[data-ui="role"]', true, 'บทของฉัน');
  btn('[data-ui="abort"]', isHost && phase !== 'end', 'ยกเลิกคดี');
  btn('[data-approve], [data-deny]', isHost && has('.claim'), 'approve');
  if (!isHost) btn('.claim', false, 'claim card');
  for (const [sel, ph2] of [['[data-night]', 'night'], ['[data-pick]', 'night'], ['[data-mark], [data-swap], [data-act="clues"]', 'clues'], ['[data-talkend], [data-act="talkStart"], [data-act="round"]', 'talk'], ['[data-silence]', 'hunt'], ['[data-act="start"], [data-act="lobby"]', 'end']]) {
    if (phase !== ph2) btn(sel, false, `${sel} outside ${ph2}`);
  }
  if (phase === 'night') {
    btn('[data-night]', isF || isHost, 'ถัดไป');
    btn('[data-pick]', role === 'murderer' && step === 'bad-open', 'card pick');
    const say = q(ph, '.say'); expect(say && say.textContent.includes(({ close: 'ทุกคนหลับตา', 'bad-open': 'ลืมตา', 'bad-close': 'หลับตา', 'wit-open': 'พยาน ลืมตา', 'wit-close': 'พยาน หลับตา', open: 'ทุกคนลืมตาได้' })[step]), 'night line wrong', `${ph.label}: ${say && say.textContent} at ${step}`);
    expect(q(ph, '.cz.night .kicker').textContent.includes(`ขั้น ${S.step + 1} จาก ${nightSteps(S).length}`), 'night step wrong', ph.label);
  }
  if (phase === 'clues' || phase === 'talk') {
    const want = S.tiles.map((t) => t.pick);
    const got = readTiles(ph);
    expect(JSON.stringify(got) === JSON.stringify(want), 'bullets differ', `${ph.label}: ${JSON.stringify(got)} vs ${JSON.stringify(want)}`);
    if (phase === 'clues' && S.round > 1 && S.fresh != null) {
      const f = readTiles(ph, '.tiles.one .tl');
      expect(f.length === 1 && f[0] === S.freshPick, 'fresh tile differs', `${ph.label}: ${JSON.stringify(f)} vs ${S.freshPick}`);
      const tgt = qa(ph, '.tiles:not(.one) .tl').findIndex((t) => t.classList.contains('target'));
      expect(tgt === (S.replaceAt == null ? -1 : S.replaceAt), 'swap target differs', `${ph.label}: ${tgt} vs ${S.replaceAt}`);
    }
  }
  if (phase === 'clues') {
    btn('[data-mark]', isF && (S.round === 1 || S.fresh != null), 'bullet buttons');
    btn('[data-swap]', isF && S.round > 1 && S.fresh != null, 'แทนแผ่นนี้');
    btn('[data-act="clues"]', isF, 'start round');
    btn('[data-ui="peek"]', isF, 'peek');
  }
  if (phase === 'talk') {
    const ord = order(S), cur = ord[S.talk.i];
    btn('[data-act="round"]', isF || isHost, 'รอบต่อไป');
    btn('[data-ui="accuse"]', !!S.badges[seat], 'ไขคดี');
    btn('[data-ui="lab"]', role === 'labtech' && !S.lab, 'ถามแล็บ');
    btn('[data-talkend], [data-act="talkStart"]', cur != null && (cur === seat || isF || isHost), 'turn buttons');
    if (cur != null) {
      const b = q(ph, '.talk-mid b');
      expect(b && b.textContent === S.seats[cur].name, 'speaker differs', `${ph.label}: ${b && b.textContent} vs ${S.seats[cur].name}`);
      const clock = q(ph, '#clock');
      expect(clock && /^\d+:[0-5]\d$/.test(clock.textContent), 'clock text', `${ph.label}: "${clock && clock.textContent}"`);
    } else expect(has('.talk.done'), 'talk done missing', ph.label);
    expect(qa(ph, '.seats:not(.compact) > .seat').length === S.seats.length - 1, 'seat list wrong', `${ph.label}: ${qa(ph, '.seats > .seat').length}`);
  }
  if (phase === 'hunt') {
    btn('[data-silence]', role === 'murderer', 'silence picks');
    if (role === 'murderer') expect(qa(ph, '[data-silence]').length === S.seats.length - 1 - S.roles.filter((r) => team(r) === 'bad').length, 'hunt choices wrong', ph.label);
  }
  if (phase === 'end') {
    btn('[data-act="start"]', isHost, 'คดีใหม่');
    btn('[data-act="lobby"]', isHost, 'กลับห้องรอ');
    expect(qa(ph, '.rv').length === S.seats.length, 'reveal wrong', ph.label);
    expect(appText(ph).includes(S.result.why), 'result text missing', ph.label);
  }
}
function checkAll(label) {
  STEP = label;
  if (VERBOSE) console.log(label);
  const S = truth();
  for (const ph of room.all()) {
    if (ph.dead) continue;
    const synced = ph.kind === 'host' || (ph.lastView && ph.lastView.rev === S.rev && ph.seat === ph.lastView.me && !ph.unseated && openConn(ph));
    checkPhone(ph, S, !!synced);
  }
}
function expectAllSynced(label) {
  const S = truth();
  for (const ph of room.phones) {
    if (ph.dead || ph.unseated || ph.seat == null) continue;
    expect(ph.lastView && ph.lastView.rev === S.rev, 'phone out of date', `${label}: ${ph.label} rev ${ph.lastView && ph.lastView.rev} vs ${S.rev}`);
  }
}

// ---------- building a room ----------
async function buildRoom(n, tag) {
  room = { tag, phones: [], all() { return [this.host, ...this.phones].filter(Boolean); } };
  STEP = `${tag} create`;
  room.host = makePhone(`${tag}-host`, `http://${tag}-p0.test/case-online.html`, null, 'host');
  await typeAndPress(room.host, NAMES[0], 'create');
  await settle(200);
  room.code = q(room.host, '.room-code') && q(room.host, '.room-code').textContent;
  expect(/^[A-Z0-9]{5}$/.test(room.code || ''), 'no room code', String(room.code));
  expect(room.host.w.location.search === `?host=${room.code}`, 'host url', room.host.w.location.search);
  expect(q(room.host, '#qr svg[data-qr]') && q(room.host, '#qr svg').getAttribute('data-qr').endsWith(`?room=${room.code}`), 'qr missing', 'QR not drawn with the room link');
  for (let i = 1; i < n; i++) await addPhone(i);
  await settle(800);
  checkAll(`${tag} lobby`);
  return room;
}
async function addPhone(i, name) {
  const ph = makePhone(`${room.tag}-p${i}`, `http://${room.tag}-p${i}.test/case-online.html?room=${room.code}`, null, 'client');
  room.phones.push(ph);
  expect(q(ph, '[data-ui="join"]') && !q(ph, '#rc'), 'join screen', `${ph.label}: a ?room link should ask only for the name`);
  await typeAndPress(ph, name || NAMES[i], 'join');
  return ph;
}

// ---------- playing ----------
async function startCase(label) {
  await click(room.host, '[data-act="start"]', 'เริ่มคดี', { rev: true });
  await settle(300);
  checkAll(`${label} night start`);
}
async function playNight(label, o = {}) {
  let S = truth(), k = 0;
  while (S.phase === 'night') {
    const st = nightSteps(S)[S.step];
    const f = phoneOf(S.forensic);
    if (st === 'close' && o.peekRoles) {
      // every phone looks at its role and hides it again
      for (const ph of room.all()) { if (ph.dead || ph.unseated) continue; await click(ph, '[data-ui="role"]', 'บทของฉัน', { wait: 30 }); expect(q(ph, '#roleSheet'), 'sheet did not open', ph.label); }
      checkAll(`${label} night roles open`);
      for (const ph of room.all()) { if (ph.dead || ph.unseated) continue; await click(ph, '[data-ui="closeRole"]', 'ซ่อนบท', { wait: 30 }); expect(!q(ph, '#roleSheet'), 'sheet did not close', ph.label); }
    }
    if (st === 'bad-open') {
      const mp = phoneOf(S.roles.indexOf('murderer'));
      if (o.earlyHost && S.forensic !== 0) {
        // the host (not the forensic) cannot see the pick, so its button looks ready
        const hb = q(room.host, '[data-night]'), th = room.host.toasts.length;
        if (hb && !hb.disabled) { hb.click(); await settle(100); NOTE.push(`a host who is not the forensic sees ถัดไป enabled while the murderer picks; pressing it only toasts "${(room.host.toasts[th] || {}).text}" (core view has no public "picked" flag)`); }
      }
      const fb = q(f, '[data-night]');
      if (S.forensic !== 0 || true) expect(fb && fb.disabled, 'night: forensic can skip the pick', `${f.label}`);
      const ev = qa(mp, '[data-pick^="ev:"]'), wp = qa(mp, '[data-pick^="wp:"]');
      expect(ev.length === 4 && wp.length === 4, 'murderer cards', `${mp.label}: ${ev.length}+${wp.length}`);
      await click(mp, ev[0], 'red card', { rev: true });
      checkAll(`${label} night half pick`);
      expect(q(f, '[data-night]').disabled, 'night: next enabled early', f.label);
      await click(mp, qa(mp, '[data-pick^="ev:"]')[2], 'another red card (change of mind)', { rev: true });
      await click(mp, qa(mp, '[data-pick^="wp:"]')[1], 'blue card', { rev: true });
      expect(appText(mp).includes('เลือกครบแล้ว'), 'murderer not told pick done', mp.label);
      expect(qa(f, '.secret-box .card.on').length === 2, 'forensic does not see pick', f.label);
      expect(!q(f, '[data-night]').disabled, 'night: next stays disabled', f.label);
    }
    if (o.doubleTap && st === 'close' && S.forensic !== 0) {
      const tf = f.toasts.length; RACE = true;
      q(f, '[data-night]').click(); q(room.host, '[data-night]').click(); await settle(400); RACE = false;
      expect(truth().step === S.step + 1, 'double ถัดไป moved twice', `step ${truth().step}`);
      expect(!f.toasts.slice(tf).some((t) => t.text === 'ขั้นนี้ผ่านไปแล้ว'), 'race shows an error toast', `${f.label}: "ขั้นนี้ผ่านไปแล้ว" after host and forensic both pressed ถัดไป`);
      k += 1; S = truth(); checkAll(`${label} night double tap`); continue;
    }
    if (o.earlyHost && st === 'bad-open' && S.forensic !== 0 && truth().pick.wp == null) { /* handled below */ }
    // forensic and host take turns pressing ถัดไป (the step guard stops a double move)
    const runner = k % 2 && S.forensic !== 0 ? room.host : f;
    await click(runner, '[data-night]', `ถัดไป (${st})`, { rev: true });
    k += 1; S = truth();
    checkAll(`${label} night ${st} done`);
  }
  expect(S.phase === 'clues', 'night did not end', S.phase);
}
async function playClues(label) {
  let S = truth();
  const f = phoneOf(S.forensic);
  if (S.round === 1) {
    for (let ti = 0; ti < S.tiles.length; ti++) {
      expect(q(f, '[data-act="clues"]').disabled, 'clues start enabled early', f.label);
      await click(f, `[data-mark="${ti}:${Math.floor(R() * 6)}"]`, `bullet on tile ${ti}`, { rev: true });
      if (ti === 2) { await click(f, `[data-mark="${ti}:${(truth().tiles[ti].pick + 1) % 6}"]`, 'move a bullet', { rev: true }); }
      checkAll(`${label} r1 bullet ${ti}`);
    }
  } else if (S.fresh != null) {
    expect(q(f, '[data-act="clues"]').disabled, 'clues start enabled early', f.label);
    const swaps = qa(f, '[data-swap]'); expect(swaps.length === 4, 'swap buttons', `${swaps.length}`);
    await click(f, swaps[Math.floor(R() * swaps.length)], 'แทนแผ่นนี้', { rev: true });
    checkAll(`${label} r${S.round} swap`);
    expect(q(f, '[data-act="clues"]').disabled, 'clues start enabled early', f.label);
    await click(f, `[data-mark="fresh:${Math.floor(R() * 6)}"]`, 'bullet on new tile', { rev: true });
    checkAll(`${label} r${S.round} fresh bullet`);
  }
  // the forensic peeks at the answer and hides it
  await click(f, '[data-ui="peek"]', 'peek', { wait: 20 });
  expect(q(f, '[data-ui="peek"]').getAttribute('aria-pressed') === 'true', 'peek did nothing', f.label);
  await click(f, '[data-ui="peek"]', 'peek', { wait: 20 });
  await click(f, '[data-act="clues"]', 'start round', { rev: true });
  checkAll(`${label} r${S.round} talk start`);
}
// one talking round: o.timeout = index of a turn that runs out the clock
async function playTalk(label, o = {}) {
  let S = truth();
  const n = order(S).length;
  for (let i = 0; i < n; i++) {
    S = truth();
    if (S.phase !== 'talk' || S.talk.i >= order(S).length) break;
    const cur = order(S)[S.talk.i], sp = phoneOf(cur), f = phoneOf(S.forensic);
    if (o.during && o.during[i]) await o.during[i]();
    S = truth(); if (S.phase !== 'talk' || order(S)[S.talk.i] !== cur) continue;
    const sc0 = (o.during && o.during[i]) || i === 0 ? null : room.all().map((p) => p.scrolls.length);
    const mode = o.timeout === i ? 'timeout' : (i % 3);
    const who = sp && !sp.dead && sp.lastView && openConn(sp) ? sp : f;
    if (mode === 'timeout') {
      if (q(who, '[data-act="talkStart"]')) await click(who, '[data-act="talkStart"]', 'เริ่มพูด', { rev: true });
      checkAll(`${label} turn ${i} timer`);
      // the clock counts down on every phone
      await settle(10000);
      const left = S.opt.talk - 10, fmt = (t) => `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
      for (const ph of room.all()) if (!ph.dead && q(ph, '#clock')) expect([fmt(left), fmt(left + 1)].includes(q(ph, '#clock').textContent), 'clock not ticking', `${ph.label}: ${q(ph, '#clock').textContent}, want ${fmt(left)}`);
      await settle(S.opt.talk * 1000 - 9000);
      expect(truth().talk.i === S.talk.i + 1, 'talk timer did not end turn', `i=${truth().talk.i}`);
    } else if (mode === 0) {
      if (q(who, '[data-act="talkStart"]')) await click(who, '[data-act="talkStart"]', 'เริ่มพูด', { rev: true });
      await settle(3000);
      await click(who, `[data-talkend="${S.talk.i}"]`, 'พูดจบแล้ว', { rev: true });
    } else if (mode === 1) {
      await click(f, `[data-talkend="${S.talk.i}"]`, 'ข้าม (forensic)', { rev: true });
    } else {
      // speaker and forensic both end the same turn at once: it must move on only one
      if (q(who, '[data-act="talkStart"]')) await click(who, '[data-act="talkStart"]', 'เริ่มพูด', { rev: true });
      const a = q(who, `[data-talkend="${S.talk.i}"]`), b = q(f, `[data-talkend="${S.talk.i}"]`);
      if (a && b && who !== f) {
        const ta = who.toasts.length, tb = f.toasts.length;
        RACE = true; a.click(); b.click(); await settle(400); RACE = false;
        expect(truth().talk.i === S.talk.i + 1, 'double end skipped a turn', `i=${truth().talk.i}`);
        const errToast = [...who.toasts.slice(ta), ...f.toasts.slice(tb)].filter((t) => EXPECTED_ERR.has(t.text) || RACE_ERR.has(t.text));
        expect(!errToast.length, 'race shows an error toast', `${errToast.map((t) => t.text).join(', ')} after speaker and forensic both ended a turn`);
      }
      else await click(who, `[data-talkend="${S.talk.i}"]`, 'พูดจบแล้ว', { rev: true });
    }
    if (sc0) room.all().forEach((p, k) => expect(p.scrolls.length === sc0[k], 'page scroll jumps on update', `${p.label}: scrolled to top on a turn change`));
    checkAll(`${label} turn ${i} done`);
  }
  expect(truth().talk.i >= n, 'talk not done', `${truth().talk.i}/${n}`);
  checkAll(`${label} all spoke`);
}
async function nextRound(label, runner) {
  const S = truth();
  await click(runner || phoneOf(S.forensic), '[data-act="round"]', S.round < 3 ? 'รอบต่อไป' : 'ปิดคดี', { rev: true });
  checkAll(`${label} after round ${S.round}`);
}
async function accuse(ph, who, ev, wp, label) {
  await click(ph, '[data-ui="accuse"]', 'ไขคดี');
  expect(q(ph, '#acc'), 'accuse sheet did not open', ph.label);
  expect(q(ph, '[data-ui="sendAccuse"]').disabled, 'send enabled early', ph.label);
  const meSeat = ph.kind === 'host' ? 0 : ph.seat;
  expect(!q(ph, `[data-awho="${meSeat}"]`) && !q(ph, `[data-awho="${truth().forensic}"]`), 'accuse list wrong', `${ph.label}: can pick self or forensic`);
  await click(ph, `[data-awho="${who}"]`, 'suspect', { wait: 20 });
  await click(ph, `[data-acard="ev:${ev}"]`, 'red', { wait: 20 });
  await click(ph, `[data-acard="wp:${wp}"]`, 'blue', { wait: 20 });
  expect(!q(ph, '[data-ui="sendAccuse"]').disabled, 'send stays disabled', ph.label);
  await click(ph, '[data-ui="sendAccuse"]', 'ยื่นตรา', { rev: true });
  expect(!q(ph, '#acc'), 'accuse sheet stays', ph.label);
  checkAll(label);
}
const goodGuesser = (S) => S.seats.map((_, i) => i).filter((i) => i !== S.forensic && team(S.roles[i]) === 'good' && S.badges[i] && phoneOf(i));
async function wrongAccuse(label) {
  const S = truth(), by = goodGuesser(S)[0], m = S.roles.indexOf('murderer');
  const who = S.seats.map((_, i) => i).find((i) => i !== by && i !== S.forensic && i !== m);
  await accuse(phoneOf(by), who, S.hands[who].ev[0], S.hands[who].wp[0], `${label} wrong accusation`);
  const T2 = truth();
  expect(T2.tries.length === S.tries.length + 1 && !T2.badges[by], 'wrong accusation not recorded', label);
  for (const ph of room.all()) if (!ph.dead && !ph.unseated) expect(appText(ph).includes('ไม่ใช่'), 'try not shown', ph.label);
}
async function rightAccuse(label, byLast) {
  const S = truth(), list = goodGuesser(S), by = byLast ? list[list.length - 1] : list[0];
  await accuse(phoneOf(by), S.sol.who, S.sol.ev, S.sol.wp, `${label} right accusation`);
}
async function hunt(label, hitWitness) {
  const S = truth();
  expect(S.phase === 'hunt', 'no hunt', S.phase);
  const mp = phoneOf(S.roles.indexOf('murderer'));
  const w = S.roles.indexOf('witness');
  const target = hitWitness ? w : S.seats.map((_, i) => i).find((i) => i !== S.forensic && team(S.roles[i]) === 'good' && S.roles[i] !== 'witness');
  await click(mp, `[data-silence="${target}"]`, 'ปิดปาก', { rev: true });
  const E = truth();
  expect(E.phase === 'end' && E.result.team === (hitWitness ? 'bad' : 'good'), 'hunt result', JSON.stringify(E.result));
  checkAll(`${label} end`);
}
async function labAsk(label) {
  const S = truth(), lt = S.roles.indexOf('labtech');
  const ph = phoneOf(lt);
  await click(ph, '[data-ui="lab"]', 'ถามแล็บ');
  expect(q(ph, '#labS'), 'lab sheet did not open', ph.label);
  expect(q(ph, '[data-ui="sendLab"]').disabled, 'lab send enabled early', ph.label);
  // ask about the murderer's real red card half the time
  const m = S.sol.who;
  await click(ph, `#labS [data-lcard="ev:${S.hands[m].ev[0]}"]`, 'lab card', { wait: 20 });
  expect(q(ph, '#labS .card.on'), 'lab pick not shown', ph.label);
  const t0 = ph.toasts.length;
  await click(ph, '[data-ui="sendLab"]', 'ถามเลย', { rev: true });
  const shown = ph.toasts.slice(t0).map((t) => t.text);
  expect(shown[shown.length - 1] === 'ถามแล้ว ดูคำตอบในบทของฉัน', 'lab hint hidden', `labtech's last toast is "${shown[shown.length - 1]}", the hint was replaced at once`);
  expect(!q(ph, '#labS') && !q(ph, '[data-ui="lab"]'), 'lab sheet or button stays', ph.label);
  await click(ph, '[data-ui="role"]', 'บทของฉัน');
  expect(appText(ph).includes('ช่างแล็บถาม'), 'labtech does not see answer', ph.label);
  const yes = S.hands[m].ev[0] === S.sol.ev;
  expect(appText(ph).includes(yes ? 'เกี่ยวกับคดี' : 'ไม่เกี่ยว'), 'lab answer wrong', ph.label);
  checkAll(`${label} lab asked, sheet open`);
  await click(ph, '[data-ui="closeRole"]', 'ซ่อนบท');
  const f = phoneOf(S.forensic);
  await click(f, '[data-ui="role"]', 'บทของฉัน');
  expect(appText(f).includes('ช่างแล็บถาม'), 'forensic does not see lab', f.label);
  await click(f, '[data-ui="closeRole"]', 'ซ่อนบท');
  checkAll(`${label} lab done`);
}

// ---------- network trouble ----------
async function dropClient(ph, oneSided, label) {
  const c = openConn(ph);
  if (!expect(c, 'no link to drop', ph.label)) return;
  const seat = ph.seat;
  if (oneSided) {   // the phone notices first; the host only sees silence
    c.broken = true; if (c.other) c.other.broken = true;
    c.closed = true; c.open = false; at(0, () => c.emit('close'), ph);
  } else c.close();
  await settle(600);
  checkAll(`${label} ${ph.label} dropped`);
  expect(q(ph, '#netTag').dataset.ok === '0', 'drop not shown', `${ph.label}: net tag ${q(ph, '#netTag').textContent}`);
  await settle(oneSided ? 20000 : 6000);
  expect(openConn(ph) && ph.seat === seat, 'no automatic rejoin', `${ph.label} seat ${ph.seat} vs ${seat}`);
  expect(q(ph, '#netTag').dataset.ok === '1', 'rejoin not shown', `${ph.label}: ${q(ph, '#netTag').textContent}`);
  expectAllSynced(`${label} after ${ph.label} rejoined`);
  const S = truth(); const on = room.host.w.document.getElementById('netTag').textContent;
  expect(on.includes(`${room.all().filter((p) => !p.dead && !p.unseated && (p.kind === 'host' || openConn(p))).length}/${S.seats.length}`), 'host online count', on);
  checkAll(`${label} ${ph.label} back`);
}
// the signalling server lets go of a phone while its link is fine, then the link drops too
async function signalThenLinkDrop(ph, label) {
  const p = ph.peers[ph.peers.length - 1], c = openConn(ph);
  if (!expect(c && !p.destroyed, 'no link', ph.label)) return;
  p.disconnect(); await settle(3000);
  expect(openConn(ph) === c, 'signalling drop broke a working link', `${ph.label}`);
  const made = p.conns.length, self = ph.selfCloses || 0;
  c.close(); ph.selfCloses = self;   // our drop, not the phone's
  await settle(12000);
  const fresh = p.conns.slice(made);
  expect(openConn(ph) && ph.seat != null, 'no rejoin after signalling drop', ph.label);
  expect((ph.selfCloses || 0) === self, 'reconnect flaps', `${ph.label}: closed a working link it had just opened (${fresh.length} new links for one drop)`);
  expectAllSynced(`${label} signalling drop`);
  checkAll(`${label} ${ph.label} back after signalling drop`);
}
async function reloadHost(label) {
  const old = room.host, url = old.w.location.href, st = storageOf(old);
  const before = truth();
  kill(old);
  await settle(300);
  room.host = makePhone(`${room.tag}-host-r${(room.reloads = (room.reloads || 0) + 1)}`, url, st, 'host');
  room.host.reloaded = true;
  await settle(30000);
  const S = truth();
  expect(S.phase === before.phase && S.round === before.round && JSON.stringify(S.tiles) === JSON.stringify(before.tiles), 'host reload lost the game', `${before.phase}->${S.phase}`);
  expect(q(room.host, '#netTag').dataset.ok === '1', 'host room not reopened', q(room.host, '#netTag').textContent);
  for (const ph of room.phones) if (!ph.dead && !ph.unseated) expect(openConn(ph), 'client did not come back after host reload', ph.label);
  expectAllSynced(`${label} after host reload`);
  const stale = room.host.toasts.length;
  expect(stale === 0, 'stale toasts after reload', `host showed ${stale} old log lines as toasts on reload: ${room.host.toasts.slice(-2).map((t) => t.text).join(' / ')}`);
  checkAll(`${label} host reloaded`);
}

// ---------- scroll and focus under remote updates ----------
async function sheetSurvivesUpdate(ph, sheetSel, cause, label) {
  const box = q(ph, `${sheetSel} .sheet-box`);
  if (!expect(box, 'sheet missing', `${ph.label}: ${sheetSel}`)) return;
  box.scrollTop = 240;
  const btn = box.querySelectorAll('button')[3] || box.querySelector('button'); btn.focus();
  const focusKey = btn.outerHTML.match(/data-[a-z]+="[^"]*"/); const scrolls = ph.scrolls.length;
  await cause();
  const box2 = q(ph, `${sheetSel} .sheet-box`);
  expect(box2, 'sheet closed by an update', `${ph.label}: ${sheetSel}`);
  if (!box2) return;
  expect(box2.scrollTop === 240, 'sheet scroll jumps on update', `${ph.label}: ${sheetSel} scrollTop ${box2.scrollTop} after ${label}`);
  const a = ph.d.activeElement;
  expect(a && a !== ph.d.body && focusKey && a.outerHTML.includes(focusKey[0]), 'focus lost on update', `${ph.label}: ${sheetSel} focus on ${a && a.tagName} after ${label}`);
  expect(ph.scrolls.length === scrolls, 'page scroll jumps on update', `${ph.label}: scrollTo called during ${label}`);
}

// ---------- timing ----------
function timing(label, filter) {
  const all = []; for (const ph of room.phones) for (const [ns, phase, sheet] of ph.handleNs) if (!filter || filter(phase, sheet)) all.push(ns);
  all.sort((a, b) => a - b);
  if (!all.length) return null;
  const pct = (p) => (all[Math.min(all.length - 1, Math.floor(all.length * p))] / 1e6).toFixed(2);
  return `${label}: ${all.length} view messages, render median ${pct(0.5)} ms, p95 ${pct(0.95)} ms, max ${pct(1)} ms`;
}

// ---------- static CSS check: an in-app sheet must cover the tab links ----------
function cssCheck() {
  const css = ['assets/style.css', 'assets/case.css', 'assets/case-online.css'].map(read).join('\n');
  const dom = new JSDOM(HTML.replace('</head>', `<style>${css}</style></head>`), { url: 'http://css.test/case-online.html' });
  const w = dom.window, z = (el) => { const v = w.getComputedStyle(el).zIndex; return v === 'auto' || v === '' ? 0 : Number(v); };
  const main = w.document.getElementById('app'), tabs = w.document.querySelector('.tabs');
  // a sheet inside #app stacks inside #app, so #app itself has to be above the tabs
  expect(z(main) > z(tabs), 'sheet under the tabs', `#app z-index ${z(main)} vs .tabs ${z(tabs)}: the tab links sit on top of the role/accuse/lab sheets (and their close button on a tall sheet)`);
  expect(z(w.document.getElementById('toast')) > z(main), 'toast under the app', '');
  dom.window.close();
}

// ===================== the games =====================
async function game4() {
  await buildRoom(4, 'g4');
  // a second create on the same phone? no; check options are host-only and the 4-player limits
  expect(q(room.host, '[data-opt="labtech"]').disabled, 'labtech allowed at 4', 'labtech switch should be disabled under 5');
  // lobby rename by a client
  const p1 = room.phones[0]; p1.promptAnswer = 'ต้นกล้า';
  await click(p1, '[data-ui="rename"]', 'เปลี่ยนชื่อ', { rev: true });
  expect(truth().seats[1].name === 'ต้นกล้า', 'rename failed', truth().seats[1].name);
  checkAll('g4 renamed');
  // someone copies the host's address bar (?host=CODE) instead of the room link
  const hostUrl = room.host.w.location.href.replace(/^http:\/\/[^/]+/, 'http://g4-other.test');
  const other = makePhone('g4-other', hostUrl, null, 'client'); room.phones.push(other);
  const ob = q(other, '[data-ui="join"]');
  expect(ob && !q(other, '[data-ui="create"]') && !q(other, '#rc'), 'host link on another phone', `${other.label}: a ?host= link shows "${appText(other).slice(0, 50)}" instead of joining room ${room.code}`);
  if (ob) { await typeAndPress(other, 'แป้งร่ำ', 'join'); await settle(600); }
  else { await typeAndPress(other, 'แป้งร่ำ', 'create'); await settle(4000); }
  const joined = other.seat === 4 && truth().seats.length === 5;
  expect(joined, 'host link on another phone', `${other.label}: did not join (seat ${other.seat}); net "${q(other, '#netTag').textContent}"`);
  if (joined) { await click(room.host, '[data-kick="4"]', 'kick', { rev: true }); }
  kill(other); room.phones.splice(room.phones.indexOf(other), 1);
  await settle(300); checkAll('g4 other phone gone');
  // ---- case 1: nobody solves it, ends after round 3 ----
  await startCase('g4c1');
  await playNight('g4c1', { peekRoles: true });
  for (let r = 1; r <= 3; r++) {
    await playClues(`g4c1 r${r}`);
    await playTalk(`g4c1 r${r}`, { timeout: r === 2 ? 1 : -1 });
    await nextRound(`g4c1 r${r}`, r === 3 ? room.host : undefined);
  }
  let S = truth();
  expect(S.phase === 'end' && S.result.team === 'bad' && /ครบ 3 รอบ/.test(S.result.why), 'round 3 end', JSON.stringify(S.result));
  checkAll('g4c1 end');
  // a client whose role sheet is open when the next case starts
  await click(p1, '[data-ui="role"]', 'บทของฉัน (end)');
  // ---- case 2: same room, a wrong then a right accusation, no witness ----
  await click(room.host, '[data-act="start"]', 'คดีใหม่ วงเดิม', { rev: true });
  checkAll('g4c2 night start');
  expect(!q(p1, '#roleSheet'), 'role sheet carried into new case', `${p1.label}: the sheet from the last case opened itself on the new night`);
  if (q(p1, '#roleSheet')) await click(p1, '[data-ui="closeRole"]', 'ซ่อนบท');
  expect(appText(p1).includes('กดปุ่ม บทของฉัน'), 'role hint missing in new case', `${p1.label}: the "look at your role" hint is gone in the second case`);
  await playNight('g4c2');
  await playClues('g4c2 r1');
  await playTalk('g4c2 r1');
  await wrongAccuse('g4c2');
  await rightAccuse('g4c2');
  S = truth();
  expect(S.phase === 'end' && S.result.team === 'good', 'right accusation without witness ends the case', JSON.stringify(S.result));
  checkAll('g4c2 end');
  expect(S.wins.good === 1 && S.wins.bad === 1, 'wins count', JSON.stringify(S.wins));
  for (const ph of room.all()) expect(appText(ph).includes('ฝ่ายดีชนะ 1 คดี · ฝ่ายร้ายชนะ 1 คดี'), 'score not shown', ph.label);
  await click(room.host, '[data-act="lobby"]', 'กลับห้องรอ', { rev: true });
  checkAll('g4 back to lobby');
}

async function game6() {
  await buildRoom(6, 'g6');
  await click(room.host, '[data-opt="labtech"]', 'labtech on', { rev: true });
  await click(room.host, '[data-opt="hostForensic"]', 'host not forensic', { rev: true });
  expect(truth().opt.labtech && !truth().opt.hostForensic, 'options', JSON.stringify(truth().opt));
  checkAll('g6 options');
  // deal until a client phone is the forensic; the host cancels the others
  let tries = 0;
  for (;;) {
    await startCase(`g6 deal ${tries}`);
    if (truth().forensic !== 0 || tries > 8) break;
    await click(room.host, '[data-ui="abort"]', 'ยกเลิกคดี', { rev: true });
    expect(truth().phase === 'lobby', 'abort failed', truth().phase);
    checkAll(`g6 aborted ${tries}`);
    tries += 1;
  }
  if (truth().forensic === 0) NOTE.push('g6: the forensic stayed on the host phone');
  const S0 = truth();
  expect(S0.roles.includes('labtech') && S0.roles.includes('witness') && S0.roles.includes('accomplice'), 'roles at 6', S0.roles.join());
  // the witness keeps the role sheet open through the night: it must update when the names arrive
  const wp = phoneOf(S0.roles.indexOf('witness'));
  await click(wp, '[data-ui="role"]', 'บทของฉัน (witness)');
  await playNight('g6', { doubleTap: true, earlyHost: true });
  expect(q(wp, '#roleSheet') && appText(wp).includes('คุณเห็นฝ่ายร้าย'), 'witness sheet not updated', `${wp.label}: open role sheet did not show the bad team after wit-open`);
  wp.d.dispatchEvent(new wp.w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await settle(20);
  expect(!q(wp, '#roleSheet'), 'Escape does not close sheet', wp.label);
  await playClues('g6 r1');
  await playTalk('g6 r1');
  await labAsk('g6');
  await wrongAccuse('g6');
  await nextRound('g6 r1');
  await playClues('g6 r2');
  // a sheet open on one phone while others play
  const by = goodGuesser(truth())[0], bp = phoneOf(by);
  await click(bp, '[data-ui="accuse"]', 'ไขคดี (open)');
  await click(bp, `[data-awho="${truth().sol.who}"]`, 'suspect', { wait: 20 });
  await sheetSurvivesUpdate(bp, '#acc', async () => { const S = truth(); await click(phoneOf(S.forensic), `[data-talkend="${S.talk.i}"]`, 'ข้าม', { rev: true }); }, 'a turn change');
  // tapping the dark backdrop around a sheet closes it like the help sheet does
  const sh = q(bp, '#acc'); if (sh) { sh.click(); await settle(20); }
  expect(!q(bp, '#acc'), 'sheet backdrop does not close', `${bp.label}: tapping outside the accuse sheet does nothing`);
  if (q(bp, '#acc')) await click(bp, '#acc [data-ui="closeSheet"]', 'ปิด');
  await playTalk('g6 r2');
  const S2 = truth(), other2 = goodGuesser(S2)[1], op = phoneOf(other2);
  await click(op, '[data-ui="accuse"]', 'ไขคดี (open, someone else will solve it)');
  await rightAccuse('g6');
  expect(!q(op, '#acc'), 'accuse sheet stays after case solved', `${op.label}: the sheet is still open in ${truth().phase}`);
  checkAll('g6 hunt');
  await hunt('g6', true);
}

async function game8() {
  await buildRoom(8, 'g8');
  await click(room.host, '[data-talk="45"]', '45 วิ', { rev: true });
  await startCase('g8');
  await playNight('g8');
  // a client drops during the clues and comes back by itself
  await dropClient(room.phones[2], false, 'g8 clues');
  await signalThenLinkDrop(room.phones[3], 'g8 clues');
  await playClues('g8 r1');
  // in the talk: a one-sided drop, then the host reloads with the speaker's timer running
  await playTalk('g8 r1', { timeout: 6, during: {
    1: () => dropClient(room.phones[4], true, 'g8 talk'),
    2: async () => {
      // a player reloads the page: same storage, the seat comes back without asking
      const old = room.phones[5], seat = old.seat, st = storageOf(old), url = old.w.location.href;
      kill(old);
      const nw = makePhone(`${old.label}-r`, url, st, 'client'); room.phones[5] = nw;
      await settle(3000);
      expect(nw.seat === seat && nw.lastView && nw.lastView.rev === truth().rev, 'client reload', `${nw.label}: seat ${nw.seat} vs ${seat}`);
      expect(nw.toasts.length === 0, 'stale toasts after reload', `${nw.label} toasted ${nw.toasts.map((t) => t.text).join(' / ')}`);
      checkAll('g8 client reloaded');
    },
    3: async () => {
      const S = truth(), sp = phoneOf(order(S)[S.talk.i]);
      await click(sp, '[data-act="talkStart"]', 'เริ่มพูด', { rev: true });
      await reloadHost('g8 talk');
      // 30 s of the 45 s turn went by during the reload; the host's clock still ends it
      await settle(16000);
      expect(truth().talk.i === S.talk.i + 1, 'timer lost in reload', `talk.i ${truth().talk.i}`);
      checkAll('g8 timer after reload');
    },
  } });
  await nextRound('g8 r1', room.host);
  // and a reload during the clues of round 2
  await reloadHost('g8 r2 clues');
  await playClues('g8 r2');
  // a phone opens the room link now: no free seat. Then a player's phone dies; the waiting phone's
  // list should come to show that seat
  const late = makePhone('g8-late', `http://g8-late.test/case-online.html?room=${room.code}`, null, 'client');
  room.phones.push(late);
  await typeAndPress(late, 'น้ำหวาน', 'join'); await settle(800);
  expect(appText(late).includes('ไม่มีที่นั่งว่าง') && !qa(late, '[data-claim]').length, 'no-seat screen', appText(late).slice(0, 80));
  const S1 = truth();
  const victim = room.phones.find((p) => p !== late && p.seat !== S1.forensic && team(S1.roles[p.seat]) === 'good' && p.seat !== goodGuesser(S1).slice(-1)[0]);
  const vSeat = victim.seat; kill(victim); room.phones.splice(room.phones.indexOf(victim), 1);
  await settle(25000);
  expect(q(late, `[data-claim="${vSeat}"]`), 'free seat list never refreshes', `${late.label}: seat ${vSeat} came free but the claim screen still says no seat`);
  checkAll('g8 a seat came free');
  await playTalk('g8 r2');
  await rightAccuse('g8', true);
  await hunt('g8', false);
  // back to the lobby: the waiting phone should now get a seat there
  await click(room.host, '[data-act="lobby"]', 'กลับห้องรอ', { rev: true });
  await settle(12000);
  checkAll('g8 lobby again');
  expect(!late.unseated && late.seat === 8 && q(late, '.lobby-list'), 'waiting phone stuck', `${late.label} shows "${appText(late).slice(0, 40)}" after the host went back to the lobby`);
  expect(truth().seats.length === 9, 'lobby seats', `${truth().seats.length}`);
}

async function game12() {
  await buildRoom(12, 'g12');
  // a 13th phone is turned away
  const extra = makePhone('g12-extra', `http://g12-extra.test/case-online.html?room=${room.code}`, null, 'client');
  await typeAndPress(extra, NAMES[12], 'join'); await settle(800);
  expect(appText(extra).includes('ห้องเต็มแล้ว'), 'full not shown', appText(extra).slice(0, 60));
  kill(extra);
  // kick one, a new phone takes the place
  const kicked = room.phones[9];
  await click(room.host, `[data-kick="${kicked.seat}"]`, 'kick', { rev: true });
  expect(appText(kicked).includes('เอาคุณออกจากห้อง'), 'kick not shown', kicked.label);
  expect(room.phones[10].seat === 10, 'kick did not shift seats', `${room.phones[10].seat}`);
  kill(kicked); room.phones.splice(9, 1);
  checkAll('g12 kicked');
  await addPhone(13, NAMES[13]); await settle(600);
  expect(truth().seats.length === 12, 'refill', `${truth().seats.length}`);
  checkAll('g12 refilled');
  expect(appText(room.host).includes(NAMES[9]) && appText(room.phones[3]).includes(NAMES[9]), 'name with quotes', 'a name with " & \' is not shown as typed');
  expect(qa(room.host, '[data-kick]').some((b) => b.getAttribute('aria-label') === `เอา ${NAMES[9]} ออก`), 'name in attribute', 'kick label broken by quotes');
  // no Web Share or clipboard in this browser: the link is shown in a toast
  await click(room.host, '[data-ui="share"]', 'ส่งลิงก์', { wait: 20 });
  expect((room.host.toasts.slice(-1)[0] || {}).text === `http://g12-p0.test/case-online.html?room=${room.code}`, 'share link', JSON.stringify(room.host.toasts.slice(-1)));
  // the help sheet opens and closes three ways
  const hp = room.phones[2], help = hp.d.getElementById('help');
  for (const how of ['closeHelp', 'doneHelp', 'backdrop']) {
    hp.d.getElementById('openHelp').click(); expect(!help.hidden, 'help does not open', how);
    (how === 'backdrop' ? help : hp.d.getElementById(how)).click(); expect(help.hidden, 'help does not close', how);
  }
  await click(room.host, '[data-opt="labtech"]', 'labtech on', { rev: true });
  await click(room.host, '[data-talk="60"]', '60 วิ', { rev: true });
  await startCase('g12');
  await playNight('g12');
  await playClues('g12 r1');
  // time the host's own tap at 12 players: act + view for 11 phones + host render (sync part)
  {
    const f = phoneOf(truth().forensic);
    const xs = [];
    for (let k = 0; k < 5; k++) {
      const S = truth(); const b = q(room.host, '[data-act="talkStart"]') || q(room.host, `[data-talkend="${S.talk.i}"]`);
      const t0 = process.hrtime.bigint(); b.click(); xs.push(Number(process.hrtime.bigint() - t0) / 1e6); await settle(300);
    }
    xs.sort((a, b) => a - b); room.hostClick = `median ${xs[2].toFixed(2)} ms, max ${xs[4].toFixed(2)} ms over 5 taps`;
    void f; checkAll('g12 timed taps');
  }
  // the lab sheet is long with 12: it must keep its scroll while others play
  const lt = phoneOf(truth().roles.indexOf('labtech'));
  await click(lt, '[data-ui="lab"]', 'ถามแล็บ (open)');
  await sheetSurvivesUpdate(lt, '#labS', async () => { const S = truth(), fp = phoneOf(S.forensic); await click(fp, q(fp, '[data-act="talkStart"]') ? '[data-act="talkStart"]' : `[data-talkend="${S.talk.i}"]`, 'เริ่มจับเวลา / ข้าม', { rev: true }); }, 'a turn update');
  if (q(lt, '#labS')) await click(lt, '#labS [data-ui="closeSheet"]', 'ปิด');
  await playTalk('g12 r1', { during: {
    2: async () => {
      // a phone dies for good; a newcomer asks for the seat, is refused once, then approved
      const S = truth();
      const victim = room.phones.find((p) => p.seat !== S.forensic && p.seat !== order(S)[S.talk.i] && S.roles[p.seat] !== 'murderer');
      const seat = victim.seat, role = S.roles[seat];
      kill(victim); room.phones.splice(room.phones.indexOf(victim), 1);
      await settle(20000);
      checkAll('g12 phone gone');
      expect(!truth().seats[seat] || room.host.d.querySelectorAll('.seat.off').length >= 1, 'drop not shown on host', '');
      const nc = makePhone('g12-new', `http://g12-new.test/case-online.html?room=${room.code}`, null, 'client');
      room.phones.push(nc);
      await typeAndPress(nc, 'แป้งร่ำ', 'join'); await settle(800);
      expect(qa(nc, '[data-claim]').length === 1 && q(nc, `[data-claim="${seat}"]`), 'claim list', `${qa(nc, '[data-claim]').map((b) => b.dataset.claim)}`);
      expect(!nc.recv.some((m) => m.t === 'view'), 'newcomer got a view before approval', '');
      await click(nc, `[data-claim="${seat}"]`, 'ขอที่นั่ง');
      expect(appText(nc).includes('รออนุมัติ') || appText(nc).includes('อนุมัติ'), 'claim wait screen', appText(nc).slice(0, 60));
      expect(q(room.host, '.claim') && appText(room.host).includes('แป้งร่ำ'), 'claim not on host', '');
      checkAll('g12 claim waiting');
      await click(room.host, '[data-deny]', 'ไม่ให้');
      expect(!q(room.host, '.claim') && q(nc, `[data-claim="${seat}"]`), 'deny', appText(nc).slice(0, 60));
      await click(nc, `[data-claim="${seat}"]`, 'ขอที่นั่งอีกครั้ง');
      await click(room.host, '[data-approve]', 'อนุมัติ', { rev: true });
      await settle(400);
      expect(nc.seat === seat && nc.lastView && nc.lastView.role === role, 'claim approved', `${nc.seat} ${nc.lastView && nc.lastView.role}`);
      expect(truth().seats[seat].name === 'แป้งร่ำ', 'claimed name', truth().seats[seat].name);
      checkAll('g12 claim approved');
      // another phone opens the room now: no seat is free
      const late = makePhone('g12-late', `http://g12-late.test/case-online.html?room=${room.code}`, null, 'client');
      room.phones.push(late); room.late = late;
      await typeAndPress(late, 'เอิร์ธ', 'join'); await settle(800);
      expect(appText(late).includes('ไม่มีที่นั่งว่าง'), 'no-seat screen', appText(late).slice(0, 80));
    },
  } });
  await labAsk('g12');
  // everyone with a badge guesses wrong: the badges run out
  for (let k = 0; k < 20; k++) {
    const S = truth(); if (S.phase !== 'talk') break;
    const by = S.seats.map((_, i) => i).filter((i) => S.badges[i] && phoneOf(i))[0];
    if (by == null) break;
    const m = S.roles.indexOf('murderer');
    const who = S.seats.map((_, i) => i).find((i) => i !== by && i !== S.forensic);
    let ev = S.hands[who].ev[0], wp = S.hands[who].wp[0];
    if (who === m && ev === S.sol.ev && wp === S.sol.wp) wp = S.hands[who].wp.find((x) => x !== S.sol.wp);
    await accuse(phoneOf(by), who, ev, wp, `g12 badge ${k}`);
  }
  const E = truth();
  expect(E.phase === 'end' && /ตราตำรวจหมด/.test(E.result.why), 'badges ran out', JSON.stringify(E.result));
  checkAll('g12 end');
  // back to the lobby: the phone that found no seat should now get one
  await click(room.host, '[data-act="lobby"]', 'กลับห้องรอ', { rev: true });
  await settle(12000);
  checkAll('g12 lobby again');
  // all 12 seats are still taken, so the late phone is told the room is full
  expect(appText(room.late).includes('ห้องเต็มแล้ว'), 'late phone at 12', `${room.late.label}: "${appText(room.late).slice(0, 40)}"`);
  expect(truth().seats.length === 12, 'lobby seats', `${truth().seats.length}`);
}

// ---------- run ----------
(async () => {
  const games = [['4 phones: 3 full rounds, then right guess w/o witness', game4], ['6 phones: labtech, client forensic, hunt hits witness', game6], ['8 phones: drops, host reloads, hunt misses', game8], ['12 phones: full, kick, claim seat, badges run out', game12]];
  const timings = [];
  STEP = 'css'; cssCheck();
  STEP = 'data';
  const strs = []; (function walk(x) { if (typeof x === 'string') strs.push(x); else if (x && typeof x === 'object') Object.values(x).forEach(walk); })(CASE);
  for (const t of strs) {
    if (/\uFFFD|^\s|\s$|\s\s/.test(t)) fail('data text', JSON.stringify(t));
    if (/(^|[^\u0E01-\u0E2E\u0E30-\u0E4E])[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]/.test(t)) fail('data Thai mark', JSON.stringify(t));
  }
  for (const [name, g] of games) {
    const t0 = Date.now();
    try { await g(); } catch (err) { fail('harness crashed', `${name}: ${err && err.stack ? err.stack.split('\n').slice(0, 4).join(' | ') : err}`); }
    // anything left over: errors on any phone, unexpected error replies
    for (const ph of room ? room.all().concat(PHONES.filter((p) => p.label.startsWith(room.tag))) : []) {
      if (ph.errors.length > ph.errSeen) { for (const e of ph.errors.slice(ph.errSeen)) fail('uncaught error', `${ph.label}: ${e}`); ph.errSeen = ph.errors.length; }
    }
    const errs = room ? room.phones.reduce((a, p) => a + (p.errs || 0), 0) : 0;
    const t = room ? timing(`${room.tag} (${room.all().length} windows)`) : null; if (t) timings.push(t);
    if (room && room.tag === 'g12') for (const ph of ['night', 'clues', 'talk', 'end']) { const x = timing(`  g12 ${ph}`, (p) => p === ph); if (x) timings.push(x); }
    if (room && room.tag === 'g12') { const x = timing('  g12 with a sheet open', (p, sh) => sh); if (x) timings.push(x); }
    if (room && room.hostClick) timings.push(`  ${room.tag} host tap (rules + send to every phone + host render): ${room.hostClick}`);
    console.log(`${name}: done in ${((Date.now() - t0) / 1000).toFixed(1)} s, ${errs} error replies to clients`);
    for (const ph of PHONES) if (!ph.dead) kill(ph);
    await settle(10000); REG.clear();
  }
  console.log('\nrender timing (one view message handled by a phone: gotView + render, jsdom):');
  for (const t of timings) console.log('  ' + t);
  // a direct measure: 12-player talk screen with the lab sheet open
  for (const n of NOTE) console.log('note: ' + n);
  console.log('error replies seen: ' + ([...ERRS].map(([k, n]) => `${k} ${n}x`).join(', ') || 'none'));
  console.log(`${CHECKS} expectations plus per-message and per-screen secrecy scans`);
  if (!FAIL.size) { console.log('\nall checks passed'); process.exit(0); }
  console.log('\nFAILURES');
  for (const [k, f] of FAIL) { console.log(`- ${k} (${f.n}x)`); for (const x of f.first) console.log(`    ${x}`); }
  process.exit(1);
})();
