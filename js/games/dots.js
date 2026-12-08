/* =========================================================
   점 잇기 따라 그리기 (카테고리: 공간지각)
   왼쪽 보기 그림과 똑같이, 오른쪽 점판의 점을 눌러 선을 이어요.
   (보고 따라 그리기 = 시공간 구성 능력. 치매 검사의 "도형 따라 그리기"와 같은 원리)
   - 1단계: 3×3 점판, 가로·세로 선 3~4개
   - 2단계: 3×3 점판, 선 5~6개, 대각선 하나
   - 3~5단계: 4×4 점판, 선 6~11개, 대각선 여러 개
   그리는 법: 사람이 선을 긋듯이, 점에 손가락을 대고 떼지 않은 채 다음 점까지 끌면 선이 이어져요.
   손가락을 떼면 펜을 뗀 거예요. (점을 하나씩 톡톡 눌러도 이어져요)
   잘못 그은 선은 "되돌리기"로 하나씩 지워요.
   기록: 맞게 그린 선, 빠뜨린 선, 더 그린 선, 되돌린 횟수, 걸린 시간
   ========================================================= */
(function () {
  /* 난이도 표   g: 점판 한 줄 점 수   segs: 선(한 칸짜리) 수 범위   diag: 대각선 최대 수 */
  const LEVELS = {
    1: { g: 3, segs: [3, 4],   diag: 0 },
    2: { g: 3, segs: [5, 6],   diag: 1 },
    3: { g: 4, segs: [6, 7],   diag: 2 },
    4: { g: 4, segs: [8, 9],   diag: 3 },
    5: { g: 4, segs: [10, 11], diag: 4 },
  };
  const BW = 272, BH = 296, TOP = 34;               // 점판 하나의 크기
  const edgeKey = (a, b) => (a < b ? a + '-' + b : b + '-' + a);
  const xy = (g, i) => [i % g, Math.floor(i / g)];
  const isDiag = (g, k) => { const [a, b] = k.split('-').map(Number), [ax, ay] = xy(g, a), [bx, by] = xy(g, b); return ax !== bx && ay !== by; };

  function buildRound(level, seed, hist) {
    const rng = mulberry32(seed), cfg = LEVELS[level], g = cfg.g;
    const want = randInt(rng, cfg.segs[0], cfg.segs[1]);
    const prev = (hist.prevAnswers || []).join(',');
    for (let attempt = 0; attempt < 500; attempt++) {
      const edges = new Set();
      let cur = randInt(rng, 0, g * g - 1), nDiag = 0;
      const visited = [cur];
      for (let step = 0; step < 200 && edges.size < want; step++) {
        if (rng() < 0.25) cur = visited[Math.floor(rng() * visited.length)];   // 가끔은 그린 점에서 갈래를 쳐요
        const [cx, cy] = xy(g, cur), cands = [];
        for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
          if (!dx && !dy) continue;
          const nx = cx + dx, ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= g || ny >= g) continue;
          const nb = ny * g + nx, k = edgeKey(cur, nb), diag = dx && dy;
          if (edges.has(k)) continue;
          if (diag) {
            if (nDiag >= cfg.diag) continue;
            const other = edgeKey(cy * g + nx, ny * g + cx);                   // 같은 칸의 반대 대각선과 엇갈리지 않게
            if (edges.has(other)) continue;
          }
          cands.push({ nb, k, diag });
        }
        if (!cands.length) continue;
        // 대각선은 조금 덜 나오게
        const c = cands.filter(x => !x.diag).length && rng() < 0.7 ? cands.filter(x => !x.diag)[Math.floor(rng() * cands.filter(x => !x.diag).length)] : cands[Math.floor(rng() * cands.length)];
        edges.add(c.k); if (c.diag) nDiag++;
        cur = c.nb; if (!visited.includes(cur)) visited.push(cur);
      }
      if (edges.size !== want) continue;
      const list = [...edges].sort();
      // 한 줄로만 쭉 뻗은 그림은 다시 (방향이 두 가지 이상)
      const dirs = new Set(list.map(k => { const [a, b] = k.split('-').map(Number); return b - a; }));
      if (dirs.size < 2) continue;
      if (cfg.diag && level >= 2 && !list.some(k => isDiag(g, k))) continue;   // 2단계부터 대각선이 하나는 있게
      if (list.join(',') === prev) continue;
      return { seed, level, type: g + 'x' + g + (nDiag ? 'd' : ''), g, target: list, answer: list };
    }
    throw new Error('그림을 만들지 못했어요');
  }

  /* ---------- 화면 ---------- */
  const U = { cur: null, pending: null, moved: false, pointer: null, drawn: new Set(), hist: [], undo: 0, clears: 0, bad: 0, taps: 0, startAt: 0 };
  const gap = g => (g === 3 ? 100 : 72);
  function pos(g, i, ox) {
    const s = gap(g), span = s * (g - 1), [x, y] = xy(g, i);
    return [ox + (BW - span) / 2 + x * s, TOP + (BH - TOP - span) / 2 + y * s];
  }
  function lines(g, keys, ox, cls) {
    return keys.map(k => { const [a, b] = k.split('-').map(Number), [x1, y1] = pos(g, a, ox), [x2, y2] = pos(g, b, ox);
      return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="${cls}"/>`; }).join('');
  }
  const OX = 288;                                    // 오른쪽(그리는) 점판이 시작하는 x
  function svgHTML(r, reveal) {
    const g = r.g, on = U.cur !== null ? U.cur : U.pending;
    let svg = `<rect x="0" y="0" width="${BW}" height="${BH}" rx="20" class="dt-board"/><rect x="${OX}" y="0" width="${BW}" height="${BH}" rx="20" class="dt-board me"/>`;
    svg += `<text x="${BW / 2}" y="26" class="dt-cap">보기</text><text x="${OX + BW / 2}" y="26" class="dt-cap me">여기에 그려요</text>`;
    svg += lines(g, r.target, 0, 'dt-line');
    if (reveal) {
      const drawn = [...U.drawn];
      svg += lines(g, drawn.filter(k => r.target.includes(k)), OX, 'dt-mine');
      svg += lines(g, drawn.filter(k => !r.target.includes(k)), OX, 'dt-extra');
      svg += lines(g, r.target.filter(k => !U.drawn.has(k)), OX, 'dt-miss');
    } else svg += lines(g, [...U.drawn], OX, 'dt-mine');
    svg += `<line id="dt-rub" class="dt-rub" x1="0" y1="0" x2="0" y2="0" style="display:none"/>`;
    for (let i = 0; i < g * g; i++) {
      const [x, y] = pos(g, i, 0), [x2, y2] = pos(g, i, OX);
      svg += `<circle cx="${x}" cy="${y}" r="8" class="dt-dot"/><circle cx="${x2}" cy="${y2}" r="${on === i ? 13 : 9}" class="dt-dot me${on === i ? ' cur' : ''}"/>`;
    }
    return svg;
  }
  function render(r, reveal) {
    $('#arena').innerHTML = `<svg id="dt-svg" width="560" height="${BH}" viewBox="0 0 560 ${BH}" style="position:absolute;left:0;top:22px" aria-hidden="true">${svgHTML(r, reveal)}</svg>
      ${reveal ? '' : `<div id="dt-pad" class="dt-pad" style="left:${OX}px;top:22px;width:${BW}px;height:${BH}px" role="application" aria-label="점판. 점에서 점까지 손가락으로 그어요"></div>`}`;
    refreshButtons();
  }
  function redraw(r) { const el = $('#dt-svg'); if (el) el.innerHTML = svgHTML(r, false); refreshButtons(); }
  function refreshButtons() {
    const done = $('#dt-done'); if (done) done.disabled = !U.drawn.size;
    const un = $('#dt-undo'); if (un) un.disabled = !U.hist.length;
  }
  /* 손가락 위치 → 점판 좌표 (화면이 늘거나 줄어 있어도 맞게) */
  function toLocal(e) {
    const pad = $('#dt-pad'), rc = pad.getBoundingClientRect();
    return [OX + (e.clientX - rc.left) * BW / rc.width, (e.clientY - rc.top) * BH / rc.height];
  }
  function nearestDot(g, p, rad) {
    let best = null, bd = rad;
    for (let i = 0; i < g * g; i++) { const [x, y] = pos(g, i, OX), d = Math.hypot(p[0] - x, p[1] - y); if (d < bd) { bd = d; best = i; } }
    return best;
  }
  // 점 a에서 점 b까지 선 긋기 (가로·세로·45도만). 이미 있는 선은 그대로 두어요
  function connect(r, a, b) {
    const units = unitsBetween(r.g, a, b);
    if (!units) return false;
    const added = units.filter(k => !U.drawn.has(k));
    added.forEach(k => U.drawn.add(k));
    if (added.length) { U.hist.push({ from: a, added }); Sound.pop(); }
    return true;
  }
  function attachPad(r) {
    const pad = $('#dt-pad'); if (!pad) return;
    const rub = (p) => { const el = $('#dt-rub'); if (!el) return;
      if (!p || U.cur === null) { el.style.display = 'none'; return; }
      const [x, y] = pos(r.g, U.cur, OX); el.setAttribute('x1', x); el.setAttribute('y1', y); el.setAttribute('x2', p[0]); el.setAttribute('y2', p[1]); el.style.display = ''; };
    pad.addEventListener('pointerdown', e => {
      if (G.phase !== 'answer' || G.round !== r) return;
      e.preventDefault();
      const d = nearestDot(r.g, toLocal(e), 36);
      if (d === null) return;
      noteTap(); U.taps++;
      if (U.pending !== null && U.pending !== d) {             // 톡톡 누르기: 앞서 누른 점과 잇기
        if (!connect(r, U.pending, d)) { U.bad++; pad.classList.remove('shake'); void pad.offsetWidth; pad.classList.add('shake'); }
      }
      U.cur = d; U.pending = null; U.moved = false; U.pointer = e.pointerId;
      try { pad.setPointerCapture(e.pointerId); } catch (err) {}
      redraw(r);
    });
    pad.addEventListener('pointermove', e => {
      if (U.cur === null || e.pointerId !== U.pointer) return;
      e.preventDefault();
      const p = toLocal(e);
      const d = nearestDot(r.g, p, 26);
      if (d !== null && d !== U.cur) {
        if (connect(r, U.cur, d)) { U.cur = d; U.moved = true; redraw(r); }
      }
      rub(p);
    });
    const end = e => {
      if (U.cur === null || e.pointerId !== U.pointer) return;
      U.pending = U.moved ? null : U.cur;                       // 끌지 않고 뗐으면 "톡" 누른 점으로 기억
      U.cur = null; U.pointer = null;
      redraw(r);
    };
    pad.addEventListener('pointerup', end);
    pad.addEventListener('pointercancel', end);
  }
  function unitsBetween(g, a, b) {
    const [ax, ay] = xy(g, a), [bx, by] = xy(g, b), dx = bx - ax, dy = by - ay;
    if (dx && dy && Math.abs(dx) !== Math.abs(dy)) return null;           // 가로·세로·45도가 아니면 점을 지나지 않아요
    const n = Math.max(Math.abs(dx), Math.abs(dy)), sx = Math.sign(dx), sy = Math.sign(dy), out = [];
    for (let k = 0; k < n; k++) out.push(edgeKey((ay + sy * k) * g + ax + sx * k, (ay + sy * (k + 1)) * g + ax + sx * (k + 1)));
    return out;
  }

  /* ---------- 공통 진행기(app.js)에 알려주는 놀이 정보 ---------- */
  const miniBoard = (keys, w, extraDot) => {
    const s = (w - 24) / 2, P = i => [12 + (i % 3) * s, 12 + Math.floor(i / 3) * s];
    let h = keys.map(k => { const [a, b] = k.split('-').map(Number), [x1, y1] = P(a), [x2, y2] = P(b); return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#8A4F12" stroke-width="5" stroke-linecap="round"/>`; }).join('');
    for (let i = 0; i < 9; i++) { const [x, y] = P(i); h += `<circle cx="${x}" cy="${y}" r="${i === extraDot ? 7 : 4.5}" fill="${i === extraDot ? '#F2B33D' : '#5C5148'}"/>`; }
    return `<svg width="${w}" height="${w}" viewBox="0 0 ${w} ${w}" style="background:#FFFFFF;border-radius:10px;border:2px solid #E6DACA" aria-hidden="true">${h}</svg>`;
  };
  const FIG = ['0-1', '1-2', '2-5', '4-5'];
  registerGame({
    id: 'dots', category: 'space', name: '점 잇기 따라 그리기', short: '보기 그림과 똑같이<br>점을 이어 그려요', direct: true, rounds: 5,
    thumb() { return `<div style="position:absolute;left:12px;top:14px;display:flex;gap:10px">${miniBoard(FIG, 74)}${miniBoard(FIG.slice(0, 2), 74, 2)}</div>`; },
    ruleCards() {
      return [
        [`<div style="position:absolute;left:0;right:0;top:0;display:flex;justify-content:center">${miniBoard(FIG, 78)}</div>`, '보기 그림을<br>잘 봐요'],
        [`<div style="position:absolute;left:0;right:0;top:0;display:flex;justify-content:center">${miniBoard(['0-1'], 78, 1)}</div><div style="position:absolute;left:112px;top:12px">${ICON.finger}</div>`, '점에서 점까지<br>손가락으로 그어요'],
        [`<div style="position:absolute;left:0;right:0;top:0;display:flex;justify-content:center;gap:8px">${miniBoard(FIG, 70)}${miniBoard(FIG, 70)}</div>`, '똑같이 그리면<br>"다 그렸어요"'],
      ];
    },
    ruleTalk: '왼쪽 보기 그림과 똑같이 오른쪽 점판에 그려요. 점에 손가락을 대고 떼지 않은 채 다음 점까지 그으면 선이 이어져요. 잘못 그은 선은 되돌리기로 지워요.',
    buildRound,
    readyInfo(r) {
      return { chip: `문제 ${roundsOf(this)}개`, title: '점 잇기 따라 그리기를 시작해요', sub: `${r.g}×${r.g} 점판에 선 ${r.target.length}개를 따라 그려요.<br>시간 제한이 없으니 천천히 하셔도 괜찮아요`,
        body: miniBoard(FIG, 96), talk: '점 잇기 따라 그리기를 시작해요. 보기 그림과 똑같이 그려 주세요.' };
    },
    setup() { $('#arena').innerHTML = ''; },
    intro() { return { title: '', html: '', talk: '', wait: 0 }; },
    watchText() { return ''; },
    resetForPlay() {},
    play(r, slow, done) { done(); },
    beforeQuestion() { return 0; },
    question(r) {
      return { chip: r.type.endsWith('d') ? '대각선' : '', head: '똑같이<br>그려 보세요', size: 30, sub: '점에서 점까지<br>손가락으로 그어요',
        buttons: `<button type="button" class="btn btn-primary" data-action="game" data-op="done" id="dt-done" disabled>${ICON.check} 다 그렸어요</button>
          <div class="dt-row"><button type="button" class="btn btn-line" data-action="game" data-op="undo" id="dt-undo" disabled>되돌리기</button>
          <button type="button" class="btn btn-line" data-action="game" data-op="clear">처음부터</button></div>`,
        talk: '보기 그림과 똑같이 그려 보세요. 점에서 점까지 손가락으로 그어 보세요.' };
    },
    pickCount() { return 1; },
    enablePicking(r) {
      Object.assign(U, { cur: null, pending: null, moved: false, pointer: null, drawn: new Set(), hist: [], undo: 0, clears: 0, bad: 0, taps: 0, startAt: performance.now() });
      render(r, false); attachPad(r);
    },
    markPicks() {},
    handle(op) {
      const r = G.round;
      if (op === 'undo') {
        const act = U.hist.pop(); if (!act) return;
        act.added.forEach(k => U.drawn.delete(k));
        U.cur = null; U.pending = null; U.undo++; redraw(r);
      } else if (op === 'clear') {
        if (U.drawn.size) U.clears++;
        U.drawn = new Set(); U.hist = []; U.cur = null; U.pending = null; redraw(r);
      } else if (op === 'done') {
        if (U.drawn.size) submitAnswer([...U.drawn].sort());
      }
    },
    score(r, picks) {
      const hit = picks.filter(k => r.target.includes(k)).length, union = new Set(picks.concat(r.target)).size;
      return Math.round(100 * hit / union);
    },
    reveal(r) { U.cur = null; U.pending = null; render(r, true); },
    revealAfterReview(r) { this.reveal(r); },
    feedback(r, acc) {
      const picks = G.picks, miss = r.target.filter(k => !picks.includes(k)).length, extra = picks.filter(k => !r.target.includes(k)).length;
      if (acc === 100) return { detail: '보기 그림과<br>똑같아요', talk: '보기 그림과 똑같이 그리셨어요.' };
      const parts = [];
      if (miss) parts.push(`빠진 선 ${miss}개`);
      if (extra) parts.push(`더 그린 선 ${extra}개`);
      return { detail: parts.join('<br>'), talk: `${miss ? '빠진 선은 주황 점선으로 보여 드렸어요. ' : ''}${extra ? '더 그린 선은 흐리게 보여 드렸어요.' : ''}` };
    },
    detail(r, picks) {
      const miss = r.target.filter(k => !picks.includes(k)), extra = picks.filter(k => !r.target.includes(k));
      return { grid: r.g, nTarget: r.target.length, nDiag: r.target.filter(k => isDiag(r.g, k)).length, target: r.target, drawn: picks, nDrawn: picks.length,
        missing: miss.length, extra: extra.length, missingDiag: miss.filter(k => isDiag(r.g, k)).length, undo: U.undo, clears: U.clears, badTaps: U.bad, taps: U.taps,
        playMs: Math.round(performance.now() - U.startAt) };
    },
    answerKey(r) { return r.target; },
    _test: { buildRound, LEVELS, unitsBetween, U },
  });
})();
