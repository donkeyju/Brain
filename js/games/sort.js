/* =========================================================
   같은 것끼리 묶기 (카테고리: 논리력)
   낱말 카드가 한 장씩 나오면, 알맞은 바구니(무리)를 눌러 담아요.
   (공통점을 찾아 무리 짓는 능력 = 범주화. 치매 검사의 "공통점 찾기"와 같은 원리)
   - 1~2단계: 바구니 2개, 서로 먼 무리 (꽃·나무 / 탈것), 쉬운 낱말
   - 3단계: 바구니 2개, 가까운 무리 (과일 / 채소, 새 / 땅에 사는 동물)
   - 4단계: 바구니 3개, 서로 먼 무리
   - 5단계: 바구니 3개, 가까운 무리 (과일 / 채소 / 만든 음식)
   낱말은 단어 맞추기의 낱말 목록(word-data.js)을 그대로 써요.
   어디에 넣을지 헷갈리는 낱말(수박·토마토·펭귄 …)은 이 놀이에서만 빼요.
   틀리면 바로 알맞은 바구니를 알려 주고 다음 카드로 넘어가요.
   ========================================================= */
(function () {
  /* 바구니로 쓸 무리: 낱말 목록의 cat 이름 → 바구니 이름, 무리 갈래(group) */
  const BASKETS = {
    '과일': { label: '과일', group: 'food' },
    '채소': { label: '채소', group: 'food' },
    '음식': { label: '만든 음식', group: 'food' },      // 과일·채소도 먹을거리라서 "만든 음식"으로 구분해요
    '동물': { label: '땅에 사는 동물', group: 'animal' },
    '새': { label: '새', group: 'animal' },
    '바다·물고기': { label: '물에서 나는 것', group: 'animal' },
    '꽃·나무': { label: '꽃·나무', group: 'plant' },
    '부엌살림': { label: '부엌살림', group: 'house' },
    '탈것': { label: '탈것', group: 'ride' },
    '장소': { label: '장소', group: 'place' },
    '몸': { label: '몸', group: 'body' },
  };   // '옛날 물건'은 기준이 흐려서(라디오도 아직 써요) 바구니로 쓰지 않아요
  // 가까운 무리 (헷갈리기 쉬운 묶음)
  const CLOSE = [['과일', '채소', '음식'], ['동물', '새', '바다·물고기'], ['과일', '채소', '꽃·나무']];
  // 어디에 넣을지 애매한 낱말은 이 놀이에서 빼요
  const EXCLUDE = new Set(['수박', '참외', '멜론', '곶감', '토마토', '버섯', '콩나물', '거북이', '하마', '수달', '박쥐', '두더지', '펭귄', '갈매기', '오리', '청둥오리', '거위', '백조', '굴비', '부엌', '마당']);
  /* 난이도 표   n: 바구니 수   close: 가까운 무리   items: 담을 낱말 수   easy: 목록 앞쪽의 쉬운 낱말만 */
  const LEVELS = {
    1: { n: 2, close: false, items: 6, easy: true },
    2: { n: 2, close: false, items: 8, easy: true },
    3: { n: 2, close: true,  items: 8, easy: false },
    4: { n: 3, close: false, items: 9, easy: false },
    5: { n: 3, close: true,  items: 9, easy: false },
  };
  const EASY_N = 12;   // 낱말 목록은 익숙한 낱말부터 적혀 있어요
  const wordsOf = (cat, easy) => {
    const all = WORD_BANK.find(c => c.cat === cat).words.filter(w => !EXCLUDE.has(w));
    return easy ? all.slice(0, EASY_N) : all;
  };
  const eun = w => w + (hasBatchim(w[w.length - 1]) ? '은' : '는');
  const ieyo = w => w + (hasBatchim(w[w.length - 1]) ? '이에요' : '예요');

  function buildRound(level, seed, hist) {
    const rng = mulberry32(seed), cfg = LEVELS[level];
    const cats = Object.keys(BASKETS);
    let pick;
    for (let t = 0; t < 200; t++) {
      if (cfg.close) {
        const g = CLOSE[Math.floor(rng() * CLOSE.length)];
        pick = shuffle(rng, g).slice(0, cfg.n);
      } else {
        pick = [];
        for (const c of shuffle(rng, cats)) if (pick.length < cfg.n && !pick.some(p => BASKETS[p].group === BASKETS[c].group)) pick.push(c);
      }
      if (pick.length === cfg.n) break;
    }
    // 바구니마다 고르게 나눠 담기 (6개 → 3·3, 8개 → 4·4, 9개 → 3·3·3)
    const prev = new Set(hist.prevAnswers || []);
    const per = range(cfg.n).map(k => Math.floor(cfg.items / cfg.n) + (k < cfg.items % cfg.n ? 1 : 0));
    let items = [];
    pick.forEach((cat, k) => {
      const pool = shuffle(rng, wordsOf(cat, cfg.easy).filter(w => !prev.has(w)));
      pool.slice(0, per[k]).forEach(w => items.push({ w, cat }));
    });
    // 같은 바구니가 세 번 이어 나오지 않게 섞어요
    for (let t = 0; t < 100; t++) {
      items = shuffle(rng, items);
      if (!items.some((it, k) => k >= 2 && it.cat === items[k - 1].cat && it.cat === items[k - 2].cat)) break;
    }
    return { seed, level, type: (cfg.close ? 'close' : 'far') + cfg.n, baskets: pick, items, answer: items.map(it => it.w) };
  }

  /* ---------- 진행 ---------- */
  const U = { k: 0, placed: [], errors: [], rts: [], shownAt: 0, busy: false };
  function basketHTML(r, b, k) {
    const inside = U.placed.filter(p => p.to === b);
    const chips = inside.slice(-4).map(p => `<span class="so-chip${p.ok ? '' : ' fix'}">${p.w}</span>`).join('') + (inside.length > 4 ? `<span class="so-more">+${inside.length - 4}</span>` : '');
    return `<button type="button" class="so-basket" id="so-b${k}" data-action="game" data-op="put" data-value="${k}" style="width:${r.baskets.length > 2 ? 176 : 260}px">
      <span class="so-label">${BASKETS[b].label}</span><span class="so-in">${chips}</span></button>`;
  }
  function render(r) {
    const it = r.items[U.k];
    $('#arena').innerHTML = `<div class="so-top">${it ? `<div class="so-card pop" id="so-card">${it.w}</div>` : ''}<div class="so-msg" id="so-msg"></div></div>
      <div class="so-baskets">${r.baskets.map((b, k) => basketHTML(r, b, k)).join('')}</div>`;
    const pr = $('#so-prog'); if (pr) pr.textContent = Math.min(U.k + 1, r.items.length);
  }
  function nextCard(r) {
    U.k++;
    if (U.k >= r.items.length) {
      render(r);
      later(() => submitAnswer({ errors: U.errors.slice(), rts: U.rts.slice() }), 500);
      return;
    }
    render(r); U.shownAt = performance.now(); U.busy = false;
  }

  /* ---------- 공통 진행기(app.js)에 알려주는 놀이 정보 ---------- */
  const card = (w, x, y, s) => `<span style="position:absolute;left:${x}px;top:${y}px;padding:6px 12px;border-radius:12px;background:#FFFFFF;border:3px solid #5B4A8B;font:900 ${s || 20}px 'Noto Sans KR';color:#2B2520">${w}</span>`;
  const bsk = (label, x, y, w) => `<span style="position:absolute;left:${x}px;top:${y}px;width:${w || 76}px;height:44px;border-radius:10px 10px 18px 18px;background:#E7D3B0;border:3px solid #B08A55;display:flex;align-items:center;justify-content:center;font:900 16px 'Noto Sans KR';color:#5A4022">${label}</span>`;
  registerGame({
    id: 'sort', category: 'logic', name: '같은 것끼리 묶기', short: '낱말 카드를<br>알맞은 바구니에 담아요', direct: true, rounds: 6,
    thumb() { return `${card('장미', 52, 8)}${bsk('꽃·나무', 10, 62, 84)}${bsk('탈것', 104, 62)}`; },
    ruleCards() {
      return [
        [card('고등어', 74, 14, 22), '낱말 카드가<br>한 장씩 나와요'],
        [`${bsk('새', 44, 30)}${bsk('물고기', 134, 30)}<div style="position:absolute;left:150px;top:46px">${ICON.finger}</div>`, '알맞은 바구니를<br>눌러 담아요'],
        [`${card('고등어', 34, 4, 17)}<span style="position:absolute;left:122px;top:8px;font:900 22px 'Noto Sans KR';color:#2E7D4F">→</span>${bsk('물고기', 146, 2)}`, '같은 무리끼리<br>모여요'],
      ];
    },
    ruleTalk: '낱말 카드가 한 장씩 나와요. 그 낱말이 어느 무리에 들어가는지 생각해서 알맞은 바구니를 눌러 주세요.',
    buildRound,
    readyInfo(r) {
      return { chip: `문제 ${roundsOf(this)}개`, title: '같은 것끼리 묶기를 시작해요', sub: `낱말 ${r.items.length}개를<br>바구니 ${r.baskets.length}개에 나눠 담아요`,
        body: `<div style="display:flex;gap:8px">${r.baskets.map(b => `<span class="chip chip-teal" style="height:42px;font-size:20px">${BASKETS[b].label}</span>`).join('')}</div>`,
        talk: '같은 것끼리 묶기를 시작해요. 낱말 카드를 알맞은 바구니에 담아 주세요.' };
    },
    setup() { $('#arena').innerHTML = ''; },
    intro() { return { title: '', html: '', talk: '', wait: 0 }; },
    watchText() { return ''; },
    resetForPlay() {},
    play(r, slow, done) { done(); },
    beforeQuestion() { return 0; },
    question(r) {
      return { chip: r.type.startsWith('close') ? '비슷한 무리' : '', head: '어느 바구니에<br>담을까요?', size: 28, sub: '알맞은 바구니를<br>눌러요',
        extra: `<p class="sub" style="margin-top:6px">카드 <b id="so-prog" style="font-size:26px;color:#5B4A8B">1</b> / ${r.items.length}</p>`,
        talk: `${r.baskets.map(b => BASKETS[b].label).join(', ')} 바구니가 있어요. ${r.items[0].w}. 어느 바구니에 담을까요?` };
    },
    pickCount() { return 1; },
    enablePicking(r) { Object.assign(U, { k: 0, placed: [], errors: [], rts: [], busy: false }); render(r); U.shownAt = performance.now(); },
    markPicks() {},
    handle(op, v, el) {
      if (op !== 'put' || U.busy) return;
      const r = G.round, it = r.items[U.k];
      if (!it) return;
      noteTap(); U.busy = true;
      U.rts.push(Math.round(performance.now() - U.shownAt));
      const chosen = r.baskets[Number(v)], ok = chosen === it.cat;
      U.placed.push({ w: it.w, to: it.cat, ok });
      if (ok) {
        Sound.pop();
        el.classList.add('good');
        later(() => nextCard(r), 450);
      } else {
        U.errors.push({ w: it.w, chosen, cat: it.cat });
        el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
        const right = $('#so-b' + r.baskets.indexOf(it.cat)); if (right) right.classList.add('hint');
        const m = $('#so-msg'); if (m) m.textContent = `${eun(it.w)} "${BASKETS[it.cat].label}" 바구니예요`;
        Sound.speak(`${eun(it.w)} ${ieyo(BASKETS[it.cat].label)}`);
        later(() => nextCard(r), 1700);
      }
    },
    score(r, res) { return Math.round(100 * (r.items.length - res.errors.length) / r.items.length); },
    isRight(r) { return G.picks.errors.length <= 1; },
    reveal() { $$('#arena .so-basket').forEach(el => { el.disabled = true; }); },
    revealAfterReview() {},
    feedback(r) {
      const res = G.picks, n = r.items.length, bad = res.errors.length;
      return { tone: bad <= 1 ? 'good' : 'half', title: bad === 0 ? '다 맞게 담았어요!' : (bad <= 1 ? '잘 담으셨어요!' : '아깝네요!'),
        detail: `${n}개 중 ${n - bad}개를<br>맞게 담았어요`,
        talk: bad ? `${res.errors.slice(0, 2).map(e => `${eun(e.w)} ${BASKETS[e.cat].label}`).join(', ')}에 들어가요.` : '모두 알맞은 바구니에 담으셨어요.' };
    },
    detail(r, res) {
      const avg = a => (a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : '');
      return { mode: r.type, baskets: r.baskets, items: r.items.map(it => it.w + ':' + it.cat), nItems: r.items.length, nErrors: res.errors.length,
        errors: res.errors.map(e => `${e.w}→${e.chosen}(${e.cat})`), closeError: res.errors.filter(e => BASKETS[e.chosen].group === BASKETS[e.cat].group).length,
        rtMs: res.rts, meanRtMs: avg(res.rts) };
    },
    answerKey(r) { return r.items.map(it => it.w); },
    _test: { buildRound, LEVELS, BASKETS, EXCLUDE, wordsOf },
  });
})();
