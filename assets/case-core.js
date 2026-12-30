/* แฟ้มคดี online: the rules, run only on the host's phone.
   The host keeps the whole state S. Every player action comes in as an intent
   from a seat, act() checks it against the rules and changes S, and view()
   builds what one seat is allowed to know. Only views leave the host, so a
   player's phone never holds another player's secret.
   Pure apart from the random and clock functions passed in, so it runs the same
   in the browser and in node tests. */
(function (root) {
  const ROUNDS = 3, MIN = 4, MAX = 12, HAND = 4, LOG = 30;
  const NIGHT = ['close', 'bad-open', 'bad-close', 'wit-open', 'wit-close', 'open'];

  function make(C) {
    const shuffle = (a, rnd) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
    const team = (role) => (role && C.roles[role] ? C.roles[role].team : null);
    const int = (x) => (Number.isInteger(x) ? x : NaN);
    const clean = (s) => String(s == null ? '' : s).replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, 16);

    function newRoom(host) {
      return { v: 1, rev: 0, phase: 'lobby', seats: [{ cid: host.cid, name: clean(host.name) || 'เจ้าของห้อง' }],
        opt: { labtech: false, talk: 30, hostForensic: true }, wins: { good: 0, bad: 0 }, log: [], logId: 0 };
    }
    function rolesFor(S) {
      const n = S.seats.length;
      const r = ['murderer'];
      if (n >= 6) r.push('accomplice', 'witness');
      if (S.opt.labtech && n >= 5) r.push('labtech');
      while (r.length < n - 1) r.push('investigator');
      return r;
    }
    function say(S, text, kind) { S.log.push({ id: ++S.logId, text, kind: kind || 'info' }); if (S.log.length > LOG) S.log.shift(); }
    const order = (S) => { const n = S.seats.length; return Array.from({ length: n - 1 }, (_, k) => (S.forensic + 1 + k) % n); };
    const nightSteps = (S) => NIGHT.filter((s) => !s.startsWith('wit') || S.roles.includes('witness'));
    const seatOf = (S, role) => S.roles.indexOf(role);
    const nameOf = (S, i) => (S.seats[i] ? S.seats[i].name : '?');

    function deal(S, rnd) {
      const n = S.seats.length;
      const others = shuffle(rolesFor(S), rnd);
      S.forensic = S.opt.hostForensic ? 0 : Math.floor(rnd() * n);
      S.roles = []; let k = 0;
      for (let i = 0; i < n; i++) S.roles.push(i === S.forensic ? 'forensic' : others[k++]);
      const ev = shuffle(C.evidence.map((_, i) => i), rnd), wp = shuffle(C.weapons.map((_, i) => i), rnd);
      S.hands = S.seats.map((_, i) => (i === S.forensic ? null : { ev: ev.splice(0, HAND), wp: wp.splice(0, HAND) }));
      const clues = shuffle(C.clues.map((_, i) => i), rnd);
      S.tiles = [{ kind: 'cause', id: 0, pick: null }, { kind: 'place', id: Math.floor(rnd() * C.places.length), pick: null }]
        .concat(clues.splice(0, 4).map((id) => ({ kind: 'clue', id, pick: null })));
      S.deck = clues; S.fresh = null; S.freshPick = null; S.replaceAt = null;
      S.round = 1; S.badges = S.seats.map((_, i) => i !== S.forensic);
      S.tries = []; S.result = null; S.catcher = null; S.lab = null;
      S.pick = { ev: null, wp: null }; S.sol = null; S.step = 0;
      S.talk = { i: 0, endsAt: null };
      S.phase = 'night';
      say(S, `เปิดคดีใหม่ นักนิติคือ ${nameOf(S, S.forensic)}`, 'start');
    }
    function finish(S, t, why) { S.result = { team: t, why }; S.phase = 'end'; S.wins[t] = (S.wins[t] || 0) + 1; say(S, why, 'end'); }

    // act(S, seat, a, ctx) -> { ok, err }. seat is the sender's seat index, -1 for the host's own timer.
    function act(S, seat, a, ctx) {
      const now = ctx.now, rnd = ctx.rnd || Math.random;
      const isHost = seat === 0, isF = S.forensic === seat && S.phase !== 'lobby';
      const role = S.roles && seat >= 0 ? S.roles[seat] : null;
      const no = (err) => ({ ok: false, err });
      const ok = () => { S.rev += 1; return { ok: true }; };
      if (!a || typeof a.t !== 'string') return no('ไม่รู้จักคำสั่ง');
      switch (a.t) {
        // ----- lobby (host only) -----
        case 'opt': {
          if (!isHost || S.phase !== 'lobby') return no('เจ้าของห้องเท่านั้น');
          if (typeof a.labtech === 'boolean') S.opt.labtech = a.labtech;
          if (typeof a.hostForensic === 'boolean') S.opt.hostForensic = a.hostForensic;
          if ([30, 45, 60].includes(a.talk)) S.opt.talk = a.talk;
          return ok();
        }
        case 'kick': {
          const k = int(a.seat);
          if (!isHost || S.phase !== 'lobby' || !(k > 0 && k < S.seats.length)) return no('เตะไม่ได้');
          say(S, `${nameOf(S, k)} ออกจากห้อง`); S.seats.splice(k, 1); return ok();
        }
        case 'rename': {
          const nm = clean(a.name);
          if (!nm || seat < 0 || !S.seats[seat]) return no('ชื่อว่าง');
          S.seats[seat].name = nm; return ok();
        }
        case 'start': {
          if (!isHost || (S.phase !== 'lobby' && S.phase !== 'end')) return no('เริ่มไม่ได้ตอนนี้');
          if (S.seats.length < MIN) return no(`ต้องมีอย่างน้อย ${MIN} คน`);
          deal(S, rnd); return ok();
        }
        case 'lobby': {
          // the host can always stop a case, for example when a phone never comes back
          if (!isHost || S.phase === 'lobby') return no('เจ้าของห้องเท่านั้น');
          if (S.phase !== 'end') say(S, 'เจ้าของห้องยกเลิกคดีนี้', 'end');
          S.phase = 'lobby'; S.talk = { i: 0, endsAt: null }; return ok();
        }
        // ----- night -----
        case 'pick': {
          if (S.phase !== 'night' || role !== 'murderer' || nightSteps(S)[S.step] !== 'bad-open') return no('ยังเลือกไม่ได้');
          const k = int(a.k), h = S.hands[seat];
          if (a.kind === 'ev' && h.ev.includes(k)) S.pick.ev = k;
          else if (a.kind === 'wp' && h.wp.includes(k)) S.pick.wp = k;
          else return no('การ์ดนี้ไม่ใช่ของคุณ');
          return ok();
        }
        case 'night': {
          if (S.phase !== 'night' || !(isF || isHost)) return no('นักนิติเป็นคนกดถัดไป');
          // Optional guard: a phone sends the step it was looking at, so a double press
          // (forensic and host together, or a resent message) moves the night on only once.
          if (a.step != null && int(a.step) !== S.step) return no('ขั้นนี้ผ่านไปแล้ว');
          const st = nightSteps(S);
          if (st[S.step] === 'bad-open') {
            if (S.pick.ev == null || S.pick.wp == null) return no('รอฆาตกรเลือกการ์ดให้ครบก่อน');
            S.sol = { who: seatOf(S, 'murderer'), ev: S.pick.ev, wp: S.pick.wp };
          }
          if (S.step < st.length - 1) S.step += 1; else S.phase = 'clues';
          return ok();
        }
        // ----- bullets on the scene tiles -----
        case 'mark': {
          if (S.phase !== 'clues' || !isF) return no('นักนิติเท่านั้นที่วางกระสุน');
          const oi = int(a.oi);
          if (!(oi >= 0 && oi < 6)) return no('ช่องไม่ถูก');
          if (a.ti === 'fresh') { if (S.round === 1 || S.fresh == null) return no('ไม่มีแผ่นใหม่'); S.freshPick = oi; return ok(); }
          const ti = int(a.ti);
          if (S.round !== 1 || !(ti >= 0 && ti < S.tiles.length)) return no('รอบนี้วางได้เฉพาะแผ่นใหม่');
          S.tiles[ti].pick = oi; return ok();
        }
        case 'replace': {
          const ti = int(a.ti);
          if (S.phase !== 'clues' || !isF || S.round === 1 || !(ti >= 0 && ti < S.tiles.length) || S.tiles[ti].kind !== 'clue') return no('เลือกแผ่นส้มเท่านั้น');
          S.replaceAt = ti; return ok();
        }
        case 'clues': {
          if (S.phase !== 'clues' || !isF) return no('นักนิติเท่านั้น');
          if (S.round === 1) { if (S.tiles.some((t) => t.pick == null)) return no('วางให้ครบทั้ง 6 แผ่นก่อน'); }
          else if (S.fresh != null) {
            if (S.replaceAt == null || S.freshPick == null) return no('เลือกแผ่นที่จะแทนและวางกระสุนบนแผ่นใหม่ก่อน');
            S.tiles[S.replaceAt] = { kind: 'clue', id: S.fresh, pick: S.freshPick };
          }
          S.fresh = null; S.freshPick = null; S.replaceAt = null;
          S.phase = 'talk'; S.talk = { i: 0, endsAt: null };
          say(S, `รอบที่ ${S.round} เริ่ม ผลัดกันพูดได้เลย`, 'round');
          return ok();
        }
        // ----- talking -----
        case 'talkStart': {
          if (S.phase !== 'talk') return no('ยังไม่ถึงตาพูด');
          const cur = order(S)[S.talk.i];
          if (cur == null) return no('พูดครบแล้ว');
          if (seat !== cur && !isF && !isHost) return no('ยังไม่ถึงตาคุณ');
          if (S.talk.endsAt == null) S.talk.endsAt = now + S.opt.talk * 1000;
          return ok();
        }
        case 'talkEnd': case 'timeout': {
          if (S.phase !== 'talk') return no('ยังไม่ถึงตาพูด');
          const cur = order(S)[S.talk.i];
          if (cur == null) return no('พูดครบแล้ว');
          if (a.t === 'timeout') { if (seat !== -1 || S.talk.endsAt == null || now < S.talk.endsAt) return no('ยังไม่หมดเวลา'); }
          else if (seat !== cur && !isF && !isHost) return no('ยังไม่ถึงตาคุณ');
          // talkEnd must name the turn it ends: two phones ending the same turn at once
          // (speaker and forensic, or a resent message) would otherwise skip the next speaker.
          if (a.t === 'talkEnd' && int(a.i) !== S.talk.i) return no('ข้ามไปแล้ว');
          S.talk = { i: S.talk.i + 1, endsAt: null };
          return ok();
        }
        case 'round': {
          if (S.phase !== 'talk' || !(isF || isHost)) return no('นักนิติเป็นคนไปรอบต่อไป');
          if (S.round >= ROUNDS) { finish(S, 'bad', 'ครบ 3 รอบแล้วยังไม่มีใครไขคดีถูก ฆาตกรลอยนวล'); return ok(); }
          S.round += 1; S.fresh = S.deck.length ? S.deck.shift() : null; S.freshPick = null; S.replaceAt = null;
          S.phase = 'clues'; S.talk = { i: 0, endsAt: null };
          say(S, `จบรอบ ${S.round - 1} นักนิติกำลังเปิดแผ่นใหม่`, 'round');
          return ok();
        }
        case 'accuse': {
          if (S.phase !== 'talk') return no('ไขคดีได้ตอนผลัดกันพูด');
          if (!S.badges[seat]) return no('คุณใช้ตราไปแล้ว');
          const who = int(a.who), ev = int(a.ev), wp = int(a.wp);
          const h = S.hands[who];
          if (who === seat || !h || !h.ev.includes(ev) || !h.wp.includes(wp)) return no('เลือกคนกับการ์ดให้ถูก');
          S.badges[seat] = false;
          if (who === S.sol.who && ev === S.sol.ev && wp === S.sol.wp) {
            S.catcher = seat;
            say(S, `${nameOf(S, seat)} ไขคดีถูก! ฆาตกรคือ ${nameOf(S, who)}`, 'caught');
            if (S.roles.includes('witness')) { S.phase = 'hunt'; S.talk.endsAt = null; }
            else finish(S, 'good', `${nameOf(S, seat)} ไขคดีถูกทั้งคน หลักฐาน และอาวุธ`);
            return ok();
          }
          S.tries.push({ by: seat, who, ev, wp });
          say(S, `${nameOf(S, seat)} ไข ${nameOf(S, who)} · ${C.evidence[ev]} + ${C.weapons[wp]} · นักนิติตอบว่า ไม่ใช่`, 'miss');
          if (!S.badges.some(Boolean)) finish(S, 'bad', 'ตราตำรวจหมดทุกใบแล้ว ไม่มีใครไขคดีถูก ฆาตกรลอยนวล');
          return ok();
        }
        case 'lab': {
          if (S.phase !== 'talk' || role !== 'labtech' || S.lab) return no('ถามได้ครั้งเดียว');
          const who = int(a.who), k = int(a.k), h = S.hands[who];
          if (!h || !(a.kind === 'ev' || a.kind === 'wp') || !h[a.kind].includes(k)) return no('เลือกการ์ดบนโต๊ะ');
          S.lab = { by: seat, who, kind: a.kind, k, yes: S.sol.who === who && S.sol[a.kind] === k };
          say(S, 'ช่างเทคนิคแล็บถามนักนิติไปแล้ว 1 ครั้ง', 'info');
          return ok();
        }
        case 'silence': {
          if (S.phase !== 'hunt' || role !== 'murderer') return no('ฆาตกรเป็นคนเลือก');
          const w = int(a.who);
          if (!(w >= 0 && w < S.seats.length) || team(S.roles[w]) !== 'good' || w === S.forensic) return no('เลือกคนในฝ่ายดี');
          if (S.roles[w] === 'witness') finish(S, 'bad', `ฝ่ายร้ายปิดปาก ${nameOf(S, w)} ได้ถูกตัว พยานหายไป คดีพลิก`);
          else finish(S, 'good', `${nameOf(S, S.catcher)} ไขคดีถูก และฝ่ายร้ายเดาพยานผิด พยานตัวจริงคือ ${nameOf(S, seatOf(S, 'witness'))}`);
          return ok();
        }
        default: return no('ไม่รู้จักคำสั่ง');
      }
    }

    // What one seat may know. Hands and bullets are public, as on a real table.
    function view(S, seat, now, online) {
      const v = { v: S.v, rev: S.rev, phase: S.phase, me: seat, host: seat === 0, opt: S.opt, wins: S.wins,
        seats: S.seats.map((s, i) => ({ name: s.name, on: online ? !!online[i] : true })), log: S.log };
      if (S.phase === 'lobby') return v;
      const role = S.roles[seat];
      Object.assign(v, { role, forensic: S.forensic, hands: S.hands, tiles: S.tiles, round: S.round, badges: S.badges, tries: S.tries,
        order: order(S), talk: { i: S.talk.i, remain: S.talk.endsAt == null ? null : Math.max(0, S.talk.endsAt - now) },
        labUsed: !!S.lab, hasLab: S.roles.includes('labtech'), hasWitness: S.roles.includes('witness'), hasAcc: S.roles.includes('accomplice') });
      if (S.phase === 'night') { v.step = nightSteps(S)[S.step]; v.stepN = S.step; v.steps = nightSteps(S).length; v.picked = S.pick.ev != null && S.pick.wp != null; }
      if (S.phase === 'clues' && S.round > 1) { v.fresh = S.fresh; v.freshPick = S.freshPick; v.replaceAt = S.replaceAt; }
      const s = {};
      if (role === 'forensic') {
        if (S.sol) s.sol = S.sol;
        s.bad = S.roles.map((r, i) => (team(r) === 'bad' ? i : -1)).filter((i) => i >= 0); s.murderer = seatOf(S, 'murderer');
        if (S.phase === 'night') s.pick = S.pick;
        if (S.lab) s.lab = S.lab;
      }
      // the bad team sees each other once their eyes open at night
      const badAwake = S.phase !== 'night' || NIGHT.indexOf(nightSteps(S)[S.step]) >= NIGHT.indexOf('bad-open');
      if (role === 'murderer') { if (S.phase === 'night') s.pick = S.pick; if (S.sol) s.sol = S.sol; if (badAwake) s.partner = seatOf(S, 'accomplice'); }
      if (role === 'accomplice' && badAwake) { s.partner = seatOf(S, 'murderer'); if (S.sol) s.sol = S.sol; }
      if (role === 'witness' && S.sol && (S.phase !== 'night' || NIGHT.indexOf(nightSteps(S)[S.step]) >= NIGHT.indexOf('wit-open'))) {
        s.bad = S.roles.map((r, i) => (team(r) === 'bad' ? i : -1)).filter((i) => i >= 0);
      }
      if (role === 'labtech' && S.lab) s.lab = S.lab;
      v.secret = s;
      if (S.phase === 'hunt') { v.catcher = S.catcher; v.caught = S.sol.who; v.badTeam = S.roles.map((r, i) => (team(r) === 'bad' ? i : -1)).filter((i) => i >= 0); }
      if (S.phase === 'end') { v.result = S.result; v.roles = S.roles; v.sol = S.sol; v.catcher = S.catcher; v.lab = S.lab; }
      return v;
    }
    // ms until the host must fire a talk timeout, or null
    function nextTimer(S, now) { return S.phase === 'talk' && S.talk.endsAt != null ? Math.max(0, S.talk.endsAt - now) : null; }

    return { MIN, MAX, ROUNDS, newRoom, act, view, nextTimer, order, clean };
  }

  // ---------- the host: seats, connections and broadcasting, transport agnostic ----------
  // transport: { send(conn, msg), close(conn) }. Messages are plain JSON objects.
  function makeHost(core, opts) {
    const now = opts.now || (() => Date.now());
    const rnd = opts.rnd || Math.random;
    const S = opts.state || core.newRoom({ cid: opts.cid, name: opts.name });
    const conns = new Map();          // conn -> { cid, seat, last }
    const pending = new Map();        // cid -> { conn, name, seat }  seat claims waiting for the host
    let timer = null, onChange = opts.onChange || (() => {});
    // clear with the same clock that set the timer: a custom setTimeout needs its own clearTimeout
    const clearT = opts.clearTimeout || clearTimeout;
    const seatOfCid = (cid) => S.seats.findIndex((s) => s.cid === cid);
    const online = () => S.seats.map((s, i) => i === 0 || [...conns.values()].some((c) => c.seat === i));
    function sendView(conn, c) { opts.transport.send(conn, { t: 'view', v: core.view(S, c.seat, now(), online()) }); }
    function broadcast() {
      // seat claims are for a case in progress; back in the lobby they are refused
      if (S.phase === 'lobby') for (const [id, p] of pending) { pending.delete(id); opts.transport.send(p.conn, { t: 'denied' }); }
      for (const [conn, c] of conns) if (c.seat >= 0) sendView(conn, c);
      arm(); onChange(S);
    }
    function arm() {
      if (timer != null) clearT(timer); timer = null;
      const ms = core.nextTimer(S, now());
      if (ms != null) timer = (opts.setTimeout || setTimeout)(() => { const r = core.act(S, -1, { t: 'timeout' }, { now: now(), rnd }); if (r.ok) broadcast(); }, ms + 30);
    }
    function freeSeats() { const on = online(); return S.seats.map((s, i) => ({ seat: i, name: s.name })).filter((x) => !on[x.seat]); }
    const api = {
      S, conns, pending,
      local(a) {
        const kicked = a && a.t === 'kick' ? Number(a.seat) : null;
        const r = core.act(S, 0, a, { now: now(), rnd });
        if (r.ok && kicked != null) {
          for (const [k, o] of conns) {
            if (o.seat === kicked) { opts.transport.send(k, { t: 'kicked' }); opts.transport.close(k); conns.delete(k); }
            else if (o.seat > kicked) { o.seat -= 1; opts.transport.send(k, { t: 'welcome', seat: o.seat }); }  // tell shifted phones their new seat
          }
        }
        if (r.ok) broadcast();
        return r;
      },
      localView() { return core.view(S, 0, now(), online()); },
      open(conn) { conns.set(conn, { cid: null, seat: -1, last: now() }); },
      close(conn) {
        const c = conns.get(conn); conns.delete(conn);
        if (c && c.cid) pending.delete(c.cid);
        if (c && c.seat >= 0) broadcast();
      },
      approve(cid, yes) {
        const p = pending.get(cid); if (!p) return; pending.delete(cid);
        const c = conns.get(p.conn); if (!c) return;
        // a claim is for a game in progress: refuse it if the host has gone back to the lobby
        // since (a kick there shifts seat numbers) or the seat is gone or taken
        if (!yes || S.phase === 'lobby' || !S.seats[p.seat] || online()[p.seat]) { opts.transport.send(p.conn, { t: 'denied' }); onChange(S); return; }
        S.seats[p.seat].cid = cid; if (p.name) S.seats[p.seat].name = core.clean(p.name) || S.seats[p.seat].name;
        c.seat = p.seat; S.rev += 1;
        opts.transport.send(p.conn, { t: 'welcome', seat: c.seat }); broadcast();
      },
      message(conn, m) {
        const c = conns.get(conn); if (!c || !m || typeof m !== 'object') return;
        c.last = now();
        if (m.t === 'ping') { opts.transport.send(conn, { t: 'pong' }); return; }
        if (m.t === 'hello') {
          const cid = String(m.cid || '').slice(0, 40); if (!cid) return;
          c.cid = cid;
          let seat = seatOfCid(cid);
          if (seat === 0) { opts.transport.send(conn, { t: 'denied', why: 'host' }); return; }
          if (seat > 0) {
            for (const [k, o] of conns) if (k !== conn && o.seat === seat) { o.seat = -1; opts.transport.send(k, { t: 'replaced' }); opts.transport.close(k); conns.delete(k); }
            c.seat = seat;
          } else if (S.phase === 'lobby') {
            if (S.seats.length >= core.MAX) { opts.transport.send(conn, { t: 'full' }); return; }
            S.seats.push({ cid, name: core.clean(m.name) || `เพื่อน ${S.seats.length + 1}` }); c.seat = S.seats.length - 1; S.rev += 1;
          } else {
            opts.transport.send(conn, { t: 'started', free: freeSeats() }); return;
          }
          opts.transport.send(conn, { t: 'welcome', seat: c.seat }); broadcast(); return;
        }
        if (m.t === 'claim') {
          if (!c.cid || c.seat >= 0 || S.phase === 'lobby') return;
          const seat = Number(m.seat);
          if (!freeSeats().some((x) => x.seat === seat) || seat === 0) { opts.transport.send(conn, { t: 'started', free: freeSeats() }); return; }
          pending.set(c.cid, { conn, name: core.clean(m.name), seat }); onChange(S); return;  // cleaned before the host UI shows it
        }
        if (m.t === 'act') {
          if (c.seat < 0) return;
          const a = m.a || {};
          if (a.t === 'timeout') return;  // only the host's clock may time out a talk turn
          const r = core.act(S, c.seat, a, { now: now(), rnd });
          if (r.ok) broadcast(); else { opts.transport.send(conn, { t: 'err', m: r.err }); sendView(conn, c); }
        }
      },
      sweep(ms) { for (const [conn, c] of conns) if (now() - c.last > ms) { opts.transport.close(conn); api.close(conn); } },
      arm,
    };
    arm();
    return api;
  }

  const lib = { make, makeHost };
  if (typeof module === 'object' && module.exports) module.exports = lib; else root.CaseCore = lib;
})(typeof window !== 'undefined' ? window : globalThis);
