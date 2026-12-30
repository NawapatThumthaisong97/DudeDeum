/* แฟ้มคดี art: noir silhouettes drawn in SVG so they stay original.
   Shared by the one-phone game (case.js) and the online game (case-online.js). */
window.CaseArt = (() => {
  const RIM = ['#FF4D5A', '#3B9BFF', '#FFC23D', '#2FD08A', '#C77DFF', '#FF8A3D', '#4FE0E0', '#FF6FB5', '#B8E04F', '#FFFFFF', '#8C9CFF', '#FFB0A0'];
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
  return { art, av, bullet, RIM };
})();
