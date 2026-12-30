/* แฟ้มคดี online: phone-to-phone links with WebRTC through PeerJS.
   PeerJS's free public server only introduces the phones to each other; after that
   the game data goes directly between phones. Nobody needs an account.
   The host listens on a fixed id made from the room code, so a host who reloads
   the page gets the same room back, and players reconnect by themselves. */
window.CaseNet = (() => {
  const PREFIX = 'dudedeum-case-';
  const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  const PING = 4000, QUIET = 13000;
  const newCode = () => Array.from({ length: 5 }, () => ALPHA[Math.floor(Math.random() * ALPHA.length)]).join('');
  const okCode = (c) => /^[A-Z0-9]{5}$/.test(c || '');
  const hasPeer = () => typeof window.Peer === 'function';
  // STUN finds a direct path; the TURN relays (PeerJS's free ones, UDP and TCP) carry the data
  // when two networks cannot reach each other directly, for example phone data and Wi-Fi.
  const OPTS = { debug: 0, config: { iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: ['turn:eu-0.turn.peerjs.com:3478', 'turn:us-0.turn.peerjs.com:3478', 'turn:eu-0.turn.peerjs.com:3478?transport=tcp', 'turn:us-0.turn.peerjs.com:3478?transport=tcp'], username: 'peerjs', credential: 'peerjsp' },
  ] } };
  const logs = [];
  const log = (m) => { logs.push(`${new Date().toISOString().slice(11, 19)} ${m}`); if (logs.length > 40) logs.shift(); if (window.CaseNetLog) window.CaseNetLog(logs); };
  function watch(conn, who) {
    const pc = conn.peerConnection; if (!pc) return;
    pc.addEventListener('iceconnectionstatechange', () => log(`${who} ice ${pc.iceConnectionState}`));
    pc.addEventListener('icecandidate', (e) => { if (e.candidate) log(`${who} cand ${(e.candidate.candidate.split(' ')[7] || '?')} ${e.candidate.protocol || ''}`); });
  }

  // host side: h = { open(conn), message(conn, msg), close(conn), status(s) }
  function host(code, h) {
    let peer = null, dead = false, tries = 0;
    function boot() {
      if (dead) return;
      peer = new window.Peer(PREFIX + code, OPTS);
      peer.on('open', () => { tries = 0; log('host open'); h.status('open'); });
      peer.on('connection', (conn) => {
        let gone = false;
        const bye = () => { if (!gone) { gone = true; h.close(conn); } };
        log('host incoming'); setTimeout(() => watch(conn, 'host'), 0);
        conn.on('open', () => { log('host conn open'); h.open(conn); });
        conn.on('data', (d) => h.message(conn, d));
        conn.on('close', bye); conn.on('error', bye);
        if (conn.peerConnection) conn.peerConnection.addEventListener('iceconnectionstatechange', () => { if (['failed', 'closed'].includes(conn.peerConnection.iceConnectionState)) { try { conn.close(); } catch (e) { /* gone */ } bye(); } });
      });
      peer.on('disconnected', () => { if (dead) return; h.status('reconnecting'); setTimeout(() => { if (!dead && peer && !peer.destroyed && peer.disconnected) { try { peer.reconnect(); } catch (e) { /* retry below */ } } }, 1500); });
      peer.on('error', (e) => {
        if (dead) return;
        log(`host error ${e.type}`);
        if (e.type === 'unavailable-id') {
          // the server still remembers our last visit; it lets go of the id after a short while
          h.status('waiting-id'); try { peer.destroy(); } catch (x) { /* fine */ }
          if (++tries < 40) setTimeout(boot, 3000); else h.status('failed');
        } else if (e.type === 'browser-incompatible') h.status('unsupported');
        else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) {
          h.status('reconnecting');
          if (peer.destroyed) setTimeout(boot, 3000);
        }
      });
    }
    boot();
    return {
      send(conn, msg) { try { if (conn.open) conn.send(msg); } catch (e) { /* dropped; the phone will ask again */ } },
      close(conn) { try { conn.close(); } catch (e) { /* already closed */ } },
      destroy() { dead = true; try { peer.destroy(); } catch (e) { /* fine */ } },
    };
  }

  // player side: h = { status(s), message(msg), opened() }. Reconnects until stop().
  function join(code, h) {
    let peer = null, conn = null, dead = false, last = 0, pinger = null, retry = null;
    function later(fn, ms) { clearTimeout(retry); retry = setTimeout(fn, ms); }
    function dial() {
      if (dead) return;
      // fix: a dial supersedes a retry still scheduled. After peer.reconnect() both the 'open'
      // event and the 2 s retry dialled, and the second closed the link the first had just opened.
      clearTimeout(retry);
      if (!peer || peer.destroyed) { boot(); return; }
      if (peer.disconnected) { try { peer.reconnect(); } catch (e) { /* boot later */ } later(dial, 2000); return; }
      h.status('connecting');
      try { if (conn) conn.close(); } catch (e) { /* fine */ }
      const c = peer.connect(PREFIX + code, { reliable: true, serialization: 'json' });
      conn = c; log('dial'); setTimeout(() => watch(c, 'me'), 0);
      const fail = () => { if (conn !== c || dead) return; conn = null; h.status('lost'); later(dial, 2000); };
      c.on('open', () => { if (conn !== c) return; last = Date.now(); h.status('online'); h.opened(); });
      c.on('data', (d) => { if (conn !== c) return; last = Date.now(); h.message(d); });
      c.on('close', fail); c.on('error', fail);
      // a connection that never opens: try again
      setTimeout(() => { if (conn === c && !c.open) { try { c.close(); } catch (e) { /* fine */ } fail(); } }, 15000);
    }
    function boot() {
      try { if (peer) peer.destroy(); } catch (e) { /* fine */ }
      peer = new window.Peer(OPTS);
      peer.on('open', () => dial());
      peer.on('error', (e) => {
        if (dead) return;
        log(`error ${e.type}`);
        if (e.type === 'peer-unavailable') { h.status('nohost'); conn = null; later(dial, 3000); }
        else if (e.type === 'browser-incompatible') h.status('unsupported');
        else { h.status('lost'); later(() => (peer.destroyed ? boot() : dial()), 3000); }
      });
      peer.on('disconnected', () => { if (!dead && !(conn && conn.open)) later(dial, 2000); });
    }
    pinger = setInterval(() => {
      if (dead || !conn || !conn.open) return;
      try { conn.send({ t: 'ping' }); } catch (e) { /* noticed below */ }
      if (Date.now() - last > QUIET) { const c = conn; conn = null; try { c.close(); } catch (e) { /* fine */ } h.status('lost'); dial(); }
    }, PING);
    boot();
    const wake = () => { if (!dead && document.visibilityState === 'visible' && !(conn && conn.open)) dial(); };
    document.addEventListener('visibilitychange', wake);
    return {
      send(msg) { try { if (conn && conn.open) { conn.send(msg); return true; } } catch (e) { /* fall through */ } return false; },
      stop() { dead = true; clearInterval(pinger); clearTimeout(retry); document.removeEventListener('visibilitychange', wake); try { peer.destroy(); } catch (e) { /* fine */ } },
    };
  }
  return { host, join, newCode, okCode, hasPeer, logs };
})();
