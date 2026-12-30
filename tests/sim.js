#!/usr/bin/env node
/* Bot playtest for the online แฟ้มคดี host (assets/case-core.js).

   One host (seat 0, driven through host.local / host.localView) plus N-1 client
   bots talk over a fake transport on a virtual clock. Every message gets a
   seeded random latency (0-80 ms), so a run is fully deterministic per seed.
   Bots decide only from the views and messages they receive; the harness reads
   the host state S only to check invariants and to report.

       node tests/sim.js            full run, exit 0 when every check passes
       node tests/sim.js --quick    a few games per size
       node tests/sim.js --seed 17  one seed only (all sizes), prints details */
'use strict';
const fs = require('fs'), vm = require('vm'), path = require('path');
const ROOT = path.join(__dirname, '..');

function loadCase() {
  const src = fs.readFileSync(path.join(ROOT, 'assets', 'case-data.js'), 'utf8').replace('window.CASE', 'globalThis.CASE');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(src, ctx);
  return JSON.parse(JSON.stringify(ctx.CASE));
}
// CASE_CORE=/path/to/case-core.js runs the same checks against another copy of the core
const { make, makeHost } = require(process.env.CASE_CORE ? path.resolve(process.env.CASE_CORE) : path.join(ROOT, 'assets', 'case-core.js'));
const CASE = loadCase();
const core = make(CASE);
const NIGHT = ['close', 'bad-open', 'bad-close', 'wit-open', 'wit-close', 'open'];
const team = (r) => (r && CASE.roles[r] ? CASE.roles[r].team : null);

// ---------- small helpers ----------
function mulberry32(a) {
  a >>>= 0;
  return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickOne = (r, a) => a[Math.floor(r() * a.length)];
const clone = (x) => JSON.parse(JSON.stringify(x));

class Heap {
  constructor() { this.a = []; }
  get size() { return this.a.length; }
  less(i, j) { const x = this.a[i], y = this.a[j]; return x.time < y.time || (x.time === y.time && x.seq < y.seq); }
  push(e) { const a = this.a; a.push(e); let i = a.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (!this.less(i, p)) break; [a[i], a[p]] = [a[p], a[i]]; i = p; } }
  pop() {
    const a = this.a, top = a[0], last = a.pop();
    if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && this.less(l, m)) m = l; if (r < a.length && this.less(r, m)) m = r; if (m === i) break; [a[i], a[m]] = [a[m], a[i]]; i = m; } }
    return top;
  }
}

// ---------- failures ----------
const FAIL = new Map();   // kind -> { n, first }
let currentRun = '';
function fail(kind, detail) {
  const f = FAIL.get(kind) || { n: 0, first: [] };
  f.n += 1; if (f.first.length < 3) f.first.push(`${currentRun} :: ${detail}`);
  FAIL.set(kind, f);
}
const OBS = new Map();    // observations that are not failures
const obs = (k, n = 1) => OBS.set(k, (OBS.get(k) || 0) + n);

// ---------- the simulation of one room ----------
class Sim {
  constructor(cfg) {
    this.cfg = cfg; this.t = 0; this.q = new Heap(); this.seq = 0; this.done = false;
    const base = (cfg.seed * 2654435761) >>> 0;
    this.rLat = mulberry32(base ^ 0x1111); this.rBot = mulberry32(base ^ 0x2222);
    this.rHost = mulberry32(base ^ 0x3333); this.rChaos = mulberry32(base ^ 0x4444);
    this.bots = []; this.connId = 0; this.gameId = 0; this.gamesDone = 0;
    this.stats = { games: [], acts: 0, errs: 0, rejoinOk: 0, claimsOk: 0, conflicts: 0, garbage: 0, staleTimers: 0, timeouts: 0, events: 0 };
    const sim = this;
    this.host = makeHost(core, {
      cid: 'host-cid', name: 'โฮสต์',
      transport: { send: (conn, msg) => sim.hostSend(conn, msg), close: (conn) => sim.hostCloseConn(conn) },
      now: () => sim.t, rnd: this.rHost,
      setTimeout: (fn, ms) => sim.after(ms, () => sim.hostEvent('timer', () => {
        const S = sim.host.S, i = S.talk && S.talk.i, ph = S.phase;
        fn();
        if (S.phase === ph && S.talk && S.talk.i === i) sim.stats.staleTimers += 1; else sim.stats.timeouts += 1;
      })),
      clearTimeout: (ev) => { if (ev) ev.dead = true; },
      onChange: () => { if (sim.hostBot) sim.hostBot.poke(50 + sim.rBot() * 400); },
    });
    this.prev = this.snap();
  }
  at(time, fn) { const e = { time, seq: this.seq++, fn, dead: false }; this.q.push(e); return e; }
  after(ms, fn) { return this.at(this.t + Math.max(0, ms), fn); }
  lat() { return Math.floor(this.rLat() * 81); }
  run(maxT) {
    while (this.q.size && !this.done) {
      const e = this.q.pop(); if (e.dead) continue;
      this.t = e.time; this.stats.events += 1;
      if (this.t > maxT) { this.stuck(); return; }
      try { e.fn(); } catch (err) { fail('harness or core threw', String(err && err.stack).split('\n').slice(0, 4).join(' | ')); }
    }
    if (!this.done) this.stuck();
  }
  stuck() {
    const S = this.host.S;
    const on = S.seats.map((s, i) => (i === 0 || [...this.host.conns.values()].some((c) => c.seat === i) ? 1 : 0)).join('');
    fail('game never reached end', `phase=${S.phase} step=${S.step} round=${S.round} talk=${S.talk && S.talk.i} online=${on} t=${Math.round(this.t / 1000)}s games=${this.gamesDone}/${this.cfg.games}`);
    this.done = true;
  }

  // ----- wire: host -> client -----
  hostSend(conn, msg) {
    const wire = JSON.stringify(msg);
    if (msg.t === 'view') {
      const c = this.host.conns.get(conn);
      if (!c) fail('view sent to unknown conn', wire.slice(0, 80));
      else { checkView(this, msg.v, c.seat, wire); }
      if (conn.sentRev != null && msg.v.rev < conn.sentRev) fail('host sent a lower rev on a conn', `${conn.sentRev} -> ${msg.v.rev}`);
      conn.sentRev = msg.v.rev;
    }
    if (conn.hostClosed) return;
    const send = () => {
      let at = this.t + this.lat();
      if (!this.cfg.reorder) { at = Math.max(at, conn.lastDown || 0); conn.lastDown = at; }
      conn.maxDown = Math.max(conn.maxDown || 0, at);
      this.at(at, () => { if (conn.bot) conn.bot.recv(conn, JSON.parse(wire)); });
    };
    send();
    if (this.cfg.dup && this.rChaos() < this.cfg.dup) send();
  }
  hostCloseConn(conn) {
    conn.hostClosed = true;
    // a closed channel delivers what was already sent first, even when data may reorder
    const at = Math.max(this.t + this.lat(), (conn.maxDown || 0) + 1);
    this.at(at, () => { if (conn.bot) conn.bot.onClosed(conn); });
    // a real data channel fires its close event later; the host gets it too
    this.after(this.lat(), () => this.hostEvent('close-event', () => this.host.close(conn)));
  }
  // ----- wire: client -> host -----
  toHost(conn, msg, meta, o = {}) {
    if (!conn || conn.clientClosed) return;
    const wire = o.raw ? null : JSON.stringify(msg);
    const deliver = () => this.hostEvent('msg', () => this.host.message(conn, o.raw ? msg : JSON.parse(wire)), meta);
    const send = (extra) => {
      let at = o.at != null ? o.at : this.t + this.lat() + (extra || 0);
      if (!this.cfg.reorder && o.at == null) { at = Math.max(at, conn.lastUp || 0); conn.lastUp = at; }
      this.at(at, deliver);
    };
    send();
    if (this.cfg.dup && !o.raw && this.rChaos() < this.cfg.dup) send(Math.floor(this.rChaos() * 40));
  }

  snap() {
    const S = this.host.S;
    return { phase: S.phase, rev: S.rev, step: S.step, round: S.round, talkI: S.talk ? S.talk.i : null, seats: S.seats.length, badges: S.badges ? S.badges.slice() : null };
  }
  // Run one host-side event and check the global invariants around it.
  hostEvent(label, fn, meta) {
    const S = this.host.S, pre = this.snap();
    try { fn(); } catch (err) { fail('host threw', `${label}: ${String(err && err.stack).split('\n').slice(0, 3).join(' | ')}`); }
    const post = this.snap();
    const newGame = post.phase === 'night' && pre.phase !== 'night';
    if (newGame) {
      this.gameId += 1; this.gameSeats = S.seats.length; this.usedBadges = new Set(); this.gameStart = this.t;
      if (!['lobby', 'end'].includes(pre.phase)) fail('bad phase transition', `${pre.phase} -> night`);
    }
    if (post.rev < pre.rev) fail('S.rev went backwards', `${pre.rev} -> ${post.rev}`);
    const okNext = { lobby: ['night'], night: ['clues', 'lobby'], clues: ['talk', 'lobby'], talk: ['clues', 'hunt', 'end', 'lobby'], hunt: ['end', 'lobby'], end: ['night', 'lobby'] };
    if (pre.phase !== post.phase && !okNext[pre.phase].includes(post.phase)) fail('bad phase transition', `${pre.phase} -> ${post.phase} (${label})`);
    if (post.phase !== 'lobby' && this.gameSeats != null && post.seats !== this.gameSeats) fail('seat count changed after start', `${this.gameSeats} -> ${post.seats}`);
    if (post.phase !== 'lobby' && !newGame && post.badges) {
      post.badges.forEach((b, i) => { if (!b) this.usedBadges.add(i); else if (this.usedBadges.has(i)) fail('badge came back', `seat ${i}`); });
    }
    if (pre.phase === 'talk' && post.phase === 'talk' && pre.round === post.round) {
      const d = post.talkI - pre.talkI; if (d < 0 || d > 1) fail('talk index jumped', `${pre.talkI} -> ${post.talkI}`);
    }
    if (pre.phase === 'night' && post.phase === 'night' && !newGame) {
      const d = post.step - pre.step; if (d < 0 || d > 1) fail('night step jumped', `${pre.step} -> ${post.step}`);
    }
    if (meta && meta.kind === 'night' && pre.phase === 'night' && (post.step !== pre.step || post.phase !== 'night') && meta.basis !== pre.step) {
      fail('stale night press advanced the night', `press made at step ${meta.basis}, applied at step ${pre.step} (${meta.why || ''})`);
    }
    if (meta && meta.kind === 'talkEnd' && pre.phase === 'talk' && post.phase === 'talk' && post.talkI !== pre.talkI && meta.basis !== pre.talkI) {
      fail('stale talkEnd skipped a speaker', `ended turn seen as ${meta.basis}, applied at ${pre.talkI} (${meta.why || ''})`);
    }
    if (post.phase === 'end' && pre.phase !== 'end') this.gameOver();
    this.prev = post;
  }
  gameOver() {
    const S = this.host.S;
    const why = /3 รอบ/.test(S.result.why) ? 'rounds' : /ตราตำรวจหมด/.test(S.result.why) ? 'badges' : /ปิดปาก/.test(S.result.why) ? 'silenced-witness' : /เดาพยานผิด/.test(S.result.why) ? 'witness-safe' : 'solved';
    this.stats.games.push({ n: S.seats.length, team: S.result.team, why, round: S.round, labtech: S.roles.includes('labtech'), hostF: S.opt.hostForensic, ms: this.t - this.gameStart });
    this.gamesDone += 1;
    // every seat with a working connection must be able to see the end screen with all roles
  }
}

// ---------- what a view may hold for one seat, right now ----------
const BASE = ['v', 'rev', 'phase', 'me', 'host', 'opt', 'wins', 'seats', 'log'];
const GAME = ['role', 'forensic', 'hands', 'tiles', 'round', 'badges', 'tries', 'order', 'talk', 'labUsed', 'hasLab', 'hasWitness', 'hasAcc', 'secret'];
function checkView(sim, v, seat, wire) {
  const S = sim.host.S;
  const f = (m) => fail('view leak/incorrect', `${m} [seat ${seat} role ${S.roles ? S.roles[seat] : '-'} phase ${S.phase}]`);
  if (v.me !== seat) f(`view.me=${v.me}`);
  if (v.phase !== S.phase) f(`view.phase=${v.phase}`);
  if (v.rev !== S.rev) f(`view.rev=${v.rev} but S.rev=${S.rev}`);
  for (const s of S.seats) if (s.cid && wire.includes(s.cid)) f('a cid is in the view');
  const allowed = new Set(BASE);
  if (S.phase !== 'lobby') {
    GAME.forEach((k) => allowed.add(k));
    if (S.phase === 'night') ['step', 'stepN', 'steps', 'picked'].forEach((k) => allowed.add(k));
    if (S.phase === 'clues' && S.round > 1) ['fresh', 'freshPick', 'replaceAt'].forEach((k) => allowed.add(k));
    if (S.phase === 'hunt') ['catcher', 'caught', 'badTeam'].forEach((k) => allowed.add(k));
    if (S.phase === 'end') ['result', 'roles', 'sol', 'catcher', 'lab'].forEach((k) => allowed.add(k));
  }
  for (const k of Object.keys(v)) if (!allowed.has(k)) f(`unexpected key ${k}`);
  for (const s of v.seats) for (const k of Object.keys(s)) if (k !== 'name' && k !== 'on') f(`seat key ${k}`);
  for (const e of v.log) for (const k of Object.keys(e)) if (!['id', 'text', 'kind'].includes(k)) f(`log key ${k}`);
  if (v.seats.length !== S.seats.length) f('seat list length');
  if (S.phase === 'lobby') return;
  const role = S.roles[seat];
  if (v.role !== role) f(`own role shown as ${v.role}`);
  const bad = S.roles.map((r, i) => (team(r) === 'bad' ? i : -1)).filter((i) => i >= 0);
  const steps = NIGHT.filter((s) => !s.startsWith('wit') || S.roles.includes('witness'));
  const stepName = S.phase === 'night' ? steps[S.step] : null;
  const may = {};
  if (S.sol && ['forensic', 'murderer', 'accomplice'].includes(role)) may.sol = S.sol;
  if (S.phase === 'night' && (role === 'forensic' || role === 'murderer')) may.pick = S.pick;
  if (role === 'forensic') { may.bad = bad; may.murderer = S.roles.indexOf('murderer'); }
  if (role === 'witness' && S.sol && (S.phase !== 'night' || NIGHT.indexOf(stepName) >= NIGHT.indexOf('wit-open'))) may.bad = bad;
  const badAwake = S.phase !== 'night' || NIGHT.indexOf(stepName) >= NIGHT.indexOf('bad-open');
  if (role === 'murderer' && badAwake) may.partner = S.roles.indexOf('accomplice');
  if (role === 'accomplice' && badAwake) may.partner = S.roles.indexOf('murderer');
  if (role === 'accomplice' && !badAwake) delete may.sol;
  if (S.lab && (role === 'forensic' || (role === 'labtech' && S.lab.by === seat))) may.lab = S.lab;
  const sec = v.secret || {};
  for (const k of Object.keys(sec)) {
    if (!(k in may)) f(`secret.${k} given at ${stepName || S.phase}`);
    else if (JSON.stringify(sec[k]) !== JSON.stringify(may[k])) f(`secret.${k} has the wrong value`);
  }
  for (const k of Object.keys(may)) if (!(k in sec)) f(`secret.${k} missing`);
  if ((role === 'murderer' || role === 'accomplice') && S.phase === 'night' && stepName === 'close' && sec.partner >= 0) obs('bad team learns its partner already at night step "close" (before bad-open)');
  if (S.phase === 'hunt') {
    if (v.caught !== S.sol.who) f('hunt: caught');
    if (JSON.stringify(v.badTeam) !== JSON.stringify(bad)) f('hunt: badTeam');
  }
  if (S.phase === 'end') {
    if (JSON.stringify(v.roles) !== JSON.stringify(S.roles)) f('end: roles');
    if (JSON.stringify(v.sol) !== JSON.stringify(S.sol)) f('end: sol');
  }
  if (S.phase === 'night' && v.step !== stepName) f('night step name');
  if (v.talk && S.phase === 'talk' && v.talk.i !== S.talk.i) f('talk index');
}

// ---------- shared decision logic: uses only the bot's own view ----------
// The forensic hides the answer in the first three bullets (cause: ev%6, place: wp%6,
// first clue: murderer seat %6). Smart investigators decode the public tiles.
function hint(sol, ti) {
  if (!sol) return 0;
  if (ti === 0) return sol.ev % 6;
  if (ti === 1) return sol.wp % 6;
  if (ti === 2) return sol.who % 6;
  return (sol.ev * 7 + sol.wp * 3 + ti) % 6;
}
function candidates(v, me, only) {
  const t = v.tiles, out = [];
  const seats = v.order.filter((s) => s !== me && (!only || only.includes(s)));
  for (const s of seats) {
    if (t[2].kind === 'clue' && t[2].pick != null && s % 6 !== t[2].pick) continue;
    for (const ev of v.hands[s].ev) {
      if (t[0].pick != null && ev % 6 !== t[0].pick) continue;
      for (const wp of v.hands[s].wp) {
        if (t[1].pick != null && wp % 6 !== t[1].pick) continue;
        if (v.tries.some((x) => x.who === s && x.ev === ev && x.wp === wp)) continue;
        out.push({ who: s, ev, wp });
      }
    }
  }
  return out;
}
function randomAccuse(r, v, me) {
  const s = pickOne(r, v.order.filter((x) => x !== me));
  return { who: s, ev: pickOne(r, v.hands[s].ev), wp: pickOne(r, v.hands[s].wp) };
}

class Bot {
  constructor(sim, seatHint, cid, name, kind) {
    this.sim = sim; this.r = sim.rBot; this.cid = cid; this.name = name; this.kind = kind || 'player';
    this.seat = -1; this.v = null; this.lastRev = -1; this.conn = null; this.inflight = 0;
    this.skill = this.r(); this.thinkEv = null; this.mem = {}; this.gone = false; this.target = seatHint;
    this.helloTries = 0;
  }
  get now() { return this.sim.t; }
  connect() {
    if (this.gone) return;
    const conn = { id: ++this.sim.connId, bot: this };
    this.conn = conn; this.seat = -1;
    this.sim.hostEvent('open', () => this.sim.host.open(conn));
    this.send({ t: 'hello', cid: this.cid, name: this.name });
    this.pingLoop(conn);
  }
  pingLoop(conn) {
    this.sim.after(5000 + this.r() * 2000, () => {
      if (this.sim.done || conn !== this.conn || conn.clientClosed || conn.silent) return;
      this.send({ t: 'ping' }); this.pingLoop(conn);
    });
  }
  send(msg, meta, o) { if (this.conn && !this.conn.silent) this.sim.toHost(this.conn, msg, meta, o); }
  act(a, meta) { this.inflight = this.now; this.sim.stats.acts += 1; this.send({ t: 'act', a }, meta); }
  disconnect(silent) {
    const conn = this.conn; if (!conn) return;
    if (silent) { conn.silent = true; conn.clientClosed = true; }       // the phone just vanishes
    else { conn.clientClosed = true; this.sim.after(this.sim.lat(), () => this.sim.hostEvent('close-event', () => this.sim.host.close(conn))); }
    this.conn = null;
    if (this.thinkEv) this.thinkEv.dead = true;
  }
  onClosed(conn) {
    if (conn !== this.conn) return;
    this.conn = null;
    if (this.mem.kicked) { this.mem.kicked = false; this.sim.after(300 + this.r() * 2000, () => this.connect()); }
  }
  recv(conn, m) {
    if (conn !== this.conn) { obs('message on a stale conn dropped by the client'); return; }
    switch (m.t) {
      case 'welcome':
        if (this.mem.rejoinSeat != null) {
          const S = this.sim.host.S;
          if (m.seat !== this.mem.rejoinSeat && S.seats[this.mem.rejoinSeat] && S.seats[this.mem.rejoinSeat].cid === this.cid) fail('rejoin got a different seat', `${this.mem.rejoinSeat} -> ${m.seat}`);
          else if (m.seat === this.mem.rejoinSeat) this.sim.stats.rejoinOk += 1;
          this.mem.rejoinSeat = null;
        }
        if (this.mem.claimed != null) { if (m.seat !== this.mem.claimed) fail('claim welcomed into another seat', `${this.mem.claimed} -> ${m.seat}`); this.sim.stats.claimsOk += 1; this.mem.claimed = null; }
        this.seat = m.seat; this.inflight = 0;
        if (this.held && this.held.me === m.seat && this.held.rev >= this.lastRev) { this.lastRev = this.held.rev; this.v = this.held; this.poke(300); }
        this.held = null; break;
      case 'view': {
        const v = m.v;
        if (v.rev < this.lastRev) { if (!this.sim.cfg.reorder) fail('client saw rev go backwards', `${this.lastRev} -> ${v.rev}`); return; }
        // with unordered delivery a view may beat its welcome: hold it (only ordered runs must match)
        if (this.seat < 0 || v.me !== this.seat) {
          if (!this.sim.cfg.reorder) fail(this.seat < 0 ? 'view before welcome' : 'client got a view for another seat', `holds ${this.seat}, view.me=${v.me}`);
          else { obs('reorder runs: a view arrived before its welcome and was held'); this.held = v; }
          return;
        }
        if (v.rev > this.lastRev || !this.v) this.inflight = 0;
        this.lastRev = v.rev; this.v = v; this.poke(80 + this.r() * 900); break;
      }
      case 'err': this.sim.stats.errs += 1; this.inflight = 0; break;
      case 'started': {
        if (this.seat >= 0) break;              // a seated phone that sent a junk hello
        const free = (m.free || []).map((x) => x.seat).filter((s) => s > 0);
        if (!free.length) { if (++this.helloTries < 6) this.sim.after(8000, () => { if (this.conn === conn) this.send({ t: 'hello', cid: this.cid, name: this.name }); }); break; }
        const s = free.includes(this.target) ? this.target : pickOne(this.r, free);
        this.mem.claimed = s; this.send({ t: 'claim', seat: s, name: this.name }); break;
      }
      case 'denied': this.mem.claimed = null; this.sim.after(1500 + this.r() * 3000, () => { if (this.conn === conn && this.seat < 0) this.send({ t: 'hello', cid: this.cid, name: this.name }); }); break;
      case 'kicked': this.mem.kicked = true; this.seat = -1; this.v = null; this.lastRev = -1; break;
      case 'replaced': break;
      case 'full': this.gone = true; break;
      case 'pong': break;
      default: fail('unknown host message', JSON.stringify(m).slice(0, 80));
    }
  }
  poke(ms) {
    if (this.sim.done || !this.conn || this.gone) return;
    const at = this.now + ms;
    if (this.thinkEv && !this.thinkEv.dead && this.thinkEv.time <= at) return;
    if (this.thinkEv) this.thinkEv.dead = true;
    this.thinkEv = this.sim.at(at, () => { this.thinkEv = null; this.think(); this.poke(1200 + this.r() * 2000); });
  }
  think() {
    if (!this.v || this.seat < 0 || !this.conn) return;
    if (this.inflight && this.now - this.inflight < 2500) return;
    const d = decide(this, this.v);
    if (d) this.act(d.a, d.meta);
  }
}

// The host bot is seat 0 and acts through host.local on the same virtual clock.
class HostBot extends Bot {
  constructor(sim) { super(sim, 0, 'host-cid', 'โฮสต์', 'host'); this.seat = 0; this.conn = { host: true }; }
  connect() {}
  view() { const v = clone(this.sim.host.localView()); checkView(this.sim, v, 0, JSON.stringify(v)); return v; }
  act(a, meta) {
    this.sim.stats.acts += 1;
    let r;
    this.sim.hostEvent('local', () => { r = this.sim.host.local(a); }, meta);
    if (r && !r.ok) this.sim.stats.errs += 1;
    return r;
  }
  think() {
    const sim = this.sim, host = sim.host, cfg = sim.cfg;
    this.v = this.view();
    const v = this.v;
    // seat claims from newcomers
    for (const [cid, p] of host.pending) {
      if (this.mem['p:' + cid]) continue;
      this.mem['p:' + cid] = true;
      const yes = this.r() < 0.85;
      sim.after(400 + this.r() * 2500, () => { sim.hostEvent('approve', () => host.approve(cid, yes)); this.mem['p:' + cid] = false; });
    }
    if (v.phase === 'lobby') {
      // a stray phone (garbage test) can join an open lobby: drop extra seats that went offline
      if (v.seats.length > cfg.n) {
        const k = v.seats.findIndex((s, i) => i > 0 && !s.on);
        if (k > 0) { this.act({ t: 'kick', seat: k }); return; }
      }
      if (this.mem.kickTest && v.seats.length === cfg.n) {           // kick one player once, they come back as a new seat
        this.mem.kickTest = false; const k = 1 + Math.floor(this.r() * (cfg.n - 1));
        this.act({ t: 'kick', seat: k }); return;
      }
      if (v.seats.length === cfg.n && v.seats.every((s) => s.on)) {
        if (!this.mem.optDone) { this.mem.optDone = true; this.act({ t: 'opt', labtech: cfg.labtech, hostForensic: cfg.hostForensic, talk: pickOne(this.r, [30, 45, 60]) }); return; }
        this.act({ t: 'start' }); this.mem = { optDone: true };
      }
      return;
    }
    if (v.phase === 'end') {
      if (sim.gamesDone >= cfg.games) { sim.done = true; return; }
      if (!this.mem.endAt) this.mem.endAt = sim.t + 2000 + this.r() * 3000;
      if (sim.t < this.mem.endAt) return;
      this.mem = {};
      if (this.r() < 0.3) { this.act({ t: 'lobby' }); this.mem.optDone = false; return; }
      this.act({ t: 'start' }); return;
    }
    const d = decide(this, v);
    if (d) this.act(d.a, d.meta);
  }
  poke(ms) {
    if (this.sim.done) return;
    const at = this.now + ms;
    if (this.thinkEv && !this.thinkEv.dead && this.thinkEv.time <= at) return;
    if (this.thinkEv) this.thinkEv.dead = true;
    this.thinkEv = this.sim.at(at, () => { this.thinkEv = null; this.think(); this.poke(800 + this.r() * 1500); });
  }
}

function decide(b, v) {
  const r = b.r, me = v.me, now = b.now, mem = b.mem, sec = v.secret || {};
  const isF = v.forensic === me, isHost = me === 0;
  const mode = b.sim.cfg.mode;
  if (v.phase === 'night') {
    if (v.role === 'murderer' && v.step === 'bad-open' && sec.pick) {
      const h = v.hands[me];
      if (sec.pick.ev == null) return { a: { t: 'pick', kind: 'ev', k: pickOne(r, h.ev) } };
      if (sec.pick.wp == null) return { a: { t: 'pick', kind: 'wp', k: pickOne(r, h.wp) } };
      if (!mem.reconsidered && r() < 0.3) { mem.reconsidered = true; return { a: { t: 'pick', kind: 'ev', k: pickOne(r, h.ev) } }; }
    }
    const hostPresses = isHost && !isF;
    if (isF || hostPresses) {
      if (mem.nightSeen !== v.stepN) { mem.nightSeen = v.stepN; mem.nightAt = now + (isF ? 400 : 2500) + r() * 2500; }
      if (now < mem.nightAt) return null;
      if (v.step === 'bad-open' && isF && !(sec.pick && sec.pick.ev != null && sec.pick.wp != null)) return null;
      if (hostPresses && r() < 0.6) { mem.nightAt = now + 2000; return null; }
      mem.nightAt = now + 1500 + r() * 1500;
      return { a: { t: 'night', step: v.stepN }, meta: { kind: 'night', basis: v.stepN, why: 'bot' } };
    }
    return null;
  }
  if (v.phase === 'clues') {
    if (!isF) return null;
    if (mem.cluesAt == null || mem.cluesKey !== v.round) { mem.cluesKey = v.round; mem.cluesAt = now + 500 + r() * 1500; }
    if (now < mem.cluesAt) return null;
    mem.cluesAt = now + 300 + r() * 1200;
    if (v.round === 1) {
      const ti = v.tiles.findIndex((t) => t.pick == null);
      if (ti >= 0) return { a: { t: 'mark', ti, oi: hint(sec.sol, ti) } };
      if (!mem.remarked && r() < 0.3) { mem.remarked = true; const t2 = 3 + Math.floor(r() * 3); return { a: { t: 'mark', ti: t2, oi: Math.floor(r() * 6) } }; }
      return { a: { t: 'clues' } };
    }
    if (v.fresh != null) {
      if (v.replaceAt == null) { const opts = v.tiles.map((t, i) => (t.kind === 'clue' && i >= 3 ? i : -1)).filter((i) => i >= 0); return { a: { t: 'replace', ti: pickOne(r, opts) } }; }
      if (v.freshPick == null) return { a: { t: 'mark', ti: 'fresh', oi: Math.floor(r() * 6) } };
    }
    return { a: { t: 'clues' } };
  }
  if (v.phase === 'talk') {
    // accusations and the lab question can come at any time in the talk
    const pAcc = mode === 'passive' ? 0.0004 : mode === 'random' ? 0.008 : 0.007;
    if (v.badges[me] && r() < pAcc) {
      let c;
      const isBad = v.role === 'murderer' || v.role === 'accomplice';
      if (isBad) { c = randomAccuse(r, v, me); if (sec.sol && c.who === sec.sol.who && c.ev === sec.sol.ev && c.wp === sec.sol.wp) c = null; }
      else if (mode === 'smart' && b.skill > 0.3) {
        let only = v.role === 'witness' && sec.bad ? sec.bad : null;
        let cs = candidates(v, me, only);
        if (sec.lab && sec.lab.yes) cs = cs.filter((x) => x.who === sec.lab.who && x[sec.lab.kind] === sec.lab.k);
        if (sec.lab && !sec.lab.yes) cs = cs.filter((x) => !(x.who === sec.lab.who && x[sec.lab.kind] === sec.lab.k));
        c = cs.length ? pickOne(r, cs) : randomAccuse(r, v, me);
      } else c = randomAccuse(r, v, me);
      if (c && !isF) return { a: { t: 'accuse', who: c.who, ev: c.ev, wp: c.wp } };
    }
    if (v.role === 'labtech' && !v.labUsed && r() < 0.01) {
      const cs = mode === 'smart' ? candidates(v, me) : [];
      const c = cs.length ? pickOne(r, cs) : randomAccuse(r, v, me);
      const kind = r() < 0.5 ? 'ev' : 'wp';
      return { a: { t: 'lab', who: c.who, kind, k: c[kind] } };
    }
    const cur = v.order[v.talk.i];
    const key = v.round + ':' + v.talk.i;
    if (cur == null) {
      if (!(isF || isHost)) return null;
      if (mem.roundKey !== v.round) { mem.roundKey = v.round; mem.roundAt = now + (isF ? 800 : 3000) + r() * 3000; }
      if (now < mem.roundAt) return null;
      mem.roundAt = now + 2500;
      return { a: { t: 'round' } };
    }
    if (mem.turnKey !== key) {
      mem.turnKey = key; mem.turnAt = now; mem.startSeen = null;
      mem.afk = r() < 0.08;
      mem.speakFor = r() < 0.25 ? v.opt.talk * 1000 + 20000 : 1000 + r() * (v.opt.talk * 1000 - 1000);
    }
    if (v.talk.remain != null && mem.startSeen == null) mem.startSeen = now - (v.opt.talk * 1000 - v.talk.remain);
    if (cur === me) {
      if (v.talk.remain == null) { if (!mem.afk) return { a: { t: 'talkStart' } }; return null; }
      if (now - mem.startSeen >= mem.speakFor) return { a: { t: 'talkEnd', i: v.talk.i }, meta: { kind: 'talkEnd', basis: v.talk.i, why: 'speaker' } };
      return null;
    }
    if ((isF || isHost) && v.talk.remain == null && now - mem.turnAt > (isF ? 7000 : 11000) + r() * 4000) {
      return { a: { t: 'talkEnd', i: v.talk.i }, meta: { kind: 'talkEnd', basis: v.talk.i, why: 'skip absent speaker' } };
    }
    return null;
  }
  if (v.phase === 'hunt') {
    if (v.role !== 'murderer') return null;
    if (mem.huntAt == null) mem.huntAt = now + 1500 + r() * 5000;
    if (now < mem.huntAt) return null;
    mem.huntAt = now + 2000;
    const opts = v.order.filter((s) => !v.badTeam.includes(s));
    return { a: { t: 'silence', who: pickOne(r, opts) } };
  }
  return null;
}

// ---------- chaos ----------
function botsOnline(sim) { return sim.bots.filter((b) => b.conn && !b.gone && b.seat > 0 && b.v && b.v.order); }   // seated, holding a game view
function scheduleChaos(sim) {
  const c = sim.cfg; if (!c.chaos) return;
  const r = sim.rChaos;
  const tick = () => {
    if (sim.done) return;
    const S = sim.host.S;      // read only to decide *when* chaos makes sense; actions come from bot views
    if (S.phase !== 'lobby') {
      const k = r();
      if (k < 0.22) chaosDrop(sim, false);
      else if (k < 0.32) chaosDrop(sim, true);
      else if (k < 0.40 && !sim.mem.newcomer) chaosNewcomer(sim);
      else if (k < 0.55) chaosConflict(sim);
      else if (k < 0.75) chaosGarbage(sim);
    }
    sim.after(6000 + r() * 20000, tick);
  };
  sim.after(3000 + r() * 8000, tick);
}
function chaosDrop(sim, silent) {
  const bs = botsOnline(sim); if (!bs.length) return;
  const b = pickOne(sim.rChaos, bs), seat = b.seat;
  b.disconnect(silent);
  sim.after(300 + sim.rChaos() * (silent ? 25000 : 12000), () => { b.mem.rejoinSeat = seat; b.connect(); });
}
function chaosNewcomer(sim) {
  const bs = botsOnline(sim); if (!bs.length) return;
  sim.mem.newcomer = true;
  const old = pickOne(sim.rChaos, bs), seat = old.seat;
  old.disconnect(false); old.gone = true;           // leaves for good
  sim.after(1000 + sim.rChaos() * 6000, () => {
    const nb = new Bot(sim, seat, `new-${sim.cfg.seed}-${sim.connId}`, `ใหม่${seat}`);
    sim.bots.push(nb); nb.connect();
  });
  if (sim.rChaos() < 0.5) sim.after(20000 + sim.rChaos() * 20000, () => { old.gone = false; old.connect(); });   // comes back late: seat is taken
}
function chaosConflict(sim) {
  const r = sim.rChaos, bs = botsOnline(sim), hb = sim.hostBot;
  const hv = hb.view();
  const at = sim.t + 40;                               // one virtual instant for both
  const kind = pickOne(r, ['accuse2', 'talkEnd2', 'staleTalkEnd', 'night2', 'noIdTalkEnd', 'round2', 'lab2', 'silence2']);
  const viewOf = (b) => b.v;
  const sendAt = (b, a, meta) => { sim.stats.conflicts += 1; if (b === hb) sim.at(at, () => hb.act(a, meta)); else b.send({ t: 'act', a }, meta, { at }); };
  if (kind === 'accuse2' && hv.phase === 'talk') {
    const two = bs.filter((b) => b.v.phase === 'talk' && b.v.badges[b.seat]).slice(0, 2);
    for (const b of two) { const c = randomAccuse(r, viewOf(b), b.seat); sendAt(b, { t: 'accuse', ...c }); }
  } else if ((kind === 'talkEnd2' || kind === 'noIdTalkEnd') && hv.phase === 'talk') {
    const i = hv.talk.i, cur = hv.order[i]; if (cur == null) return;
    const sp = cur === 0 ? hb : bs.find((b) => b.seat === cur);
    const fb = hv.forensic === 0 ? hb : bs.find((b) => b.seat === hv.forensic);
    const other = fb && fb !== sp ? fb : hb !== sp ? hb : null;
    if (!sp || !other) return;
    if (kind === 'talkEnd2') { for (const b of [sp, other]) sendAt(b, { t: 'talkEnd', i }, { kind: 'talkEnd', basis: i, why: 'speaker+forensic same instant' }); }
    else { sim.stats.noIdProbe = (sim.stats.noIdProbe || 0) + 1; for (const b of [sp, other]) sendAt(b, { t: 'talkEnd' }, { kind: 'talkEnd', basis: i, why: 'two talkEnd without i, same instant' }); }
  } else if (kind === 'staleTalkEnd' && hv.phase === 'talk' && hv.talk.i > 0) {
    const fb = hv.forensic === 0 ? hb : bs.find((b) => b.seat === hv.forensic);
    if (fb) sendAt(fb, { t: 'talkEnd', i: hv.talk.i - 1 }, { kind: 'talkEnd', basis: hv.talk.i - 1, why: 'stale i' });
  } else if (kind === 'night2' && hv.phase === 'night' && hv.step !== 'bad-open') {
    const fb = hv.forensic === 0 ? hb : bs.find((b) => b.seat === hv.forensic); if (!fb) return;
    const st = hv.stepN, meta = { kind: 'night', basis: st, why: 'double night press' };
    if (fb === hb) { sendAt(hb, { t: 'night', step: st }, meta); sendAt(hb, { t: 'night', step: st }, meta); }
    else { sendAt(fb, { t: 'night', step: st }, meta); sendAt(hb, { t: 'night', step: st }, meta); }
    // the bare documented shape {t:'night'} can't be told apart when doubled: count, don't fail
    if (r() < 0.3) { sim.stats.bareNight = (sim.stats.bareNight || 0) + 1; }
  } else if (kind === 'round2' && hv.phase === 'talk') {
    const fb = hv.forensic === 0 ? null : bs.find((b) => b.seat === hv.forensic);
    sendAt(hb, { t: 'round' }); if (fb) sendAt(fb, { t: 'round' }); else sendAt(hb, { t: 'round' });
  } else if (kind === 'lab2' && hv.phase === 'talk' && hv.hasLab) {
    const lb = bs.find((b) => b.v.role === 'labtech') || (hv.role === 'labtech' ? hb : null); if (!lb) return;
    const c1 = randomAccuse(r, lb === hb ? hv : lb.v, lb.seat), c2 = randomAccuse(r, lb === hb ? hv : lb.v, lb.seat);
    sendAt(lb, { t: 'lab', who: c1.who, kind: 'ev', k: c1.ev }); sendAt(lb, { t: 'lab', who: c2.who, kind: 'wp', k: c2.wp });
  } else if (kind === 'silence2' && hv.phase === 'hunt') {
    const mb = bs.find((b) => b.v.role === 'murderer' && b.v.phase === 'hunt') || (hv.role === 'murderer' ? hb : null); if (!mb) return;
    const v = mb === hb ? hv : mb.v, opts = v.order.filter((s) => !v.badTeam.includes(s));
    sendAt(mb, { t: 'silence', who: pickOne(r, opts) }); sendAt(mb, { t: 'silence', who: pickOne(r, opts) });
  }
}
const HUGE = 'ก'.repeat(200000) + '<script>' + '\u0000'.repeat(10);
function chaosGarbage(sim) {
  const r = sim.rChaos, bs = botsOnline(sim); if (!bs.length) return;
  const b = pickOne(r, bs), v = b.v, other = pickOne(r, v.order.filter((s) => s !== b.seat)) ?? 1;
  const oh = v.hands && v.hands[other];
  const junk = [
    { t: 'act', a: { t: 'pick', kind: 'ev', k: oh ? oh.ev[0] : 0 } },
    { t: 'act', a: { t: 'pick', kind: '__proto__', k: 0 } },
    { t: 'act', a: { t: 'accuse', who: 'x', ev: null, wp: [] } },
    { t: 'act', a: { t: 'accuse', who: other, ev: 9999, wp: -1 } },
    { t: 'act', a: { t: 'accuse', who: b.seat, ev: v.hands && v.hands[b.seat] ? v.hands[b.seat].ev[0] : 0, wp: 0 } },
    { t: 'act', a: { t: 'mark', ti: 'fresh', oi: 2.5 } },
    { t: 'act', a: { t: 'mark', ti: 99, oi: 0 } },
    { t: 'act', a: { t: 'replace', ti: -1 } },
    { t: 'act', a: { t: 'lab', who: other, kind: 'constructor', k: 0 } },
    { t: 'act', a: { t: 'silence', who: 1e9 } },
    { t: 'act', a: { t: 'kick', seat: 1 } },
    { t: 'act', a: { t: 'start' } },
    { t: 'act', a: { t: 'lobby' } },
    { t: 'act', a: { t: 'opt', labtech: true, talk: 5 } },
    { t: 'act', a: { t: 'timeout' } },
    { t: 'act', a: { t: 'talkEnd', i: 'zero' } },
    { t: 'act', a: { t: 'night', step: -5 } },
    { t: 'act', a: { t: 'rename', name: HUGE } },
    { t: 'act', a: { t: HUGE } },
    { t: 'act', a: 42 },
    { t: 'act', a: null },
    { t: 'act' },
    { t: 'claim', seat: 0, name: HUGE },
    { t: 'claim', seat: 'x' },
    { t: 'nope', x: 1 },
    { t: 42 },
    { hello: true },
    [1, 2, 3],
  ];
  const raw = [   // straight objects, as if JSON were bypassed
    { t: 'act', a: { t: 'accuse', who: NaN, ev: Infinity, wp: -0 } },
    { t: 'act', a: { t: 'pick', kind: 'wp', k: NaN } },
    { t: 'act', a: { t: 'mark', ti: NaN, oi: NaN } },
    { t: 'act', a: { t: 'lab', who: NaN, kind: 'ev', k: NaN } },
    { t: 'act', a: { t: 'talkEnd', i: NaN } },
    { t: 'act', a: Object.create(null) },
    null, undefined, 'str', 7,
  ];
  sim.stats.garbage += 1;
  if (r() < 0.75) b.send(pickOne(r, junk)); else b.send(pickOne(r, raw), null, { raw: true });
  // a phone that never says hello, and one that says hello with a new cid after start
  if (r() < 0.2) {
    const conn = { id: ++sim.connId, bot: { recv() {}, onClosed() {} } };
    sim.hostEvent('open', () => sim.host.open(conn));
    sim.toHost(conn, pickOne(r, junk));
    if (r() < 0.5) { sim.toHost(conn, { t: 'hello', cid: 'junk' + sim.connId, name: HUGE }); sim.toHost(conn, { t: 'claim', seat: other, name: HUGE }); }
    sim.after(3000, () => sim.hostEvent('close-event', () => sim.host.close(conn)));
  }
}

// ---------- one room ----------
function runRoom(cfg) {
  currentRun = `n=${cfg.n} seed=${cfg.seed} lab=${cfg.labtech} hostF=${cfg.hostForensic} chaos=${cfg.chaos} mode=${cfg.mode}`;
  const sim = new Sim(cfg); sim.mem = {};
  sim.hostBot = new HostBot(sim); sim.hostBot.mem.kickTest = cfg.kickTest;
  for (let i = 1; i < cfg.n; i++) {
    const b = new Bot(sim, i, `cid-${cfg.seed}-${i}`, `P${i}`);
    sim.bots.push(b);
    sim.after(50 + i * 120 + sim.rBot() * 200, () => b.connect());
  }
  sim.hostBot.poke(500);
  // the host drops phones that went quiet (silent disconnects)
  const sweep = () => { if (sim.done) return; sim.hostEvent('sweep', () => sim.host.sweep(15000)); sim.after(5000, sweep); };
  sim.after(5000, sweep);
  scheduleChaos(sim);
  sim.run(cfg.games * 3 * 3600 * 1000);
  // every game must have reached the end screen
  if (sim.gamesDone < cfg.games && !FAIL.has('game never reached end')) fail('game never reached end', `${sim.gamesDone}/${cfg.games}`);
  return sim.stats;
}

// ---------- targeted checks for specific races ----------
function targeted() {
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok }); if (!ok) fail('targeted: ' + name, detail || ''); };
  // a synchronous little harness: transport records messages per conn
  function room(n, opt) {
    let T = 0; const timers = [];
    const box = new Map();
    const host = makeHost(core, { cid: 'H', name: 'H', now: () => T, rnd: mulberry32(7),
      transport: { send: (c, m) => { box.get(c).push(JSON.parse(JSON.stringify(m))); }, close: (c) => { c.closed = true; } },
      setTimeout: (fn, ms) => { const h = { fn, at: T + ms, dead: false }; timers.push(h); return h; },
      clearTimeout: (h) => { if (h) h.dead = true; } });
    const conns = [];
    for (let i = 1; i < n; i++) { const c = { i }; box.set(c, []); host.open(c); host.message(c, { t: 'hello', cid: 'c' + i, name: 'P' + i }); conns.push(c); }
    if (opt) host.local({ t: 'opt', ...opt });
    return { host, conns, box, timers, tick: (ms) => { T += ms; }, get T() { return T; } };
  }
  const connOf = (R, seat) => R.conns.find((c) => R.host.conns.get(c) && R.host.conns.get(c).seat === seat);
  const as = (R, seat, a) => (seat === 0 ? R.host.local(a) : R.host.message(connOf(R, seat), { t: 'act', a }));
  function toTalk(R) {
    const S = R.host.S; R.host.local({ t: 'start' });
    const m = S.roles.indexOf('murderer');
    while (S.phase === 'night') {
      if (core.view(S, S.forensic, 0).step === 'bad-open') { as(R, m, { t: 'pick', kind: 'ev', k: S.hands[m].ev[0] }); as(R, m, { t: 'pick', kind: 'wp', k: S.hands[m].wp[0] }); }
      as(R, S.forensic, { t: 'night' });
    }
    for (let ti = 0; ti < 6; ti++) as(R, S.forensic, { t: 'mark', ti, oi: 0 });
    as(R, S.forensic, { t: 'clues' });
  }
  // 1. double night press with the step guard
  {
    const R = room(6, { hostForensic: false }); R.host.local({ t: 'start' });
    const S = R.host.S; let f = S.forensic; if (f === 0) { /* host is forensic: press twice locally */ }
    const st = S.step; R.host.local({ t: 'night', step: st }); if (f === 0) R.host.local({ t: 'night', step: st }); else as(R, f, { t: 'night', step: st });
    check('double {t:night, step} advances once', S.step === st + 1, `step ${st} -> ${S.step}`);
  }
  // 2. two talkEnd without i at the same moment
  {
    const R = room(5, { hostForensic: true }); toTalk(R);
    const S = R.host.S, cur = core.order(S)[S.talk.i], i0 = S.talk.i;
    as(R, cur, { t: 'talkEnd' }); as(R, S.forensic, { t: 'talkEnd' });
    check('two talkEnd without i skip at most one speaker', S.talk.i - i0 <= 1, `i ${i0} -> ${S.talk.i}`);
    const i1 = S.talk.i; as(R, S.forensic, { t: 'talkEnd', i: i1 - 1 });
    check('stale talkEnd with old i is refused', S.talk.i === i1, `i ${i1} -> ${S.talk.i}`);
  }
  // 3. the talk timer is cleared when the turn ends early (custom setTimeout/clearTimeout)
  {
    const R = room(5, { hostForensic: true }); toTalk(R);
    const S = R.host.S;
    for (let k = 0; k < 3; k++) { const cur = core.order(S)[S.talk.i]; as(R, cur, { t: 'talkStart' }); R.tick(1000); as(R, cur, { t: 'talkEnd', i: S.talk.i }); }
    const live = R.timers.filter((h) => !h.dead).length;
    check('ended talk turns leave no live timers', live === 0, `${live} live timers after 3 early talkEnds`);
  }
  // 4. a seat claim approved after the host went back to the lobby and kicked someone
  for (const [leave, claim, kick] of [[[5], 5, 2], [[3, 4], 3, 1]]) {
    const R = room(6, { hostForensic: true }); toTalk(R);
    const S = R.host.S;
    for (let k = 0; k < 3; k++) as(R, 0, { t: 'round' }), (S.phase === 'clues' && (as(R, 0, { t: 'replace', ti: 3 }), as(R, 0, { t: 'mark', ti: 'fresh', oi: 1 }), as(R, 0, { t: 'clues' })));
    const okEnd = S.phase === 'end';
    for (const sl of leave) R.host.close(connOf(R, sl));                   // these seats leave
    const nc = { i: 'new' }; R.box.set(nc, []); R.host.open(nc); R.host.message(nc, { t: 'hello', cid: 'newbie', name: 'N' });
    R.host.message(nc, { t: 'claim', seat: claim, name: 'N' });
    R.host.local({ t: 'lobby' }); R.host.local({ t: 'kick', seat: kick });  // seats shift down
    const cids = S.seats.map((s) => s.cid);
    let threw = null; try { R.host.approve('newbie', true); } catch (e) { threw = e; }
    const stolen = S.seats.some((s, i) => s.cid === 'newbie' && cids[i] !== 'c' + claim);
    check(`approve after lobby+kick does not throw (leave ${leave}, kick ${kick})`, okEnd && !threw, threw ? String(threw) : (okEnd ? '' : 'did not reach end'));
    check(`approve after lobby+kick does not hand out a shifted seat (leave ${leave}, kick ${kick})`, !stolen, `seats now ${JSON.stringify(S.seats.map((s) => s.cid))}, before ${JSON.stringify(cids)}`);
  }
  // 5. claim names are cleaned before the host UI sees them
  {
    const R = room(5, { hostForensic: true }); toTalk(R);
    R.host.close(connOf(R, 3));
    const nc = { i: 'n' }; R.box.set(nc, []); R.host.open(nc); R.host.message(nc, { t: 'hello', cid: 'nn', name: 'x' });
    R.host.message(nc, { t: 'claim', seat: 3, name: '<img src=x onerror=alert(1)>' + 'ก'.repeat(5000) });
    const p = R.host.pending.get('nn'); const nm = p && String(p.name);
    check('pending claim name is cleaned', !!p && nm.length <= 16 && !/[<>]/.test(nm), `pending name length ${nm && nm.length}`);
  }
  return results;
}

// ---------- timing at 12 players ----------
function bench() {
  let T = 0, bytes = 0;
  const host = makeHost(core, { cid: 'H', name: 'H', now: () => T, rnd: mulberry32(3),
    transport: { send: (c, m) => { bytes += JSON.stringify(m).length; }, close() {} }, setTimeout: () => null, clearTimeout() {} });
  const conns = [];
  for (let i = 1; i < 12; i++) { const c = {}; host.open(c); host.message(c, { t: 'hello', cid: 'c' + i, name: 'ผู้เล่น' + i }); conns.push(c); }
  host.local({ t: 'opt', labtech: true }); host.local({ t: 'start' });
  const S = host.S, m = S.roles.indexOf('murderer');
  const conn = (s) => conns[s - 1];
  const as = (s, a) => (s === 0 ? host.local(a) : host.message(conn(s), { t: 'act', a }));
  while (S.phase === 'night') { if (S.step === 1) { as(m, { t: 'pick', kind: 'ev', k: S.hands[m].ev[0] }); as(m, { t: 'pick', kind: 'wp', k: S.hands[m].wp[0] }); } as(S.forensic, { t: 'night' }); }
  for (let ti = 0; ti < 6; ti++) as(S.forensic, { t: 'mark', ti, oi: 0 }); as(S.forensic, { t: 'clues' });
  const cur = core.order(S)[0];
  const N = 3000, flags = S.seats.map(() => true);
  const time = (fn) => { const t0 = process.hrtime.bigint(); fn(); return Number(process.hrtime.bigint() - t0) / 1e3; };
  for (let k = 0; k < 300; k++) as(cur, { t: 'talkStart' });          // warm up
  bytes = 0;
  const perAct = time(() => { for (let k = 0; k < N; k++) as(1, { t: 'rename', name: 'n' + (k % 9) }); }) / N;
  const bytesPerAct = bytes / N;
  const perView = time(() => { for (let k = 0; k < N; k++) for (let s = 0; s < 12; s++) core.view(S, s, T, flags); }) / (N * 12);
  const perViewJson = time(() => { for (let k = 0; k < N; k++) for (let s = 0; s < 12; s++) JSON.stringify(core.view(S, s, T, flags)); }) / (N * 12);
  return { perAct, perView, perViewJson, bytesPerAct };
}

// ---------- main ----------
function main() {
  const args = process.argv.slice(2);
  const quick = args.includes('--quick');
  const oneSeed = args.includes('--seed') ? Number(args[args.indexOf('--seed') + 1]) : null;
  const sizes = [4, 5, 6, 8, 10, 12];
  const perSize = oneSeed != null ? 1 : quick ? 4 : 40;
  const runs = [];
  let seed = 1;
  for (const n of sizes) {
    for (let k = 0; k < perSize; k++, seed++) {
      const s = oneSeed != null ? oneSeed : seed;
      const r = mulberry32(s * 977);
      runs.push({ n, seed: s, labtech: k % 2 === 1, hostForensic: k % 4 < 2, chaos: k % 3 !== 0, mode: ['smart', 'random', 'passive'][k % 3 === 0 ? (k / 3) % 3 : Math.floor(r() * 3)],
        games: 1 + Math.floor(r() * 2), dup: k % 5 === 2 ? 0.05 : 0, reorder: k % 10 === 7, kickTest: k % 7 === 3 });
    }
  }
  const only = args.includes('--only') ? args[args.indexOf('--only') + 1] : null;   // e.g. --only 6:98
  if (only) { const [n, sd] = only.split(':').map(Number); runs.splice(0, runs.length, ...runs.filter((r) => r.n === n && r.seed === sd)); globalThis.DEBUG = true; }
  const t0 = Date.now();
  const agg = { games: [], acts: 0, errs: 0, rejoinOk: 0, claimsOk: 0, conflicts: 0, garbage: 0, staleTimers: 0, timeouts: 0, events: 0, noIdProbe: 0 };
  for (const cfg of runs) {
    const st = runRoom(cfg);
    for (const k of Object.keys(agg)) if (k !== 'games') agg[k] += st[k] || 0;
    agg.games.push(...st.games);
  }
  const tg = targeted();
  const b = bench();
  // ----- summary -----
  const by = (f) => agg.games.reduce((m, g) => { const k = f(g); m[k] = (m[k] || 0) + 1; return m; }, {});
  const fmt = (o) => Object.entries(o).map(([k, v]) => `${k}:${v}`).join(' ');
  console.log(`rooms ${runs.length}, games finished ${agg.games.length} (wall ${((Date.now() - t0) / 1000).toFixed(1)}s, ${agg.events} events)`);
  console.log(`  by size     ${fmt(by((g) => g.n))}`);
  console.log(`  by outcome  ${fmt(by((g) => g.why))}  winners ${fmt(by((g) => g.team))}`);
  console.log(`  labtech ${fmt(by((g) => g.labtech))}  hostForensic ${fmt(by((g) => g.hostF))}  chaos rooms ${runs.filter((r) => r.chaos).length}  dup rooms ${runs.filter((r) => r.dup).length}  reorder rooms ${runs.filter((r) => r.reorder).length}`);
  console.log(`  actions ${agg.acts} (refused ${agg.errs}), rejoins with seat back ${agg.rejoinOk}, claims approved ${agg.claimsOk}, same-instant conflicts ${agg.conflicts}, garbage bursts ${agg.garbage}`);
  console.log(`  talk timeouts fired ${agg.timeouts}, stale timer fires ${agg.staleTimers}`);
  console.log(`targeted: ${tg.filter((x) => x.ok).length}/${tg.length} pass${tg.filter((x) => !x.ok).map((x) => `\n  FAIL ${x.name}`).join('')}`);
  console.log(`timing @12 players: action+broadcast ${b.perAct.toFixed(1)} µs (${Math.round(b.bytesPerAct)} bytes sent), view() ${b.perView.toFixed(2)} µs, view()+JSON ${b.perViewJson.toFixed(2)} µs`);
  for (const [k, n] of OBS) console.log(`note: ${k} (${n}x)`);
  if (FAIL.size) {
    console.log(`\nFAILURES (${[...FAIL.values()].reduce((s, f) => s + f.n, 0)})`);
    for (const [k, f] of FAIL) { console.log(`- ${k}: ${f.n}`); for (const d of f.first) console.log(`    ${d}`); }
    process.exitCode = 1;
  } else console.log('\nall checks passed');
}
main();
