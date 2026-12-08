'use strict';
/* =========================================================
   report.js - 가족용 두뇌 건강 리포트
   어르신(main)의 놀이 기록을 정리해서 보여줘요. 인터넷 없이도 탭 안의 기록으로 계산해요.
   ※ 놀이 기록을 정리한 것이지 의학적 진단이 아니에요. 화면과 파일 모두에 이 안내를 넣어요.

   점수 기준: 판마다 weightedScore(정답 점수 × 단계 가중치, 5단계 만점 = 140)를 100점으로 바꿔서 써요.
             단계가 오르면 같은 정답률이어도 점수가 올라가요.
   기준점:   놀이마다 처음 3회차의 판들 (그 사람의 "출발점")
   최근:     최근 14일의 판 (판이 적으면 최근 15판)
   ========================================================= */
const REPORT = (() => {
  const DAY = 86400000;
  const norm = t => Math.min(100, Math.max(0, (t.weightedScore || 0) / 1.4));
  const mean = a => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  const median = a => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y), m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
  const dayKey = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = d => { const x = new Date(d.getFullYear(), d.getMonth(), d.getDate()); x.setDate(x.getDate() - ((x.getDay() + 6) % 7)); return x; };
  const md = d => `${d.getMonth() + 1}.${d.getDate()}`;

  /* 자주 하는 실수: 놀이 기록의 detail 칸을 보고 실수 종류를 알아내요 */
  const MISTAKES = [
    { key: 'carry', text: '덧셈에서 받아올림을 빠뜨렸어요', tip: '물건값을 더할 때 천 원 자리를 한 번 더 확인하도록 도와 주세요', test: t => t.gameId === 'change' && t.detail.calcType === 'total' && t.detail.diff === -1000 },
    { key: 'borrow', text: '거스름돈 셈에서 받아내림을 빠뜨렸어요', tip: '거스름돈을 셀 때 천 원 자리를 함께 세어 보세요', test: t => t.gameId === 'change' && t.detail.calcType === 'change' && t.detail.diff === 1000 },
    { key: 'hour', text: '시간 계산에서 60분을 넘기는 곳을 헷갈렸어요', tip: '"60분이 넘으면 1시간이 늘어요"를 함께 말해 보세요', test: t => t.gameId === 'train' && Math.abs(t.detail.diffMin) === 60 },
    { key: 'lookalike', text: '비슷해 보이는 물건을 골랐어요', tip: '장 볼 때 물건 이름을 소리 내어 말하며 고르면 도움이 돼요', test: t => t.gameId === 'shop' && t.detail.falseLooksLike > 0 },
    { key: 'listmiss', text: '장보기 목록의 물건을 빠뜨렸어요', tip: '목록을 외울 때 따라 읽기를 권해 주세요', test: t => t.gameId === 'shop' && Array.isArray(t.detail.misses) && t.detail.misses.length > 0 },
    { key: 'mirror', text: '거울처럼 뒤집힌 모양과 헷갈렸어요', tip: '', test: t => t.gameId === 'shape' && t.detail.chosenKind === 'mirror' },
    { key: 'shape1', text: '블록 하나만 다른 모양을 같은 모양으로 봤어요', tip: '', test: t => t.gameId === 'shape' && t.detail.chosenKind === 'moved' },
    { key: 'edge', text: '그림 조각의 가장자리가 이어지는지 놓쳤어요', tip: '', test: t => t.gameId === 'puzzle' && (t.detail.chosenKind === 'look' || t.detail.chosenKind === 'turn') },
    { key: 'falsepress', text: '떨어지지 않은 글자 버튼을 눌렀어요', tip: '서두르지 않아도 된다고 말씀해 주세요', test: t => t.gameId === 'letters' && t.detail.falsePresses > 0 },
    { key: 'letmiss', text: '떨어지는 글자를 놓쳤어요', tip: '', test: t => t.gameId === 'letters' && t.detail.misses > 1 },
    { key: 'order', text: '숫자 차례를 건너뛰었어요', tip: '', test: t => t.gameId === 'numorder' && t.detail.errors > 1 },
    { key: 'cond', text: '두 가지 조건 중 하나만 확인했어요', tip: '조건을 하나씩 손가락으로 짚어 보며 확인하면 좋아요', test: t => t.gameId === 'neighbor' && !t.correct && (t.detail.chosenHasA !== t.detail.chosenHasB) },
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

    // 기준점: 놀이마다 처음 3회차
    const firstSess = {};
    sessions.forEach(s => { (firstSess[s.gameId] = firstSess[s.gameId] || []).length < 3 && firstSess[s.gameId].push(s.sessionId); });
    const baseIds = new Set(Object.values(firstSess).flat());

    // 영역별 점수
    R.cats = CATEGORIES.map(c => {
      const ct = trials.filter(t => t.category === c.id);
      const base = ct.filter(t => baseIds.has(t.sessionId));
      let recent = ct.filter(t => new Date(t.startedAt) >= t14 && !baseIds.has(t.sessionId));
      if (recent.length < 5) recent = ct.filter(t => !baseIds.has(t.sessionId)).slice(-15);
      const b = mean(base.map(norm)), r = mean(recent.map(norm));
      const games = new Set(ct.map(t => t.gameId)).size;
      const rtB = median(base.map(t => t.rtTotalMs).filter(Boolean)), rtR = median(recent.map(t => t.rtTotalMs).filter(Boolean));
      return { id: c.id, name: c.name, color: c.color, bg: c.bg, n: ct.length, nBase: base.length, nRecent: recent.length, games,
        base: b, recent: r, change: b !== null && r !== null && base.length >= 5 && recent.length >= 5 ? r - b : null, rtRatio: rtB && rtR ? rtR / rtB : null };
    });

    // 주별 추세 (최근 12주)
    const w0 = monday(now);
    R.weeks = range(12).map(k => {
      const start = new Date(w0); start.setDate(start.getDate() - 7 * (11 - k)); const end = new Date(start); end.setDate(end.getDate() + 7);
      const wt = trials.filter(t => { const d = new Date(t.startedAt); return d >= start && d < end; });
      const days = new Set(wt.map(t => dayKey(new Date(t.startedAt)))).size;
      return { start, score: wt.length ? mean(wt.map(norm)) : null, days, reset: resets.some(x => { const d = new Date(x.at); return d >= start && d < end; }) };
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
      if (c.change !== null && c.change <= -15) R.signals.push(`${c.name} 점수가 처음보다 많이 낮아졌어요 (${Math.round(c.change)}점)`);
      if (c.rtRatio && c.nBase >= 5 && c.nRecent >= 5 && c.rtRatio >= 1.4) R.signals.push(`${c.name} 놀이에서 답하는 속도가 처음보다 느려졌어요 (${Math.round((c.rtRatio - 1) * 100)}% 더 걸림)`);
    });
    const gap = Math.floor((now - R.lastPlay) / DAY);
    if (gap >= 7) R.signals.push(`최근 ${gap}일 동안 놀이를 하지 않으셨어요`);
    return R;
  }

  /* ---------- 그리기 ---------- */
  function trendSVG(weeks) {
    const W = 360, H = 130, L = 28, B = 22, pts = weeks.map((w, i) => ({ x: L + i * ((W - L - 8) / 11), y: w.score === null ? null : 8 + (1 - w.score / 100) * (H - B - 8), w }));
    let path = '', prev = null;
    pts.forEach(p => { if (p.y === null) { prev = null; return; } path += (prev ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1) + ' '; prev = p; });
    const grid = [0, 50, 100].map(v => { const y = 8 + (1 - v / 100) * (H - B - 8); return `<line x1="${L}" y1="${y}" x2="${W - 4}" y2="${y}" stroke="#EFE5D4"/><text x="${L - 6}" y="${y + 4}" text-anchor="end" font-size="10" fill="#8C8177">${v}</text>`; }).join('');
    const marks = pts.map(p => (p.w.reset ? `<line x1="${p.x}" y1="6" x2="${p.x}" y2="${H - B}" stroke="#E0803A" stroke-dasharray="3 3"/><text x="${p.x + 3}" y="16" font-size="9" fill="#B8501A">1단계로</text>` : '')
      + (p.y !== null ? `<circle cx="${p.x}" cy="${p.y}" r="3.5" fill="#1F5F6B"/>` : '')).join('');
    const labels = pts.filter((p, i) => i % 3 === 2 || i === 11).map((p, k, all) => `<text x="${p.x}" y="${H - 6}" text-anchor="${k === all.length - 1 ? 'end' : 'middle'}" font-size="10" fill="#8C8177">${md(p.w.start)}</text>`).join('');
    return `<svg viewBox="0 0 ${W} ${H}" width="100%" style="max-width:${W}px" role="img" aria-label="주별 평균 점수">${grid}<path d="${path}" fill="none" stroke="#1F5F6B" stroke-width="2.5" stroke-linejoin="round"/>${marks}${labels}</svg>`;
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
      <div class="rp-box"><h3>영역별 점수 <small>최근 2주 · 100점 기준</small></h3>${bars}
        <p class="rp-small">막대 위 세로선은 처음 시작할 때 점수예요. 단계가 오르면 점수도 함께 올라가요.</p></div>
      <div class="rp-box"><h3>주별 평균 점수 <small>최근 12주</small></h3>${trendSVG(R.weeks)}${resets}</div>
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
  .rp-note{margin-top:12px;font-size:13px;line-height:1.5;color:#5C5148;background:#FFF8EC;border-radius:12px;padding:10px 12px}`;
  // 파일로 저장할 때: 이 파일 하나만 열어도 보이게 모양을 함께 넣어요
  function fileHTML(R) {
    return `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(R.name)} 어르신 두뇌 건강 리포트</title><style>body{margin:0;padding:16px;background:#FBF6EC;color:#2B2520;font-family:'Noto Sans KR','Apple SD Gothic Neo','Malgun Gothic',sans-serif}
.wrapR{max-width:860px;margin:0 auto}@media (max-width:640px){.rp-grid{grid-template-columns:1fr!important}}${CSS}</style></head><body><div class="wrapR">${html(R)}</div></body></html>`;
  }
  return { build, html, fileHTML, CSS };
})();
