/* =========================================================
   과일 두더지 잡기 (카테고리: 집중력)
   구멍에서 과일이 쏙 올라와요. 정해 준 과일만 누르고, 다른 것은 누르지 않아요.
   ("누를 것과 참을 것"을 가르는 억제 능력 = Go/No-Go 원리)
   - 벌레는 모든 단계에서 나와요 (누르지 말 것)
   - 1단계: 누르지 말 것은 벌레뿐이에요
   - 2~3단계: 다른 과일도 올라와요
   - 4~5단계: 색이 비슷한 과일(사과·복숭아, 참외·바나나)이 함께 올라오고, 두 개가 동시에 나오기도 해요
   기록: 잡은 수, 놓친 수(눌렀어야 했는데 못 누름), 잘못 누른 수(참았어야 했는데 누름), 누르기까지 걸린 시간
   ========================================================= */
(function () {
  const { FRUITS, fruitSVG } = window.FruitArt;
  /* 난이도 표
     holes: 구멍 수   count: 올라오는 수   showMs: 올라와 있는 시간   gapMs: 다음 것이 올라오는 간격
     go: 눌러야 할 것의 비율   lure: 누르지 말 것의 종류 (bug=벌레, far=색이 다른 과일, near=색이 비슷한 과일) */
  const LEVELS = {
    1: { holes: 6, count: 10, showMs: 2400, gapMs: 1700, go: 0.7, lure: ['bug'] },
    2: { holes: 6, count: 12, showMs: 2100, gapMs: 1500, go: 0.65, lure: ['bug', 'far'] },
    3: { holes: 9, count: 14, showMs: 1800, gapMs: 1300, go: 0.6, lure: ['bug', 'far'] },
    4: { holes: 9, count: 14, showMs: 1600, gapMs: 1000, go: 0.6, lure: ['bug', 'far', 'near'] },
    5: { holes: 9, count: 16, showMs: 1400, gapMs: 850, go: 0.6, lure: ['bug', 'near', 'far'] },
  };
  // 색이 비슷해서 헷갈리기 쉬운 과일
  const NEAR = { apple: ['peach', 'tangerine'], peach: ['apple'], tangerine: ['apple', 'melon'], melon: ['banana', 'pear'], banana: ['melon'], pear: ['melon'], grape: [], watermelon: [] };
  const AW = 560, AH = 340;
  const fruitById = id => FRUITS.find(f => f.id === id);
  const BUG_SVG = s => `<svg viewBox="0 0 60 60" width="${s}" height="${s}" aria-hidden="true"><path d="M14 22 L6 16 M14 32 L4 32 M14 42 L6 48 M46 22 L54 16 M46 32 L56 32 M46 42 L54 48" stroke="#5A4432" stroke-width="3" stroke-linecap="round"/><ellipse cx="30" cy="36" rx="17" ry="19" fill="#7A5A3E"/><path d="M30 18 V55" stroke="#5A4432" stroke-width="2.5"/><circle cx="30" cy="15" r="9" fill="#5A4432"/><circle cx="26" cy="13" r="2.2" fill="#FFFFFF"/><circle cx="34" cy="13" r="2.2" fill="#FFFFFF"/><path d="M26 7 L22 2 M34 7 L38 2" stroke="#5A4432" stroke-width="2.5" stroke-linecap="round"/></svg>`;
  const pic = (id, s) => (id === 'bug' ? BUG_SVG(s) : fruitSVG(fruitById(id), s));
  const nameOf = id => (id === 'bug' ? '벌레' : fruitById(id).name);

  function holePos(n) {
    const cols = 3, rows = n / cols, w = AW / cols, h = AH / rows;
    return range(n).map(k => ({ x: Math.round((k % cols) * w + w / 2), y: Math.round(Math.floor(k / cols) * h + h / 2), w: Math.round(w), h: Math.round(h) }));
  }

  function buildRound(level, seed, hist) {
    const rng = mulberry32(seed), cfg = LEVELS[level];
    const prev = (hist.prevAnswers || [])[0];
    const usesNear = cfg.lure.includes('near');
    let cands = FRUITS.map(f => f.id).filter(id => id !== prev && (!usesNear || NEAR[id].length));
    const target = cands[Math.floor(rng() * cands.length)];
    const near = NEAR[target];
    const far = FRUITS.map(f => f.id).filter(id => id !== target && !near.includes(id));
    // 누르지 말 것 후보
    const lures = [];
    cfg.lure.forEach(kind => { if (kind === 'bug') lures.push('bug'); if (kind === 'far') lures.push(...shuffle(rng, far).slice(0, 3)); if (kind === 'near') lures.push(...near); });
    // 순서: 눌러야 할 것과 참을 것을 섞되, 처음 두 개는 눌러야 할 것으로 (시작을 쉽게)
    const nGo = Math.round(cfg.count * cfg.go);
    let kinds;
    for (let t = 0; t < 100; t++) {
      kinds = [true, true].concat(shuffle(rng, range(cfg.count - 2).map(k => k < nGo - 2)));
      const longNoGo = kinds.some((g, k) => k >= 2 && !g && !kinds[k - 1] && !kinds[k - 2]);   // 참을 것이 세 번 이어지면 다시
      if (!longNoGo) break;
    }
    // 나오는 시각과 구멍 (같은 구멍에 이어서 나오지 않게, 올라와 있는 동안에는 그 구멍을 쓰지 않게)
    const events = [];
    let at = 1800;                                     // 처음 1.5초는 "○○만 눌러요" 안내
    const busyUntil = range(cfg.holes).map(() => 0);
    kinds.forEach((isGo, k) => {
      const item = isGo ? target : lures[Math.floor(rng() * lures.length)];
      let hole;
      for (let tr = 0; tr < 50; tr++) { hole = randInt(rng, 0, cfg.holes - 1); if (busyUntil[hole] < at && (!events.length || events[events.length - 1].hole !== hole)) break; }
      busyUntil[hole] = at + cfg.showMs + 300;
      events.push({ k, at, hole, item, go: isGo });
      at += Math.round(cfg.gapMs * (0.8 + rng() * 0.4));
    });
    const nearUsed = events.some(e => !e.go && near.includes(e.item));
    return { seed, level, type: nearUsed ? 'near' : (cfg.lure.includes('bug') && !cfg.lure.includes('far') ? 'bug' : 'far'), target, holes: cfg.holes, showMs: cfg.showMs, gapMs: cfg.gapMs, events,
      nGo: events.filter(e => e.go).length, answer: [target] };
  }

  /* ---------- 진행 ---------- */
  const U = { raf: 0, t: 0, last: 0, live: [], spawned: 0, hits: 0, misses: 0, falses: [], rts: [], empty: 0, log: [], finished: false };
  function render(r) {
    const pos = holePos(r.holes), s = r.holes > 6 ? 70 : 84;
    $('#arena').innerHTML = `<div class="ml-field"></div>` + pos.map((p, k) => `<button type="button" class="ml-hole" data-action="game" data-op="tap" data-value="${k}" aria-label="구멍 ${k + 1}"
      style="left:${p.x - p.w / 2 + 4}px;top:${p.y - p.h / 2 + 4}px;width:${p.w - 8}px;height:${p.h - 8}px">
      <span class="ml-pit" style="width:${Math.round(s * 1.5)}px"></span><span class="ml-pop" id="ml-${k}" style="width:${s}px;height:${s}px;margin-left:${-s / 2}px"></span>
      <span class="ml-mark" id="ml-m${k}" style="width:${s + 16}px;height:${s + 16}px;margin-left:${-(s + 16) / 2}px"></span></button>`).join('') +
      `<div id="ml-start" class="ml-start">${pic(r.target, 64)}<b>${nameOf(r.target)}만 눌러요</b></div>`;
  }
  // 눌렀을 때 표시: 맞게 누르면 초록 동그라미, 누르지 말 것을 누르면 주황 ✕
  function mark(hole, ok) {
    const el = $('#ml-m' + hole); if (!el) return;
    el.className = 'ml-mark'; void el.offsetWidth; el.className = 'ml-mark ' + (ok ? 'ok' : 'no');
    later(() => { if (el.className === 'ml-mark ' + (ok ? 'ok' : 'no')) el.className = 'ml-mark'; }, 750);
  }
  function stopLoop() { cancelAnimationFrame(U.raf); U.raf = 0; }
  function hide(L, cls) {
    const el = $('#ml-' + L.e.hole); if (!el) return;
    el.classList.remove('up'); if (cls) el.classList.add(cls);
    later(() => { if (!U.live.some(x => x.e.hole === L.e.hole)) { el.className = 'ml-pop'; el.innerHTML = ''; } }, 450);
  }
  function frame(r, now) {
    if (G.phase !== 'answer' || G.round !== r) { stopLoop(); return; }
    if (G.hold) { U.last = now; U.raf = requestAnimationFrame(t => frame(r, t)); return; }   // 나가기 창이 열려 있으면 멈춰요
    U.t += Math.min(50, now - U.last); U.last = now;
    while (U.spawned < r.events.length && r.events[U.spawned].at <= U.t) {
      const e = r.events[U.spawned], el = $('#ml-' + e.hole);
      if (el) { el.className = 'ml-pop'; el.innerHTML = pic(e.item, parseInt(el.style.width, 10)); void el.offsetWidth; el.classList.add('up'); }
      U.live.push({ e, born: U.t });
      U.spawned++;
    }
    for (const L of U.live.slice()) {
      if (U.t - L.born >= r.showMs) {                 // 시간이 다 돼서 내려가요
        if (L.e.go) U.misses++;
        U.log.push(L.e.go ? 'm' : 'r');               // m = 놓침, r = 잘 참음
        U.live.splice(U.live.indexOf(L), 1); hide(L, '');
      }
    }
    if (U.spawned >= r.events.length && !U.live.length && !U.finished) {
      U.finished = true; stopLoop();
      later(() => submitAnswer({ hits: U.hits, misses: U.misses, falses: U.falses.slice(), rts: U.rts.slice(), empty: U.empty, log: U.log.join('') }), 600);
      return;
    }
    U.raf = requestAnimationFrame(t => frame(r, t));
  }

  /* ---------- 공통 진행기(app.js)에 알려주는 놀이 정보 ---------- */
  const pit = (x, y, w, inner) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:70px">${inner ? `<div style="position:absolute;left:${(w - 46) / 2}px;top:0">${inner}</div>` : ''}<div style="position:absolute;left:0;bottom:0;width:${w}px;height:22px;border-radius:50%;background:#7A5A3E"></div></div>`;
  registerGame({
    id: 'mole', category: 'focus', name: '과일 두더지 잡기', short: '정해 준 과일만<br>골라서 눌러요', direct: true, rounds: 5,
    thumb() {
      return `${pit(14, 24, 62, fruitSVG(FRUITS[0], 46))}${pit(88, 24, 62, BUG_SVG(46))}`;
    },
    ruleCards() {
      return [
        [`<div style="position:absolute;left:0;right:0;top:6px;display:flex;justify-content:center;align-items:center;gap:8px"><span style="font:900 18px 'Noto Sans KR'">이것만</span>${fruitSVG(FRUITS[0], 50)}</div>`, '누를 과일을<br>먼저 알려 드려요'],
        [`${pit(40, 4, 70, fruitSVG(FRUITS[0], 46))}<div style="position:absolute;left:84px;top:38px">${ICON.finger}</div>`, '그 과일이 올라오면<br>얼른 눌러요'],
        [`${pit(40, 4, 70, BUG_SVG(46))}${pit(130, 4, 70, fruitSVG(FRUITS[5], 46))}`, '다른 것은<br>누르지 않아요'],
      ];
    },
    ruleTalk: '구멍에서 과일이 올라와요. 알려 드린 과일만 얼른 누르고, 다른 과일이나 벌레는 누르지 않고 참아요.',
    buildRound,
    readyInfo(r) {
      return { chip: `문제 ${roundsOf(this)}개`, title: '과일 두더지 잡기를 시작해요', sub: `${nameOf(r.target)}만 눌러요.<br>다른 것은 참아요`,
        body: `<div style="display:flex;align-items:center;gap:10px">${fruitSVG(fruitById(r.target), 84)}</div>`,
        talk: `과일 두더지 잡기를 시작해요. ${nameOf(r.target)}만 눌러 주세요.` };
    },
    setup() { $('#arena').innerHTML = ''; },
    intro() { return { title: '', html: '', talk: '', wait: 0 }; },
    watchText() { return ''; },
    resetForPlay() {},
    play(r, slow, done) { done(); },
    beforeQuestion() { return 0; },
    question(r) {
      const nm = nameOf(r.target);
      return { chip: r.type === 'near' ? '비슷한 과일' : '', head: '이것만<br>눌러요', size: 30,
        extra: `<div style="display:flex;justify-content:center">${fruitSVG(fruitById(r.target), 74)}</div><p class="sub" style="text-align:center">${nm}</p>
          <p class="sub">잡은 과일 <b id="ml-score" style="font-size:26px;color:#2E7D4F">0</b> / ${r.nGo}</p>`,
        talk: `${nm}만 눌러 주세요. 다른 것은 참아요.` };
    },
    pickCount() { return 1; },
    enablePicking(r) {
      stopLoop();
      Object.assign(U, { t: 0, live: [], spawned: 0, hits: 0, misses: 0, falses: [], rts: [], empty: 0, log: [], finished: false });
      render(r);
      later(() => { const s = $('#ml-start'); if (s) s.remove(); }, 1600);
      later(() => { if (G.phase !== 'answer' || G.round !== r) return; U.last = performance.now(); U.raf = requestAnimationFrame(t => frame(r, t)); }, 300);
    },
    markPicks() {},
    handle(op, v, el) {
      if (op !== 'tap' || U.finished) return;
      const hole = Number(v), L = U.live.find(x => x.e.hole === hole);
      if (!L) { U.empty++; return; }                   // 빈 구멍은 그냥 넘어가요 (기록만)
      noteTap();
      U.live.splice(U.live.indexOf(L), 1);
      if (L.e.go) {
        U.hits++; U.rts.push(Math.round(U.t - L.born)); U.log.push('h');
        hide(L, 'hit'); mark(hole, true); Sound.pop();
        const sc = $('#ml-score'); if (sc) sc.textContent = U.hits;
      } else {
        U.falses.push(L.e.item); U.log.push('f');
        hide(L, 'nogo'); mark(hole, false);
        el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
      }
    },
    score(r, res) { return Math.round(100 * (res.hits + (r.events.length - r.nGo - res.falses.length)) / r.events.length); },
    isRight(r) { return G.picks.misses <= 1 && G.picks.falses.length <= 1; },
    reveal() { stopLoop(); $$('#arena .ml-hole').forEach(el => { el.disabled = true; }); },
    revealAfterReview() {},
    feedback(r) {
      const res = G.picks, good = res.misses <= 1 && res.falses.length <= 1, nm = nameOf(r.target);
      const parts = [`${r.nGo}개 중 ${res.hits}개를 잡았어요`];
      if (res.falses.length) parts.push(`다른 것을 ${res.falses.length}번 눌렀어요`);
      return { tone: good ? 'good' : (res.hits ? 'half' : 'low'), title: good ? '잘 잡으셨어요!' : '아깝네요!', detail: parts.join('<br>'),
        talk: good ? '정확하게 잘 골라 누르셨어요.' : (res.falses.length ? `${nm}인지 한 번 보고 눌러도 늦지 않아요.` : `${nm}가 보이면 바로 눌러 보세요.`.replace(/(.)가 /, (m, ch) => (hasBatchim(ch) ? ch + '이 ' : m))) };
    },
    detail(r, res) {
      const avg = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : '');
      const nNoGo = r.events.length - r.nGo;
      return { target: r.target, lureType: r.type, holes: r.holes, showMs: r.showMs, gapMs: r.gapMs, goCount: r.nGo, noGoCount: nNoGo,
        hits: res.hits, misses: res.misses, falseAlarms: res.falses.length, falseItems: res.falses.map(nameOf), nearFalse: res.falses.filter(id => (NEAR[r.target] || []).includes(id)).length,
        correctRejects: nNoGo - res.falses.length, emptyTaps: res.empty, rtMs: res.rts, meanRtMs: avg(res.rts), sequence: res.log };
    },
    answerKey(r) { return [r.target]; },
    _test: { buildRound, LEVELS, NEAR, U },
  });
})();
