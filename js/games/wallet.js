/* =========================================================
   지갑 속 돈 세기 (카테고리: 계산력)
   지갑에 든 지폐와 동전을 세어요.
   - count   : 지갑에 모두 얼마 있을까요? (보기에서 고르기)
   - compare : 두 지갑 중 어디에 돈이 더 많을까요?
   - make    : 지갑에서 돈을 골라 딱 맞게 내기 (지갑에 든 돈만 쓸 수 있어요)
   세 가지가 모든 단계에서 섞여 나오고, 단계가 오르면 돈 종류·개수가 늘고 두 지갑 차이가 작아져요.
   1~2단계는 큰 돈부터 차례로 놓여 있고, 3단계부터는 섞여 놓여 있어요.
   5단계 "어느 지갑"에서는 장수가 많은 쪽이 돈은 더 적게 들어 있어요(장수에 속지 않기).
   오답 보기에는 한 장을 빠뜨린 값, 5천 원과 5백 원을 헷갈린 값처럼 자주 하는 실수를 섞어요.
   ========================================================= */
(function () {
  const { moneySVG, won } = window.MoneyArt;
  /* 난이도 표
     denoms: 나오는 돈   n: 지갑에 든 돈 개수 범위   sorted: 큰 돈부터 차례로 놓기   opts: 보기 수
     gap: 두 지갑 차이가 큰 쪽의 몇 %까지인지 (작을수록 꼼꼼히 세야 해요)   trick: 장수에 속는 문제   pick: 골라 낼 돈 개수 범위 */
  const ALL = ['count', 'compare', 'make'];
  const LEVELS = {
    1: { types: ALL, denoms: [10000, 1000],                        n: [3, 4], sorted: true,  opts: 3, gap: 0.6,  trick: false, pick: [2, 2] },
    2: { types: ALL, denoms: [10000, 5000, 1000, 500],             n: [4, 5], sorted: true,  opts: 3, gap: 0.5,  trick: false, pick: [2, 3] },
    3: { types: ALL, denoms: [10000, 5000, 1000, 500, 100],        n: [5, 6], sorted: false, opts: 3, gap: 0.4,  trick: false, pick: [2, 3] },
    4: { types: ALL, denoms: [50000, 10000, 5000, 1000, 500, 100], n: [5, 7], sorted: false, opts: 4, gap: 0.35, trick: false, pick: [3, 4] },
    5: { types: ALL, denoms: [50000, 10000, 5000, 1000, 500, 100], n: [7, 8], sorted: false, opts: 4, gap: 0.3,  trick: true,  pick: [3, 5] },
  };
  const TYPE_NAME = { count: '모두 얼마', compare: '어느 지갑', make: '골라 내기' };
  const COUNTER = v => (v >= 1000 ? '장' : '개');
  const sum = list => list.reduce((a, v) => a + v, 0);
  const NAME = { 50000: '5만 원', 10000: '만 원', 5000: '5천 원', 1000: '천 원', 500: '5백 원', 100: '백 원' };
  const piecesText = list => {
    const cnt = {}; list.forEach(v => { cnt[v] = (cnt[v] || 0) + 1; });
    return Object.keys(cnt).map(Number).sort((a, b) => b - a).map(v => `${NAME[v]} ${cnt[v]}${COUNTER(v)}`).join(', ');
  };

  /* 지갑 하나 만들기: 돈 종류가 두 가지 이상, 5만 원은 한 장까지 */
  function makePieces(rng, cfg, n) {
    for (let t = 0; t < 100; t++) {
      const list = range(n).map(() => cfg.denoms[Math.floor(rng() * cfg.denoms.length)]);
      if (new Set(list).size < 2 || list.filter(v => v === 50000).length > 1) continue;
      return cfg.sorted ? list.sort((a, b) => b - a) : shuffle(rng, list);
    }
    return cfg.denoms.slice(0, n);
  }

  /* "모두 얼마" 보기: 자주 하는 실수에서 나온 값을 먼저 넣어요 */
  function countOptions(rng, pieces, cfg) {
    const total = sum(pieces), kinds = [];
    const small = Math.min(...pieces), big = Math.max(...pieces);
    if (pieces.includes(5000)) kinds.push(['five', total - 4500]);       // 5천 원을 5백 원으로
    if (pieces.includes(500)) kinds.push(['five', total + 4500]);        // 5백 원을 5천 원으로
    if (pieces.includes(50000)) kinds.push(['five', total - 45000]);     // 5만 원을 5천 원으로
    kinds.push(['missOne', total - (rng() < 0.5 ? small : big)]);       // 한 장(개)을 빠뜨림
    kinds.push(['doubleOne', total + small]);                            // 한 장(개)을 두 번 셈
    kinds.push(['near', total + 1000], ['near', total - 1000], ['near', total + 500]);
    const out = [['right', total]];
    for (const [k, v] of shuffle(rng, kinds.slice(0, kinds.length - 3)).concat(kinds.slice(-3))) {
      if (out.length >= cfg.opts) break;
      if (v > 0 && !out.some(o => o[1] === v)) out.push([k, v]);
    }
    return shuffle(rng, out);
  }

  function buildRound(level, seed, hist) {
    const rng = mulberry32(seed), cfg = LEVELS[level];
    const type = pickType(rng, cfg.types, hist.typeHistory);
    const n = randInt(rng, cfg.n[0], cfg.n[1]);
    const r = { seed, level, type };
    if (type === 'count') {
      r.pieces = makePieces(rng, cfg, n);
      r.correct = sum(r.pieces);
      const opts = countOptions(rng, r.pieces, cfg);
      r.options = opts.map(o => o[1]); r.optKinds = opts.map(o => o[0]);
      r.answerIdx = r.options.indexOf(r.correct);
    } else if (type === 'compare') {
      const m = Math.max(2, n - 2);
      for (let t = 0; t < 2000; t++) {
        const a = makePieces(rng, cfg, randInt(rng, m, m + 1)), b = makePieces(rng, cfg, randInt(rng, m, m + 1));
        const sa = sum(a), sb = sum(b), diff = Math.abs(sa - sb);
        if (!diff || diff > Math.max(sa, sb) * cfg.gap) continue;                  // 너무 차이 나면 세지 않아도 알아요
        const trick = a.length !== b.length && (a.length > b.length) === (sa < sb); // 장수가 많은 쪽이 돈은 적음
        if (cfg.trick && !trick) continue;
        r.wallets = [a, b]; r.sums = [sa, sb]; r.trick = trick; break;
      }
      if (!r.wallets) { r.wallets = [[10000, 1000], [5000, 1000]]; r.sums = [11000, 6000]; r.trick = false; }
      r.answerIdx = r.sums[0] > r.sums[1] ? 0 : 1;
      r.correct = r.sums[r.answerIdx];
    } else {
      r.pieces = makePieces(rng, cfg, n);
      for (let t = 0; t < 100; t++) {
        const k = randInt(rng, cfg.pick[0], Math.min(cfg.pick[1], n - 1)), idx = shuffle(rng, range(n)).slice(0, k);
        const target = sum(idx.map(i => r.pieces[i]));
        if (target !== sum(r.pieces) && target % 100 === 0) { r.correct = target; r.oneWay = idx.sort((a, b) => a - b); break; }
      }
    }
    r.answer = [r.correct];
    return r;
  }

  /* ---------- 화면 ---------- */
  const U = { picked: [], edits: 0 };
  const scaleFor = list => (list.length > 6 ? 0.8 : 0.9);
  const pieceHTML = (v, s) => moneySVG(v, v >= 1000 ? s : s + 0.1);
  function walletBox(list, inner, w) {
    return `<div class="wl-wallet" style="width:${w}px"><span class="wl-flap"></span><div class="wl-in">${inner}</div></div>`;
  }
  function render(r, pop) {
    let html;
    if (r.type === 'count') {
      const s = scaleFor(r.pieces);
      html = walletBox(r.pieces, r.pieces.map(v => `<span class="wl-piece">${pieceHTML(v, s)}</span>`).join(''), 540) +
        `<div class="tr-opts ${r.options.length > 3 ? 'grid' : ''}">${r.options.map((o, k) => `<button type="button" class="tr-opt${pop ? ' pop' : ''}" data-action="pick" data-value="${k}" style="animation-delay:${k * 60}ms">${won(o)}</button>`).join('')}</div>`;
    } else if (r.type === 'compare') {
      html = `<div class="wl-two">${r.wallets.map((list, k) => `<button type="button" class="wl-pickw${pop ? ' pop' : ''}" data-action="pick" data-value="${k}" aria-label="${k ? '오른쪽' : '왼쪽'} 지갑">
        <span class="wl-side">${k ? '오른쪽' : '왼쪽'}</span>${walletBox(list, list.map(v => `<span class="wl-piece">${pieceHTML(v, 0.66)}</span>`).join(''), 264)}<span class="wl-sum" id="wl-s${k}"></span></button>`).join('')}</div>`;
    } else {
      const s = scaleFor(r.pieces);
      html = walletBox(r.pieces, r.pieces.map((v, k) => `<button type="button" class="wl-piece wl-tap${U.picked.includes(k) ? ' on' : ''}" data-action="game" data-op="toggle" data-value="${k}" aria-label="${won(v)}">${pieceHTML(v, s)}</button>`).join(''), 540) +
        `<div class="wl-tray">고른 돈 <b id="wl-sum">${won(sum(U.picked.map(k => r.pieces[k])))}</b><span class="wl-goal">내야 할 돈 ${won(r.correct)}</span></div>`;
    }
    $('#arena').innerHTML = html;
    const done = $('#wl-done'); if (done) done.disabled = !U.picked.length;
  }

  /* ---------- 공통 진행기(app.js)에 알려주는 놀이 정보 ---------- */
  const mini = (list, s) => `<span style="display:inline-flex;align-items:center;gap:4px;padding:8px 10px;border-radius:14px;background:#A8744D">${list.map(v => moneySVG(v, v >= 1000 ? s : s + 0.1)).join('')}</span>`;
  registerGame({
    id: 'wallet', category: 'calc', name: '지갑 속 돈 세기', short: '지갑에 든 지폐와 동전을<br>세어 봐요', direct: true, rounds: 8,
    thumb() {
      return `<div style="position:absolute;left:12px;top:14px">${mini([10000, 1000], 0.55)}</div><div style="position:absolute;left:12px;top:62px">${mini([500, 100, 100], 0.55)}</div>`;
    },
    ruleCards() {
      return [
        [`<div style="position:absolute;left:0;right:0;top:4px;display:flex;justify-content:center">${mini([10000, 1000, 500], 0.5)}</div>
          <div style="position:absolute;left:0;right:0;top:58px;text-align:center;font:900 19px 'Noto Sans KR'">모두 얼마?</div>`, '지갑에 든 돈을<br>모두 세어요'],
        [`<div style="position:absolute;left:0;right:0;top:6px;display:flex;justify-content:center;gap:10px">${mini([5000], 0.42)}${mini([1000, 1000], 0.42)}</div>
          <div style="position:absolute;left:0;right:0;top:58px;text-align:center;font:900 19px 'Noto Sans KR'">어디가 많을까?</div>`, '두 지갑 중<br>많은 쪽을 골라요'],
        [`<div style="position:absolute;left:0;right:0;top:6px;display:flex;justify-content:center">${mini([5000, 1000, 500], 0.5)}</div><div style="position:absolute;left:110px;top:42px">${ICON.finger}</div>`, '돈을 눌러<br>딱 맞게 골라요'],
      ];
    },
    ruleTalk: '지갑에 든 지폐와 동전을 세어요. 모두 얼마인지 고르거나, 돈이 더 많은 지갑을 고르거나, 지갑에서 돈을 골라 딱 맞게 내요. 큰 돈부터 세면 쉬워요.',
    buildRound,
    readyInfo(r) {
      const cfg = LEVELS[r.level];
      return { chip: `문제 ${roundsOf(this)}개`, title: '지갑 속 돈 세기를 시작해요', sub: '큰 돈부터 차례로 세면 쉬워요.<br>시간 제한이 없으니 천천히 하셔도 괜찮아요',
        body: `<div style="display:flex;flex-wrap:wrap;gap:8px">${cfg.types.map(t => `<span class="chip chip-teal" style="height:40px;font-size:19px">${TYPE_NAME[t]}</span>`).join('')}</div>`,
        talk: '지갑 속 돈 세기를 시작해요. 큰 돈부터 차례로 세어 보세요.' };
    },
    setup() { $('#arena').innerHTML = ''; },
    intro() { return { title: '', html: '', talk: '', wait: 0 }; },
    watchText() { return ''; },
    resetForPlay() {},
    play(r, slow, done) { done(); },
    beforeQuestion() { return 0; },
    question(r) {
      if (r.type === 'count') return { chip: TYPE_NAME.count, head: '지갑에 모두<br>얼마 있을까요?', size: 27, sub: '큰 돈부터<br>더해 보세요', talk: '지갑에 모두 얼마 있을까요?' };
      if (r.type === 'compare') return { chip: TYPE_NAME.compare, head: '어느 지갑에<br>돈이 더 많을까요?', size: 26, sub: '많은 쪽 지갑을<br>눌러요', talk: '어느 지갑에 돈이 더 많을까요? 많은 쪽 지갑을 눌러 주세요.' };
      return { chip: TYPE_NAME.make, head: `${won(r.correct)}을<br>골라 내요`, size: 26, sub: '지갑에서 돈을 누르면<br>골라져요',
        buttons: `<button type="button" class="btn btn-primary" data-action="game" data-op="done" id="wl-done" disabled>${ICON.check} 다 골랐어요</button>
          <button type="button" class="btn btn-line" data-action="game" data-op="clear" style="height:52px;font-size:20px">처음부터</button>`,
        talk: `지갑에서 ${won(r.correct)}을 골라 주세요. 누른 돈을 다시 누르면 빠져요.` };
    },
    pickCount() { return 1; },
    enablePicking(r) { U.picked = []; U.edits = 0; render(r, true); },
    markPicks() {},
    handle(op, v) {
      const r = G.round;
      if (op === 'toggle') {
        const k = Number(v), i = U.picked.indexOf(k);
        if (i >= 0) { U.picked.splice(i, 1); U.edits++; } else { U.picked.push(k); noteTap(); }
      } else if (op === 'clear') { if (U.picked.length) U.edits++; U.picked = []; }
      else if (op === 'done') { if (U.picked.length) submitAnswer(U.picked.slice()); return; }
      render(r, false);
    },
    score(r, picks) {
      if (r.type === 'make') return sum(picks.map(k => r.pieces[k])) === r.correct ? 100 : 0;
      return picks[0] === r.answerIdx ? 100 : 0;
    },
    reveal(r, picks) {
      if (r.type === 'make') {
        const got = sum(picks.map(k => r.pieces[k]));
        $$('#arena .wl-tap').forEach(el => { el.disabled = true; });
        const s = $('#wl-sum'); if (s) s.style.color = got === r.correct ? '#2E7D4F' : '#B8501A';
        if (got !== r.correct) r.oneWay.forEach(k => { const el = $(`#arena .wl-tap[data-value="${k}"]`); if (el) el.classList.add('hint'); });
        return;
      }
      if (r.type === 'compare') {
        $$('#arena .wl-pickw').forEach(el => {
          const k = Number(el.dataset.value);
          el.disabled = true; el.classList.remove('pop');
          el.classList.toggle('right', k === r.answerIdx); el.classList.toggle('wrongPick', picks.includes(k) && k !== r.answerIdx);
        });
        r.sums.forEach((v, k) => { const el = $('#wl-s' + k); if (el) el.textContent = won(v); });
        return;
      }
      $$('#arena .tr-opt').forEach(el => {
        const k = Number(el.dataset.value);
        el.disabled = true; el.classList.remove('pop');
        el.classList.toggle('right', k === r.answerIdx); el.classList.toggle('wrongPick', picks.includes(k) && k !== r.answerIdx);
      });
    },
    revealAfterReview(r, picks) { this.reveal(r, picks); },
    feedback(r, acc) {
      if (r.type === 'make') {
        const way = piecesText(r.oneWay.map(k => r.pieces[k]));
        return { detail: acc === 100 ? '딱 맞게<br>고르셨어요' : `${won(r.correct)}을<br>골라야 해요`, talk: `${won(r.correct)}은 ${way}로 낼 수 있어요.` };
      }
      if (r.type === 'compare') {
        const side = r.answerIdx ? '오른쪽' : '왼쪽';
        return { detail: acc === 100 ? `${side} 지갑이<br>더 많아요` : `${side} 지갑이<br>${won(Math.abs(r.sums[0] - r.sums[1]))} 더 많아요`,
          talk: `왼쪽 지갑은 ${won(r.sums[0])}, 오른쪽 지갑은 ${won(r.sums[1])}이에요.${r.trick ? ' 장수가 많다고 돈이 많은 것은 아니에요.' : ''}` };
      }
      return { detail: acc === 100 ? '정확하게<br>세셨어요' : `모두<br>${won(r.correct)}이에요`, talk: `${piecesText(r.pieces)}, 모두 ${won(r.correct)}이에요.` };
    },
    detail(r, picks) {
      if (r.type === 'compare') {
        return { calcType: 'compare', walletA: r.wallets[0], walletB: r.wallets[1], sumA: r.sums[0], sumB: r.sums[1], piecesA: r.wallets[0].length, piecesB: r.wallets[1].length,
          trick: r.trick, chosen: picks[0] === 0 ? 'A' : 'B', chosenMorePieces: r.wallets[picks[0]].length > r.wallets[1 - picks[0]].length, correct: r.correct };
      }
      const base = { calcType: r.type, pieces: r.pieces, nPieces: r.pieces.length, correct: r.correct };
      if (r.type === 'make') {
        const got = sum(picks.map(k => r.pieces[k]));
        return Object.assign(base, { chosenPieces: picks.map(k => r.pieces[k]), chosenSum: got, diff: got - r.correct, edits: U.edits || 0 });
      }
      return Object.assign(base, { options: r.options, chosen: r.options[picks[0]], diff: r.options[picks[0]] - r.correct, errKind: r.optKinds[picks[0]] });
    },
    answerKey(r) { return [r.type]; },
    _test: { buildRound, LEVELS, countOptions },
  });
})();
