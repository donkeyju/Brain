/* =========================================================
   북 장단 따라 치기 (카테고리: 기억력)
   북·장구·징·꽹과리·소고가 차례로 소리를 내며 반짝여요. 끝나면 같은 차례로 쳐요.
   (차례를 기억하는 능력 = 작업 기억. "코르시 블록 따라 하기"와 같은 원리)
   - 1~2단계: 악기 3개, 3~4번 치기
   - 3단계: 악기 4개, 5번
   - 4단계: 악기 5개, 6번
   - 5단계: 6번 그대로 치기, 또는 4번 "거꾸로" 치기 (마지막에 울린 것부터)
   소리를 꺼도 반짝임만 보고 할 수 있어요. 보기 단계가 있어서 "한 번 더 보기"를 쓸 수 있어요.
   점수: 차례마다 맞게 친 수의 비율. 모두 맞아야 "맞았어요".
   기록: 장단(차례), 친 차례, 처음 틀린 자리, 치는 사이 시간
   ========================================================= */
(function () {
  /* 난이도 표   inst: 악기 수   len: 치는 수   rev: 거꾸로 치기 수(0이면 안 나와요)   beatMs: 한 번 울리는 간격 */
  const LEVELS = {
    1: { types: ['forward'],            inst: 3, len: 3, rev: 0, beatMs: 1000 },
    2: { types: ['forward'],            inst: 3, len: 4, rev: 0, beatMs: 950 },
    3: { types: ['forward'],            inst: 4, len: 5, rev: 0, beatMs: 900 },
    4: { types: ['forward'],            inst: 5, len: 6, rev: 0, beatMs: 850 },
    5: { types: ['forward', 'reverse'], inst: 5, len: 6, rev: 4, beatMs: 850 },
  };
  const TYPE_NAME = { forward: '그대로', reverse: '거꾸로' };
  /* 악기: 이름, 받침 색, 테두리 색 */
  const INST = [
    { id: 'buk', name: '북', bg: '#FBE1DA', ed: '#C8553D' },
    { id: 'janggu', name: '장구', bg: '#DCE8F6', ed: '#3B6EA8' },
    { id: 'jing', name: '징', bg: '#F8ECCB', ed: '#B5862A' },
    { id: 'kkwaeng', name: '꽹과리', bg: '#E3F1DE', ed: '#4F8A45' },
    { id: 'sogo', name: '소고', bg: '#EDE4F6', ed: '#7A5AA8' },
  ];
  const SVG = {
    buk: '<ellipse cx="30" cy="46" rx="21" ry="6" fill="#8E3A28"/><rect x="9" y="17" width="42" height="29" fill="#C8553D"/><path d="M9 22 H51 M9 41 H51" stroke="#F2C14E" stroke-width="2.5"/><ellipse cx="30" cy="17" rx="21" ry="7" fill="#F3E3C3" stroke="#8E3A28" stroke-width="2.5"/><circle cx="14" cy="31" r="1.8" fill="#F2C14E"/><circle cx="22" cy="31" r="1.8" fill="#F2C14E"/><circle cx="30" cy="31" r="1.8" fill="#F2C14E"/><circle cx="38" cy="31" r="1.8" fill="#F2C14E"/><circle cx="46" cy="31" r="1.8" fill="#F2C14E"/>',
    janggu: '<path d="M8 14 L27 26 V34 L8 46 Z M52 14 L33 26 V34 L52 46 Z" fill="#3B6EA8"/><rect x="26" y="26" width="8" height="8" fill="#2A5283"/><path d="M8 16 L20 44 L32 16 L44 44 L52 16" stroke="#F3E3C3" stroke-width="1.6" fill="none"/><ellipse cx="8" cy="30" rx="4.5" ry="17" fill="#F3E3C3" stroke="#2A5283" stroke-width="2"/><ellipse cx="52" cy="30" rx="4.5" ry="17" fill="#F3E3C3" stroke="#2A5283" stroke-width="2"/>',
    jing: '<path d="M14 6 H46" stroke="#7A5A2A" stroke-width="3" stroke-linecap="round"/><path d="M22 6 L26 12 M38 6 L34 12" stroke="#7A5A2A" stroke-width="2"/><circle cx="30" cy="34" r="23" fill="#D9A93E" stroke="#8F6A1C" stroke-width="3"/><circle cx="30" cy="34" r="16" fill="none" stroke="#B5862A" stroke-width="2"/><circle cx="30" cy="34" r="6" fill="#B5862A"/>',
    kkwaeng: '<circle cx="26" cy="32" r="17" fill="#E2C467" stroke="#9C7E22" stroke-width="3"/><circle cx="26" cy="32" r="10" fill="none" stroke="#C3A23E" stroke-width="2"/><path d="M40 16 L54 4" stroke="#7A5A2A" stroke-width="3.5" stroke-linecap="round"/><circle cx="40" cy="17" r="4.5" fill="#7A5A2A"/><path d="M14 46 Q8 54 4 56" stroke="#C8553D" stroke-width="2.5" fill="none"/>',
    sogo: '<path d="M30 46 V58" stroke="#7A5A2A" stroke-width="4" stroke-linecap="round"/><circle cx="30" cy="27" r="19" fill="#C8553D"/><circle cx="30" cy="27" r="15" fill="#F3E3C3"/><path d="M30 13 A14 14 0 0 1 44 27 L30 27 Z" fill="#3B6EA8" opacity=".85"/><path d="M30 41 A14 14 0 0 1 16 27 L30 27 Z" fill="#F2C14E" opacity=".9"/>',
  };
  const instSVG = (k, s) => `<svg viewBox="0 0 60 60" width="${s}" height="${s}" aria-hidden="true">${SVG[INST[k].id]}</svg>`;

  /* ---------- 악기 소리 (Web Audio로 만든 단순한 소리) ---------- */
  function hitSound(k) {
    if (!Sound.on || !Sound.ctx) return;
    const ctx = Sound.ctx, t0 = ctx.currentTime;
    const tone = (type, f1, f2, vol, dur, delay) => {
      const o = ctx.createOscillator(), g = ctx.createGain(), t = t0 + (delay || 0);
      o.type = type; o.frequency.setValueAtTime(f1, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur * 0.8);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
    };
    const noise = (vol, dur, hp) => {
      const n = Math.floor(ctx.sampleRate * dur), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      f.type = 'highpass'; f.frequency.value = hp; g.gain.value = vol;
      src.buffer = buf; src.connect(f).connect(g).connect(ctx.destination); src.start(t0);
    };
    try {
      const id = INST[k].id;
      if (id === 'buk') { tone('sine', 110, 55, 0.6, 0.45); noise(0.08, 0.06, 800); }                 // 둥
      else if (id === 'janggu') { tone('sine', 210, 140, 0.4, 0.28); noise(0.12, 0.05, 2500); }     // 덩
      else if (id === 'jing') { [131, 196, 262].forEach((f, i) => tone('sine', f, f * 0.98, 0.22 / (i + 1), 1.1)); }   // 징~
      else if (id === 'kkwaeng') { tone('square', 1180, 1100, 0.06, 0.22); tone('triangle', 1760, 1650, 0.1, 0.25); noise(0.05, 0.08, 5000); }  // 깽
      else { tone('triangle', 420, 300, 0.3, 0.16); noise(0.1, 0.04, 3000); }                     // 소고 딱
    } catch (e) {}
  }

  function buildRound(level, seed, hist) {
    const rng = mulberry32(seed), cfg = LEVELS[level];
    const type = pickType(rng, cfg.types, hist.typeHistory);
    const len = type === 'reverse' ? cfg.rev : cfg.len;
    const prev = (hist.prevAnswers || []).join('');
    let seq;
    for (let t = 0; t < 200; t++) {
      seq = range(len).map(() => Math.floor(rng() * cfg.inst));
      const triple = seq.some((v, k) => k >= 2 && v === seq[k - 1] && v === seq[k - 2]);       // 같은 악기 세 번 연달아는 빼요
      const used = new Set(seq).size >= Math.min(cfg.inst, len, 3);                            // 악기를 고르게
      if (!triple && used && seq.join('') !== prev) break;
    }
    const answer = type === 'reverse' ? seq.slice().reverse() : seq.slice();
    return { seed, level, type, inst: cfg.inst, beatMs: cfg.beatMs, seq, answer };
  }

  /* ---------- 화면 ---------- */
  const U = { picks: [], times: [], clears: 0 };
  function padW(n) { return n <= 3 ? 150 : (n === 4 ? 124 : 102); }
  function render(r, enabled) {
    const w = padW(r.inst);
    $('#arena').innerHTML = `<div class="dr-beats" id="dr-beats">${r.answer.map((_, k) => `<span class="dr-beat" id="dr-bt${k}">${k + 1}</span>`).join('')}</div>
      <div class="dr-pads">${range(r.inst).map(k => `<button type="button" class="dr-pad" id="dr-p${k}" data-action="game" data-op="hit" data-value="${k}" ${enabled ? '' : 'disabled'}
        style="width:${w}px;background:${INST[k].bg};border-color:${INST[k].ed};--ed:${INST[k].ed}">${instSVG(k, Math.round(w * 0.62))}<span class="dr-name">${INST[k].name}</span></button>`).join('')}</div>
      ${enabled ? '<button type="button" class="dr-clear" data-action="game" data-op="clear">처음부터 다시 치기</button>' : ''}`;
  }
  function flash(k, ms) {
    const el = $('#dr-p' + k); if (!el) return;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    later(() => el.classList.remove('on'), ms);
  }
  function markBeat(k, cls) { const el = $('#dr-bt' + k); if (el) { el.className = 'dr-beat ' + cls; } }

  /* ---------- 공통 진행기(app.js)에 알려주는 놀이 정보 ---------- */
  const pad = (k, s) => `<span style="display:inline-flex;flex-direction:column;align-items:center;justify-content:center;width:${s}px;height:${s + 14}px;border-radius:14px;background:${INST[k].bg};border:3px solid ${INST[k].ed}">${instSVG(k, s - 16)}<b style="font:900 13px 'Noto Sans KR';color:#2B2520">${INST[k].name}</b></span>`;
  registerGame({
    id: 'drum', category: 'memory', name: '북 장단 따라 치기', short: '울린 차례를 기억해서<br>같은 차례로 쳐요',
    thumb() { return `<div style="position:absolute;left:10px;top:18px;display:flex;gap:6px">${pad(0, 44)}${pad(1, 44)}${pad(2, 44)}</div>`; },
    ruleCards() {
      return [
        [`<div style="position:absolute;left:0;right:0;top:2px;display:flex;justify-content:center;gap:6px">${pad(0, 46)}<span style="filter:drop-shadow(0 0 6px #F2B33D)">${pad(2, 46)}</span>${pad(1, 46)}</div>`, '악기가 차례로<br>울리며 반짝여요'],
        [`<div style="position:absolute;left:0;right:0;top:10px;text-align:center;font:900 22px 'Noto Sans KR';color:#1F5F6B">징 → 북 → 장구</div>`, '울린 차례를<br>기억해요'],
        [`<div style="position:absolute;left:0;right:0;top:2px;display:flex;justify-content:center;gap:6px">${pad(2, 46)}${pad(0, 46)}${pad(1, 46)}</div><div style="position:absolute;left:58px;top:30px">${ICON.finger}</div>`, '같은 차례로<br>쳐요'],
      ];
    },
    ruleTalk: '북과 장구, 징이 차례로 울리며 반짝여요. 울린 차례를 잘 기억했다가, 끝나면 같은 차례로 눌러 쳐 주세요.',
    buildRound,
    readyInfo(r) {
      const cfg = LEVELS[r.level];
      return { chip: `문제 ${roundsOf(this)}개`, title: '북 장단 따라 치기를 시작해요', sub: `악기 ${cfg.inst}개가 ${cfg.len}번 울려요.<br>${cfg.rev ? '"거꾸로"는 마지막에 울린 것부터 쳐요' : '울린 차례를 잘 기억하세요'}`,
        body: `<div style="display:flex;gap:8px">${range(cfg.inst).map(k => pad(k, 58)).join('')}</div>`,
        talk: '북 장단 따라 치기를 시작해요. 울린 차례를 잘 기억하세요.' };
    },
    setup(r) { render(r, false); },
    intro(r) {
      return { title: r.type === 'reverse' ? '거꾸로<br>쳐요' : '잘 보고<br>들으세요', html: `<p>${r.seq.length}번 울려요${r.type === 'reverse' ? '.<br>끝나면 <b>마지막 것부터</b> 쳐요' : ''}</p>`,
        talk: r.type === 'reverse' ? `이번에는 거꾸로 쳐요. 마지막에 울린 것부터 쳐 주세요.` : '잘 보고 들으세요.', wait: r.type === 'reverse' ? 2600 : 1300 };
    },
    watchText(r) { return `${r.seq.length}번 울려요.<br>차례를 기억하세요`; },
    resetForPlay(r) { render(r, false); },
    play(r, slow, done) {
      const step = r.beatMs * slow, total = step * r.seq.length + 300;
      let last = -1;
      Runner.run(total, t => {
        const k = Math.floor(t / step);
        if (k !== last && k < r.seq.length) { last = k; flash(r.seq[k], step * 0.6); hitSound(r.seq[k]); markBeat(k, 'now'); if (k > 0) markBeat(k - 1, 'past'); }
      }, () => { if (last >= 0) markBeat(last, 'past'); done(); });
    },
    beforeQuestion() { return 400; },
    question(r) {
      const rev = r.type === 'reverse';
      return { chip: TYPE_NAME[r.type], head: rev ? '거꾸로<br>쳐 보세요' : '같은 차례로<br>쳐 보세요', size: 30, sub: rev ? '마지막에 울린 것부터<br>쳐요' : '울린 차례대로<br>눌러요',
        talk: rev ? '이제 거꾸로 쳐 보세요. 마지막에 울린 것부터요.' : '이제 같은 차례로 쳐 보세요.' };
    },
    pickCount() { return 1; },
    enablePicking(r) { U.picks = []; U.times = []; U.clears = 0; render(r, true); },
    markPicks() {},
    handle(op, v) {
      const r = G.round;
      if (op === 'clear') { if (U.picks.length) U.clears++; U.picks = []; U.times = []; r.answer.forEach((_, k) => markBeat(k, '')); return; }
      if (op !== 'hit' || U.picks.length >= r.answer.length) return;
      const k = Number(v);
      noteTap(); U.picks.push(k); U.times.push(performance.now());
      flash(k, 300); hitSound(k);
      markBeat(U.picks.length - 1, 'done');
      if (U.picks.length === r.answer.length) { $$('#arena .dr-pad, #arena .dr-clear').forEach(el => { el.disabled = true; }); later(() => submitAnswer(U.picks.slice()), 450); }
    },
    score(r, picks) { return Math.round(100 * r.answer.filter((v, k) => picks[k] === v).length / r.answer.length); },
    reveal(r, picks) {
      $$('#arena .dr-pad').forEach(el => { el.disabled = true; });
      r.answer.forEach((v, k) => {
        const el = $('#dr-bt' + k); if (!el) return;
        el.className = 'dr-beat ' + (picks[k] === v ? 'ok' : 'bad');
        el.innerHTML = `<b>${INST[v].name}</b>`;
      });
    },
    revealAfterReview(r, picks) { this.reveal(r, picks); },
    feedback(r, acc) {
      const picks = G.picks, nOk = r.answer.filter((v, k) => picks[k] === v).length, order = r.answer.map(v => INST[v].name).join(', ');
      return { detail: acc === 100 ? `${r.answer.length}번을 모두<br>맞게 치셨어요` : `${r.answer.length}번 중 ${nOk}번을<br>맞게 치셨어요`,
        talk: `${r.type === 'reverse' ? '거꾸로 치면 ' : ''}${order} 차례예요.` };
    },
    detail(r, picks) {
      const firstErr = r.answer.findIndex((v, k) => picks[k] !== v);
      const gaps = U.times.slice(1).map((t, k) => Math.round(t - U.times[k]));
      return { mode: r.type, nInst: r.inst, length: r.answer.length, beatMs: r.beatMs, sequence: r.seq.map(v => INST[v].name).join('-'), answerOrder: r.answer.map(v => INST[v].name).join('-'),
        tapped: picks.map(v => INST[v].name).join('-'), nCorrectPos: r.answer.filter((v, k) => picks[k] === v).length, firstErrorAt: firstErr < 0 ? '' : firstErr + 1,
        reversedByMistake: r.type === 'reverse' && picks.join('') === r.seq.join(''), clears: U.clears, tapGapMs: gaps };
    },
    answerKey(r) { return r.seq; },
    _test: { buildRound, LEVELS, hitSound },
  });
})();
