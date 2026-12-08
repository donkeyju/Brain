'use strict';
/* =========================================================
   report.js - 가족용 두뇌 건강 리포트
   어르신(main)의 놀이 기록을 정리해서 보여줘요. 인터넷 없이도 탭 안의 기록으로 계산해요.
   ※ 놀이 기록을 정리한 것이지 의학적 진단이 아니에요. 화면과 파일 모두에 이 안내를 넣어요.

   능력 점수 (0~100): 판마다 20 × (단계 − 1) + 20 × 정답률
     예) 1단계 다 맞힘 = 20, 3단계 80% = 56, 5단계 다 맞힘 = 100
     이 놀이들은 맞히면 단계가 오르고 틀리면 내려가서 정답률은 늘 비슷하게 머물러요.
     그래서 "몇 단계에서 얼마나 맞히는지"를 함께 봐야 실력이 보여요. (곱하는 가중치는 쓰지 않아요)
   합치는 순서: 판 → 회차 평균 → 하루·영역 평균 → 주·영역 평균
     판 수가 많은 놀이(10판)가 적은 놀이(5판)보다 크게 반영되지 않도록 회차 단위로 먼저 평균을 내요.
     같은 영역이면 어느 놀이를 하든 같은 저울로 점수가 쌓여요.
   기준점: 놀이마다 처음 3회차 (그 사람의 "출발점")   최근: 최근 14일
   ========================================================= */
const REPORT = (() => {
  const DAY = 86400000;
  const ability = t => Math.min(100, Math.max(0, 20 * ((t.level || 1) - 1) + 0.2 * (t.accuracyScore || 0)));
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const md = d => `${d.getMonth() + 1}.${d.getDate()}`;

  /* 자주 하는 실수: 놀이 기록의 detail 칸을 보고 실수 종류를 알아내요 */
  const MISTAKES = [
    { key: 'carry', text: '덧셈에서 받아올림을 빠뜨렸어요', tip: '물건값을 더할 때 천 원 자리를 한 번 더 확인하도록 도와 주세요', test: t => t.gameId === 'change' && t.detail.calcType === 'total' && t.detail.diff === -1000 },
    { key: 'borrow', text: '거스름돈 셈에서 받아내림을 빠뜨렸어요', tip: '거스름돈을 셀 때 천 원 자리를 함께 세어 보세요', test: t => t.gameId === 'change' && t.detail.calcType === 'change' && t.detail.diff === 1000 },
    { key: 'wmiss', text: '지갑 돈을 셀 때 한 장(개)을 빠뜨렸어요', tip: '지폐는 큰 돈부터 늘어놓고 하나씩 짚으며 세어 보세요', test: t => t.gameId === 'wallet' && t.detail.errKind === 'missOne' },
    { key: 'wfive', text: '5천 원과 5백 원(5만 원)을 헷갈렸어요', tip: '돈에 적힌 숫자의 0 개수를 함께 세어 보세요', test: t => t.gameId === 'wallet' && t.detail.errKind === 'five' },
    { key: 'wtrick', text: '장수가 많은 지갑을 돈이 많다고 골랐어요', tip: '', test: t => t.gameId === 'wallet' && t.detail.calcType === 'compare' && t.detail.trick && !t.correct },
    { key: 'hour', text: '시간 계산에서 60분을 넘기는 곳을 헷갈렸어요', tip: '"60분이 넘으면 1시간이 늘어요"를 함께 말해 보세요', test: t => t.gameId === 'train' && Math.abs(t.detail.diffMin) === 60 },
    { key: 'lookalike', text: '비슷해 보이는 물건을 골랐어요', tip: '장 볼 때 물건 이름을 소리 내어 말하며 고르면 도움이 돼요', test: t => t.gameId === 'shop' && t.detail.falseLooksLike > 0 },
    { key: 'listmiss', text: '장보기 목록의 물건을 빠뜨렸어요', tip: '목록을 외울 때 따라 읽기를 권해 주세요', test: t => t.gameId === 'shop' && Array.isArray(t.detail.misses) && t.detail.misses.length > 0 },
    { key: 'mirror', text: '거울처럼 뒤집힌 모양과 헷갈렸어요', tip: '', test: t => t.gameId === 'shape' && t.detail.chosenKind === 'mirror' },
    { key: 'shape1', text: '블록 하나만 다른 모양을 같은 모양으로 봤어요', tip: '', test: t => t.gameId === 'shape' && t.detail.chosenKind === 'moved' },
    { key: 'dotdiag', text: '점 잇기에서 대각선을 빠뜨렸어요', tip: '', test: t => t.gameId === 'dots' && t.detail.missingDiag > 0 },
    { key: 'dotmiss', text: '점 잇기에서 선을 빠뜨리거나 더 그렸어요', tip: '보기 그림의 선을 하나씩 손가락으로 짚어 보면 좋아요', test: t => t.gameId === 'dots' && !t.correct && !t.detail.missingDiag },
    { key: 'edge', text: '그림 조각의 가장자리가 이어지는지 놓쳤어요', tip: '', test: t => t.gameId === 'puzzle' && (t.detail.chosenKind === 'look' || t.detail.chosenKind === 'turn') },
    { key: 'falsepress', text: '떨어지지 않은 글자 버튼을 눌렀어요', tip: '서두르지 않아도 된다고 말씀해 주세요', test: t => t.gameId === 'letters' && t.detail.falsePresses > 0 },
    { key: 'letmiss', text: '떨어지는 글자를 놓쳤어요', tip: '', test: t => t.gameId === 'letters' && t.detail.misses > 1 },
    { key: 'nogo', text: '누르지 말아야 할 것을 눌렀어요', tip: '"한 번 보고 눌러도 늦지 않아요"라고 말씀해 주세요', test: t => t.gameId === 'mole' && t.detail.falseAlarms > 1 },
    { key: 'molemiss', text: '올라온 과일을 놓쳤어요', tip: '', test: t => t.gameId === 'mole' && t.detail.misses > 1 },
    { key: 'order', text: '숫자 차례를 건너뛰었어요', tip: '', test: t => t.gameId === 'numorder' && t.detail.errors > 1 },
    { key: 'sortclose', text: '비슷한 무리(과일·채소, 새·동물)를 헷갈렸어요', tip: '"이건 어디에 쓰는 거지?", "어디에 사는 거지?"를 함께 물어 보세요', test: t => t.gameId === 'sort' && t.detail.closeError > 0 },
    { key: 'cond', text: '두 가지 조건 중 하나만 확인했어요', tip: '조건을 하나씩 손가락으로 짚어 보며 확인하면 좋아요', test: t => t.gameId === 'neighbor' && !t.correct && (t.detail.chosenHasA !== t.detail.chosenHasB) },
    { key: 'drumseq', text: '울린 차례를 끝까지 기억하기 어려워했어요', tip: '함께 "둥, 덩, 징" 소리 내어 따라 하면 기억에 도움이 돼요', test: t => t.gameId === 'drum' && !t.correct && t.detail.firstErrorAt >= 3 },
    { key: 'drumrev', text: '거꾸로 치기에서 그대로 쳤어요', tip: '', test: t => t.gameId === 'drum' && t.detail.reversedByMistake },
    { key: 'track', text: '움직이는 것을 끝까지 따라가기 어려워했어요', tip: '다시 보기를 써도 괜찮다고 알려 주세요', test: t => (t.gameId === 'towel' || t.gameId === 'fruit') && !t.correct },
    { key: 'word', text: '낱말을 떠올리기 어려워했어요', tip: '대화할 때 물건 이름을 자주 불러 보세요', test: t => (t.gameId === 'word' || t.gameId === 'mimic' || t.gameId === 'proverb') && !t.correct },
  ];

  function build(pid) {
    const trials = Store.cache.trials.filter(t => (t.playerId || 'main') === pid && t.startedAt);
    const sessions = Store.cache.sessions.filter(s => (s.playerId || 'main') === pid && s.startedAt).sort((a, b) => String(a.startedAt).localeCompare(String(b.startedAt)));
    const now = new Date(), t14 = now - 14 * DAY, t30 = now - 30 * DAY;
    const resets = (G.byPlayer[pid] || { levelResets: [] }).levelResets;
    const R = { name: playerName(pid), made: now, nSessions: sessions.length, nTrials: trials.length, resets };
    if (sessions.length < 3) { R.notEnough = true; return R; }
    R.from = new Date(sessions[0].startedAt); R.to = new Date(sessions[sessions.length - 1].startedAt);

    // 회차 점수 = 그 회차 판들의 능력 점수 평균
    const bySess = {};
    trials.forEach(t => { (bySess[t.sessionId] = bySess[t.sessionId] || []).push(ability(t)); });
    const sessScore = sessions.filter(x => bySess[x.sessionId]).map(x => ({ id: x.sessionId, gameId: x.gameId, cat: x.category, d: new Date(x.startedAt), score: mean(bySess[x.sessionId]),
      rt: median(trials.filter(t => t.sessionId === x.sessionId).map(t => t.rtTotalMs).filter(Boolean)) }));
    // 기준점: 놀이마다 처음 3회차
    const seen = {};
    sessScore.forEach(x => { seen[x.gameId] = (seen[x.gameId] || 0) + 1; x.base = seen[x.gameId] <= 3; });
    // 하루·영역 점수 (그날 그 영역 회차들의 평균)
    const daily = {};      // daily[날짜][영역] = [회차 점수...]
    sessScore.forEach(x => { const k = dayKey(x.d); ((daily[k] = daily[k] || {})[x.cat] = daily[k][x.cat] || []).push(x.score); });
    const dayCat = (k, c) => (daily[k] && daily[k][c] ? mean(daily[k][c]) : null);
    const dayAll = k => { if (!daily[k]) return null; return mean(Object.keys(daily[k]).map(c => mean(daily[k][c]))); };

    // 영역별 점수 (최근 14일 하루 점수의 평균 vs 기준점 회차 평균)
    R.cats = CATEGORIES.map(c => {
      const cs = sessScore.filter(x => x.cat === c.id), base = cs.filter(x => x.base);
      const recentDays = Object.keys(daily).filter(k => new Date(k) >= new Date(dayKey(new Date(t14))) && daily[k][c.id]);
      let recentVals = recentDays.map(k => dayCat(k, c.id));
      const recentSess = cs.filter(x => !x.base && x.d >= t14);
      if (recentSess.length < 2) { const last = cs.filter(x => !x.base).slice(-4); recentVals = last.map(x => x.score); }
      const b = mean(base.map(x => x.score)), r = mean(recentVals);
      const rtB = median(base.map(x => x.rt).filter(Boolean)), rtR = median(cs.filter(x => !x.base).slice(-6).map(x => x.rt).filter(Boolean));
      const nRecent = recentSess.length >= 2 ? recentSess.length : cs.filter(x => !x.base).slice(-4).length;
      return { id: c.id, name: c.name, color: c.color, bg: c.bg, n: cs.length, nBase: base.length, nRecent,
        base: b, recent: r, change: b !== null && r !== null && base.length >= 2 && nRecent >= 2 ? r - b : null, rtRatio: rtB && rtR && base.length >= 2 && nRecent >= 3 ? rtR / rtB : null };
    });

    // 주별·영역별 (최근 8주): 그 주 하루 점수들의 평균
    const w0 = monday(now);
    R.weeks = range(8).map(k => {
      const start = new Date(w0); start.setDate(start.getDate() - 7 * (7 - k)); const end = new Date(start); end.setDate(end.getDate() + 7);
      const keys = Object.keys(daily).filter(d => { const x = new Date(d); return x >= start && x < end; });
      const cats = {}; CATEGORIES.forEach(c => { const v = keys.map(d => dayCat(d, c.id)).filter(v => v !== null); cats[c.id] = v.length ? mean(v) : null; });
      const all = keys.map(dayAll).filter(v => v !== null);
      return { start, cats, all: all.length ? mean(all) : null, reset: resets.some(x => { const d = new Date(x.at); return d >= start && d < end; }) };
    });
    // 일별 (최근 30일)
    R.days = range(30).map(k => {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (29 - k)), key = dayKey(d);
      const cats = {}; CATEGORIES.forEach(c => { cats[c.id] = dayCat(key, c.id); });
      return { d, all: dayAll(key), cats, reset: resets.some(x => dayKey(new Date(x.at)) === key) };
    });

    // 출석 (최근 5주 달력)
    R.playDays = new Set(sessions.map(s => dayKey(new Date(s.startedAt))));
    R.days30 = [...R.playDays].filter(k => new Date(k) >= new Date(dayKey(new Date(t30)))).length;
    R.lastPlay = new Date(sessions[sessions.length - 1].startedAt);
    R.catSessions30 = CATEGORIES.map(c => ({ name: c.name, color: c.color, n: sessions.filter(s => s.category === c.id && new Date(s.startedAt) >= t30).length }));

    // 자주 하는 실수 (최근 30일)
    const t30trials = trials.filter(t => new Date(t.startedAt) >= t30 && t.detail);
    R.mistakes = MISTAKES.map(m => ({ text: m.text, tip: m.tip, count: t30trials.filter(t => { try { return m.test(t); } catch (e) { return false; } }).length }))
      .filter(m => m.count >= 2).sort((a, b) => b.count - a.count).slice(0, 3);

    // 눈여겨볼 변화
    R.signals = [];
    R.cats.forEach(c => {
      if (c.change !== null && c.change <= -12) R.signals.push(`${c.name} 점수가 처음보다 많이 낮아졌어요 (${Math.round(c.change)}점)`);
      if (c.rtRatio && c.rtRatio >= 1.4) R.signals.push(`${c.name} 놀이에서 답하는 속도가 처음보다 느려졌어요 (${Math.round((c.rtRatio - 1) * 100)}% 더 걸림)`);
    });
    // 최근 2주와 그 앞 4주 비교 (요즘 갑자기 내려갔는지)
    const t42 = new Date(now - 42 * DAY);
    CATEGORIES.forEach(c => {
      const keys = Object.keys(daily).filter(k => daily[k][c.id]);
      const rec = keys.filter(k => new Date(k) >= new Date(dayKey(new Date(t14)))).map(k => dayCat(k, c.id));
      const prev = keys.filter(k => { const d = new Date(k); return d < new Date(dayKey(new Date(t14))) && d >= t42; }).map(k => dayCat(k, c.id));
      if (rec.length >= 2 && prev.length >= 3) { const d = mean(rec) - mean(prev); if (d <= -10) R.signals.push(`최근 2주 ${c.name} 점수가 그 전 4주보다 내려갔어요 (${Math.round(d)}점)`); }
    });
    const gap = Math.floor((now - R.lastPlay) / DAY);
    if (gap >= 7) R.signals.push(`최근 ${gap}일 동안 놀이를 하지 않으셨어요`);
    return R;
  }

  /* ---------- 그리기 ---------- */
  // 주별·영역별 표: 칸 색이 진할수록 점수가 높아요 (한눈에 영역끼리 비교)
  function weekTable(R) {
    const hex = (c, v) => { const a = Math.round(25 + (v / 100) * 200).toString(16).padStart(2, '0'); return c + a; };
    const cell = (v, color) => (v === null ? '<td class="rp-na">·</td>' : `<td style="background:${hex(color, v)};color:${v > 60 ? '#FFFFFF' : '#2B2520'}">${Math.round(v)}</td>`);
    const head = `<tr><th></th>${R.weeks.map(w => `<th>${md(w.start)}${w.reset ? '<sup title="1단계부터 다시">↺</sup>' : ''}</th>`).join('')}</tr>`;
    const rows = CATEGORIES.map(c => `<tr><th style="color:${c.color}">${c.name}</th>${R.weeks.map(w => cell(w.cats[c.id], c.color)).join('')}</tr>`).join('');
    const all = `<tr class="rp-all"><th>전체</th>${R.weeks.map(w => cell(w.all, '#1F5F6B')).join('')}</tr>`;
    return `<table class="rp-wk">${head}${rows}${all}</table>`;
  }
  // 일별 추세 (최근 30일): 전체 점수 선 + 영역별 작은 그래프
  function lineSVG(vals, W, H, color, opts) {
    const o = Object.assign({ pad: 6, left: 0, dots: true, width: 2.5 }, opts || {});
    const n = vals.length, x = i => o.left + o.pad + i * ((W - o.left - 2 * o.pad) / (n - 1)), y = v => o.pad + (1 - v / 100) * (H - 2 * o.pad - (o.bottom || 0));
    const pts = vals.map((v, i) => (v === null ? null : [x(i), y(v)])).filter(Boolean);
    const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join(' ');
    return { path: pts.length > 1 ? `<path d="${path}" fill="none" stroke="${color}" stroke-width="${o.width}" stroke-linejoin="round" stroke-linecap="round"/>` : '',
      dots: o.dots ? pts.map(p => `<circle cx="${p[0].toFixed(1)}" cy="${p[1].toFixed(1)}" r="${o.r || 3}" fill="${color}"/>`).join('') : '', x, y };
  }
  function dailyHTML(R) {
    const W = 760, H = 150, L = 28, B = 20, all = R.days.map(d => d.all);
    const ln = lineSVG(all, W, H, '#1F5F6B', { left: L, bottom: B, width: 3, r: 3.5 });
    const grid = [0, 50, 100].map(v => { const yy = ln.y(v); return `<line x1="${L}" y1="${yy}" x2="${W - 4}" y2="${yy}" stroke="#EFE5D4"/><text x="${L - 6}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#8C8177">${v}</text>`; }).join('');
    const marks = R.days.map((d, i) => (d.reset ? `<line x1="${ln.x(i)}" y1="4" x2="${ln.x(i)}" y2="${H - B}" stroke="#E0803A" stroke-dasharray="3 3"/>` : '')).join('');
    const labels = R.days.map((d, i) => (i % 5 === 4 || i === 29 ? `<text x="${ln.x(i)}" y="${H - 4}" text-anchor="${i === 29 ? 'end' : 'middle'}" font-size="11" fill="#8C8177">${md(d.d)}</text>` : '')).join('');
    const main = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="일별 평균 능력 점수">${grid}${marks}${ln.path}${ln.dots}${labels}</svg>`;
    const minis = CATEGORIES.map(c => {
      const v = R.days.map(d => d.cats[c.id]), last = v.filter(x => x !== null).pop(), sp = lineSVG(v, 120, 40, c.color, { pad: 4, width: 2, r: 2 });
      return `<div class="rp-mini"><span style="color:${c.color}">${c.name}</span><b>${last === undefined ? '-' : Math.round(last)}</b>
        <svg viewBox="0 0 120 40" width="100%" height="40" aria-hidden="true"><line x1="4" y1="20" x2="116" y2="20" stroke="#F3EEE6"/>${sp.path}${sp.dots}</svg></div>`;
    }).join('');
    return main + `<div class="rp-minis">${minis}</div>`;
  }
  function calendarHTML(R) {
    const start = monday(R.made); start.setDate(start.getDate() - 28);
    const head = ['월', '화', '수', '목', '금', '토', '일'].map(d => `<span class="rp-dow">${d}</span>`).join('');
    let cells = '';
    for (let i = 0; i < 35; i++) {
      const d = new Date(start); d.setDate(d.getDate() + i);
      const on = R.playDays.has(dayKey(d)), future = d > R.made;
      cells += `<span class="rp-day ${on ? 'on' : ''} ${future ? 'fut' : ''}" title="${md(d)}">${on ? '★' : d.getDate()}</span>`;
    }
    return `<div class="rp-cal">${head}${cells}</div>`;
  }
  function html(R) {
    const fmt = d => `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`;
    const disclaimer = `<p class="rp-note">이 리포트는 두뇌 놀이 기록을 정리한 것이며 <b>의학적 진단이 아닙니다.</b> 놀이 점수는 그날의 컨디션, 익숙해진 정도에 따라서도 달라져요.
      눈에 띄는 변화가 몇 주 이어지거나 생활에서 걱정되는 점이 있으면 가까운 <b>치매안심센터(보건소)</b>나 병원과 상담해 보세요.</p>`;
    const head = `<div class="rp-head"><div><h2>${esc(R.name)} 어르신 두뇌 건강 리포트</h2>
      <p>${R.notEnough ? '' : `기록 기간 ${fmt(R.from)} ~ ${fmt(R.to)} · `}만든 날 ${fmt(R.made)} · 회차 ${R.nSessions}번 · 판 ${R.nTrials}번</p></div></div>`;
    if (R.notEnough) return head + `<div class="rp-box"><h3>기록이 조금 더 필요해요</h3><p>놀이를 3번 이상 하시면 리포트를 만들 수 있어요. 지금 ${R.nSessions}번 하셨어요.</p></div>` + disclaimer;
    const word = c => (c.change === null ? (c.n ? '<span class="rp-tag gray">기준점을 쌓는 중</span>' : '<span class="rp-tag gray">아직 안 했어요</span>')
      : c.change >= 8 ? `<span class="rp-tag up">좋아졌어요 +${Math.round(c.change)}</span>` : c.change <= -8 ? `<span class="rp-tag down">낮아졌어요 ${Math.round(c.change)}</span>` : '<span class="rp-tag same">비슷해요</span>');
    const bars = R.cats.map(c => `<div class="rp-cat"><span class="rp-cname" style="color:${c.color}">${c.name}</span>
      <span class="rp-bar"><i style="width:${c.recent === null ? 0 : Math.round(c.recent)}%;background:${c.color}"></i>${c.base !== null && c.nBase >= 5 ? `<em style="left:${Math.round(c.base)}%" title="처음 점수"></em>` : ''}</span>
      <span class="rp-num">${c.recent === null ? '-' : Math.round(c.recent)}</span>${word(c)}</div>`).join('');
    const balance = R.catSessions30.map(c => `<span class="rp-chip" style="color:${c.color}">${c.name} ${c.n}</span>`).join('');
    const mistakes = R.mistakes.length ? R.mistakes.map(m => `<li><b>${m.text}</b> <span class="rp-cnt">${m.count}번</span>${m.tip ? `<br><small>${m.tip}</small>` : ''}</li>`).join('')
      : '<li>최근 30일 동안 자주 반복된 실수는 없어요.</li>';
    const signals = R.signals.length ? `<ul class="rp-sig">${R.signals.map(s => `<li>${s}</li>`).join('')}</ul><p class="rp-small">한두 번의 변화는 자연스러워요. 몇 주 이어지는지 지켜봐 주세요.</p>`
      : '<p class="rp-ok">지금은 눈에 띄는 변화가 없어요.</p>';
    const resets = R.resets.length ? `<p class="rp-small">단계를 1단계부터 다시 한 기록: ${R.resets.slice(-5).map(x => `${md(new Date(x.at))} ${GAMES[x.gameId] ? GAMES[x.gameId].name : x.gameId}(${x.from}→1)`).join(', ')}. 이때는 점수가 잠시 낮아질 수 있어요.</p>` : '';
    return head + `<div class="rp-grid">
      <div class="rp-box"><h3>영역별 점수 <small>최근 2주 · 능력 점수 0~100</small></h3>${bars}
        <p class="rp-small">막대 위 세로선은 처음 시작할 때 점수예요. 능력 점수는 단계와 정답률을 합친 점수예요 (예: 3단계에서 80% 맞히면 56점).</p></div>
      <div class="rp-box"><h3>주별 영역 점수 <small>최근 8주 · 진할수록 높아요</small></h3>${weekTable(R)}${resets}</div>
      <div class="rp-box rp-wide"><h3>일별 추세 <small>최근 30일 · 하루 평균 능력 점수 (점이 없는 날은 쉬신 날)</small></h3>${dailyHTML(R)}</div>
      <div class="rp-box"><h3>출석 <small>최근 5주 · 최근 30일 중 ${R.days30}일</small></h3>${calendarHTML(R)}
        <p class="rp-small">최근 30일 영역별 회차</p><div class="rp-chips">${balance}</div></div>
      <div class="rp-box"><h3>자주 하는 실수 <small>최근 30일</small></h3><ul class="rp-list">${mistakes}</ul>
        <h3 style="margin-top:10px">눈여겨볼 변화</h3>${signals}</div>
    </div>` + disclaimer;
  }
  // 리포트 모양 (앱 화면과 저장한 파일이 같은 모양이 되도록 한곳에 둬요)
  const CSS = `
  .rp-head h2{font-size:24px;margin:0 0 2px} .rp-head p{margin:0;color:#5C5148;font-size:14px}
  .rp-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:10px}
  .rp-box{background:#FFFFFF;border:2px solid #EFE5D4;border-radius:16px;padding:12px 14px}
  .rp-box h3{font-size:17px;margin:0 0 8px} .rp-box h3 small{font-size:12px;color:#8C8177;font-weight:700;margin-left:4px}
  .rp-cat{display:grid;grid-template-columns:64px 1fr 30px 112px;align-items:center;gap:6px;margin:5px 0;font-size:14px}
  .rp-cname{font-weight:900} .rp-num{font-weight:900;text-align:right}
  .rp-bar{position:relative;height:14px;border-radius:7px;background:#F3EEE6;overflow:visible}
  .rp-bar i{position:absolute;left:0;top:0;bottom:0;border-radius:7px;opacity:.85}
  .rp-bar em{position:absolute;top:-4px;bottom:-4px;width:3px;margin-left:-1px;background:#2B2520;border-radius:2px}
  .rp-tag{font-size:12px;font-weight:900;padding:2px 6px;border-radius:8px;text-align:center;white-space:nowrap}
  .rp-tag.up{background:#E3F1E7;color:#1E5E39} .rp-tag.down{background:#FBE3D3;color:#A0441A} .rp-tag.same{background:#EEF2F4;color:#3F5560} .rp-tag.gray{background:#F3EEE6;color:#8C8177}
  .rp-cal{display:grid;grid-template-columns:repeat(7,1fr);gap:3px;text-align:center;font-size:12px}
  .rp-dow{color:#8C8177;font-weight:700} .rp-day{padding:3px 0;border-radius:6px;background:#FBF6EC;color:#8C8177}
  .rp-day.on{background:#F6C945;color:#7A4A00;font-weight:900} .rp-day.fut{opacity:.35}
  .rp-chips{display:flex;flex-wrap:wrap;gap:4px} .rp-chip{font-size:12px;font-weight:900;background:#FBF6EC;border-radius:8px;padding:2px 6px}
  .rp-list,.rp-sig{margin:0;padding-left:18px;font-size:14px} .rp-list li,.rp-sig li{margin:4px 0} .rp-list small{color:#5C5148}
  .rp-cnt{font-size:12px;color:#B8501A;font-weight:900} .rp-sig li{color:#A0441A;font-weight:700}
  .rp-ok{color:#1E5E39;font-weight:700;font-size:14px;margin:0} .rp-small{font-size:12px;color:#5C5148;margin:6px 0 0}
  .rp-wide{grid-column:1 / -1}
  .rp-wk{width:100%;border-collapse:separate;border-spacing:2px;font-size:12px;text-align:center}
  .rp-wk th{font-weight:700;color:#8C8177;white-space:nowrap;font-size:11px} .rp-wk tr th:first-child{text-align:left;font-size:12px;font-weight:900}
  .rp-wk td{border-radius:5px;padding:3px 0;font-weight:900} .rp-wk td.rp-na{color:#CFC3AE} .rp-wk .rp-all th{color:#1F5F6B}
  .rp-wk sup{color:#B8501A;font-weight:900}
  .rp-minis{display:grid;grid-template-columns:repeat(6,1fr);gap:8px;margin-top:6px}
  .rp-mini{display:grid;grid-template-columns:1fr auto;align-items:center;font-size:12px;font-weight:900}
  .rp-mini svg{grid-column:1 / -1}
  .rp-note{margin-top:12px;font-size:13px;line-height:1.5;color:#5C5148;background:#FFF8EC;border-radius:12px;padding:10px 12px}`;
  // 파일로 저장할 때: 이 파일 하나만 열어도 보이게 모양을 함께 넣어요
  function fileHTML(R) {
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(R.name)} 어르신 두뇌 건강 리포트</title><style>body{margin:0;padding:16px;background:#FBF6EC;color:#2B2520;font-family:'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif}
.wrapR{max-width:860px;margin:0 auto}@media (max-width:640px){.rp-grid{grid-template-columns:1fr!important}.rp-minis{grid-template-columns:repeat(3,1fr)!important}}${CSS}</style></head><body><div class="wrapR">${html(R)}</div></body></html>`;
  }
  return { build, html, fileHTML, CSS };
})();
