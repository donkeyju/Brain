'use strict';
/* =========================================================
   app.js - 화면 흐름
   처음(카테고리) → 놀이 고르기 → 규칙 → 준비(3,2,1) → 놀이 5판 → 결과
   어떤 놀이든 같은 흐름으로 진행하고, 놀이마다 다른 부분은
   각 놀이 파일(games/*.js)이 알려준 함수로 처리해요.
   ========================================================= */

/* 지금 상태 */
const G = {
  // 사람 구분: main = 어르신(기본), family = 가족. 앱을 열 때마다 어르신으로 시작해요.
  player: 'main', names: { main: '', family: '가족' },
  byPlayer: { main: { levels: {}, levelResets: [] }, family: { levels: {}, levelResets: [] } },
  playerLabel: '', levels: {}, levelResets: [], game: null, catId: null, q: null,
  session: null, roundNo: 0, round: null, phase: 'idle',
  picks: [], pickTimes: [], answerShownAt: 0, trialStartedAt: '', lastTrial: null,
  replayUsed: 0, reviewCount: 0, pauseCount: 0, pauseMs: 0,
  hist: { typeHistory: [], prevAnswers: [] }, streakRight: 0, streakWrong: 0,
  sessionStarted: false, recFilter: 'all', recPlayer: 'main', course: null,
};
/* 지금 놀이하는 사람으로 바꿔요. G.levels·G.levelResets는 그 사람의 것을 가리켜요. */
const playerName = id => (id === 'main' ? (G.names.main || '어르신') : '가족');
function usePlayer(id) {
  G.player = id;
  G.levels = G.byPlayer[id].levels;
  G.levelResets = G.byPlayer[id].levelResets;
  G.playerLabel = playerName(id);
}
const ofPlayer = (rows, id) => rows.filter(x => (x.playerId || 'main') === (id || G.player));
usePlayer('main');
const levelOf = id => G.levels[id] || 1;
/* 이번 판이 "바로 문제"인지: 놀이 전체(direct: true) 또는 판마다(direct: r => ...) 정할 수 있어요 */
const isDirect = () => (typeof G.game.direct === 'function' ? G.game.direct(G.round) : !!G.game.direct);

/* ---------- 처음 화면: 카테고리 ---------- */
function renderHome() {
  const fam = G.player === 'family';
  $('#home-who').innerHTML = fam ? '<b style="color:#A3365A">가족이 해 보는 중이에요</b> · 기록은 어르신과 따로 쌓여요'
    : `${G.names.main ? esc(G.names.main) + ' 어르신' : '어르신'}, 오늘은 어떤 놀이를 해 볼까요?`;
  $('#btn-who').textContent = fam ? '어르신으로 돌아가기' : '가족이 해 볼게요';
  document.body.classList.toggle('family-mode', fam);
  $('#cat-cards').innerHTML = CATEGORIES.map(c => {
    const n = gamesIn(c.id).length;
    return `<button type="button" class="cat-card${n ? '' : ' soon'}" data-action="${n ? 'openCat' : 'soon'}" data-value="${c.id}" style="border-color:${n ? c.bg : '#EFE5D4'}">
      <span class="ico" style="background:${c.bg};color:${c.color}">${c.icon}</span>
      <span class="txt"><span class="name" style="color:${c.color}">${c.name}</span>
      <span class="desc">${c.desc}</span>
      <span class="chip" style="background:${n ? c.bg : '#EFE5D4'};color:${n ? c.color : '#5C5148'}">${n ? '놀이 ' + n + '개' : '준비 중'}</span></span></button>`;
  }).join('');
  updateSoundBtn();
}
function goHome() { G.phase = 'idle'; G.course = null; if (G.reloadPending) { location.reload(); return; } renderHome(); show('s-home'); }
function updateSoundBtn() {
  $('#sound-label').textContent = Sound.on ? '소리 켜짐' : '소리 꺼짐';
  $('#btn-sound').setAttribute('aria-pressed', String(Sound.on));
}

/* ---------- 놀이 고르기 ---------- */
function openCategory(catId) {
  G.course = null;                 // 놀이를 직접 고르면 섞어서 하기는 끝나요
  const c = CATEGORIES.find(x => x.id === catId);
  G.catId = catId;
  $('#cat-title').textContent = c.name;
  $('#cat-title').style.color = c.color;
  $('#game-cards').classList.toggle('four', gamesIn(catId).length >= 4);      // 놀이가 4개면 한 줄에 4칸
  $('#game-cards').innerHTML = gamesIn(catId).map(g => `<button type="button" class="card-btn" data-action="openGame" data-value="${g.id}">
      <span class="thumb">${g.thumb()}</span>
      <span class="name"${g.name.length > 7 ? ' style="font-size:23px;white-space:nowrap"' : ''}>${g.name}</span>
      <span class="desc">${g.short}</span>
      <span class="foot chip chip-teal">지금 ${levelOf(g.id)}단계</span></button>`).join('') + (gamesIn(catId).length >= 3 ? '' :
    '<div class="card-btn soon" style="align-items:center;justify-content:center;text-align:center"><span class="desc">새 놀이가<br>곧 생겨요</span></div>');
  show('s-cat');
}

/* ---------- 규칙 안내 ---------- */
function openGame(id) {
  G.game = GAMES[id];
  $('#rule-game').textContent = (G.course ? `섞어서 하기 ${G.course.idx + 1}/${G.course.games.length} · ` : '') + G.game.name;
  updateRuleLevel(); showResetAsk(false);
  $('#rule-cards').innerHTML = G.game.ruleCards().map(([pic, text], i) =>
    `<div class="rcard"><span class="num">${i + 1}</span><div class="pic">${pic}</div><p>${text}</p></div>`).join('');
  show('s-rule');
  if (matchMedia('(pointer: coarse)').matches) {         // 휴대폰이면 전체 화면 + 가로 고정 시도
    const el = document.documentElement;
    if (el.requestFullscreen && !document.fullscreenElement) {
      el.requestFullscreen().then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape').catch(() => {})).catch(() => {});
    }
  }
  Sound.speak(G.game.ruleTalk);
}

/* ---------- 한 번(5판) 시작 ---------- */
function startSession() {
  Timers.clear(); Runner.stop();
  const g = G.game, now = new Date();
  G.session = {
    sessionId: 's' + now.getTime().toString(36) + Math.floor(Math.random() * 1296).toString(36),
    gameId: g.id, category: g.category, startedAt: now.toISOString(), startLevel: levelOf(g.id), resetFrom: resetFromFor(g.id), courseId: G.course ? G.course.id : '',
  };
  G.roundNo = 0; G.hist = { typeHistory: [], prevAnswers: [] }; G.streakRight = 0; G.streakWrong = 0;
  G.sessionStarted = true;
  Store.saveSession(sessionSummary(false));
  prepareRound();
  const info = g.readyInfo(G.round);
  $('#ready-chip').textContent = `${G.round.level}단계 · ${info.chip}`;
  $('#ready-title').textContent = info.title;
  $('#ready-sub').innerHTML = info.sub;
  $('#ready-body').innerHTML = info.body;
  show('s-ready');
  Sound.speak(info.talk);
  let c = 3;
  $('#count').textContent = c;
  const tick = () => { c--; if (c <= 0) { startRound(); return; } $('#count').textContent = c; later(tick, 1100); };
  later(tick, 2200);
}
function prepareRound() {
  G.roundNo++;
  G.round = G.game.buildRound(levelOf(G.game.id), newSeed(), G.hist);
  G.picks = []; G.pickTimes = []; G.replayUsed = 0; G.reviewCount = 0; G.pauseCount = 0; G.pauseMs = 0; G.lastTrial = null;
}
// 판 수 칩 + 나가기(✕) 버튼. ✕는 패널 오른쪽 위 모서리에 걸쳐 놓아서 패널 안쪽 자리를 차지하지 않아요.
const chipHTML = extra => `<span class="chip${extra ? ' chip-warm' : ''}">${G.player === 'family' ? '가족 · ' : ''}${G.roundNo}/${roundsOf(G.game)}판${extra ? ' · ' + extra : ''}</span>
  <button type="button" class="exit-btn" data-action="exitAsk" aria-label="놀이 그만하기">${ICON.close}</button>`;
function setPanel(html) { $('#panel').innerHTML = html; }

function startRound() {
  Timers.clear(); Runner.stop();
  show('s-play');
  G.phase = 'intro';
  G.trialStartedAt = new Date().toISOString();
  G.game.setup(G.round, G.roundNo);
  if (isDirect()) { showQuestion(); return; }     // 속담처럼 "보기" 단계가 없는 놀이는 바로 문제
  const it = G.game.intro(G.round, G.roundNo);
  setPanel(`${chipHTML()}<h2 style="font-size:36px">${it.title}</h2>${it.html}`);
  Sound.speak(it.talk);
  later(() => watch(1), it.wait);
}

/* 보기: slow=1 보통, 1.6 = 천천히 다시 보기 */
function watch(slow) {
  if (G.hold) { later(() => watch(slow), 300); return; }     // 나가기 창이 열려 있으면 닫힐 때까지 기다려요
  G.phase = slow > 1 ? 'review' : 'watch';
  G.game.resetForPlay(G.round);
  watchPanel();
  G.game.play(G.round, slow, () => (slow > 1 ? afterReview() : onWatchDone()));
}
function watchPanel() {
  setPanel(`${chipHTML()}<h2 style="font-size:40px;color:#B8501A">${G.phase === 'review' ? '천천히 볼게요' : '잘 보세요!'}</h2>
    <p>${G.game.watchText(G.round)}</p><div class="grow"></div>
    <span class="note" style="text-align:left">진행 중</span><div class="bar"><i id="prog"></i></div>
    <button type="button" class="btn btn-line" data-action="pause">${ICON.pause} 잠깐 쉬기</button>`);
}
function onWatchDone() {
  G.phase = 'toQuestion';
  later(showQuestion, G.game.beforeQuestion(G.round));
}

/* ---------- 질문 ---------- */
function showQuestion() {
  const g = G.game, r = G.round;
  G.phase = 'answer'; G.picks = []; G.pickTimes = [];
  G.q = g.question(r);
  g.enablePicking(r);
  const left = 1 - G.replayUsed;
  setPanel(`${chipHTML(G.q.chip)}<h2 style="font-size:${G.q.size || 30}px">${G.q.head}</h2>
    ${G.q.sub ? `<p class="sub">${G.q.sub}</p>` : ''}${G.q.extra || ''}<div id="pickRows">${G.q.rows ? pickRowsHTML() : ''}</div><div class="grow"></div>
    ${G.q.buttons || ''}${isDirect() ? '' : `<button type="button" class="btn btn-line" data-action="replay" ${left > 0 ? '' : 'disabled'}>${ICON.replay} 한 번 더 보기</button>
    <span class="note">${left > 0 ? '다시 보기 1번 남았어요' : '다시 보기를 다 썼어요'}</span>`}`);
  Sound.speak(G.q.talk);
  G.answerShownAt = performance.now();
}
function pickRowsHTML() {   // 두 개를 순서대로 고르는 문제: 무엇을 골랐는지는 숨기고 "골랐어요"만
  return G.q.rows.map((label, i) => {
    const on = G.picks[i] !== undefined;
    return `<div class="pickRow"><b class="${on ? 'on' : ''}">${i + 1}</b><span ${on ? '' : 'class="sub"'}>${on ? '골랐어요' : label}</span></div>`;
  }).join('');
}
function onPick(v) {
  if (G.phase !== 'answer') return;
  const g = G.game, r = G.round, need = g.pickCount(r), now = performance.now();
  if (need === 1) { G.picks = [v]; G.pickTimes = [now]; g.markPicks(r, G.picks); evaluate(); return; }
  const last = G.picks[G.picks.length - 1];
  if (last === v) { G.picks.pop(); G.pickTimes.pop(); }           // 방금 고른 것을 다시 누르면 취소
  else if (!G.picks.includes(v)) { G.picks.push(v); G.pickTimes.push(now); }
  g.markPicks(r, G.picks);
  const rows = $('#pickRows'); if (rows) rows.innerHTML = pickRowsHTML();
  if (G.picks.length === need) { G.phase = 'locking'; later(evaluate, 450); }
}

/* 놀이가 스스로 입력을 다룰 때 쓰는 도구 (속담 놀이의 글자·조각 누르기) */
function noteTap() { if (G.phase === 'answer') G.pickTimes.push(performance.now()); }
function submitAnswer(picks) {
  if (G.phase !== 'answer') return;
  G.pickTimes.push(performance.now());
  G.picks = picks;
  evaluate();
}

/* ---------- 채점 + 기록 ---------- */
function evaluate() {
  const g = G.game, r = G.round, S = G.session;
  G.phase = 'feedback';
  const accuracy = g.score(r, G.picks), right = g.isRight ? g.isRight(r, accuracy) : accuracy === 100;   // 잡기 놀이처럼 "거의 다"를 맞음으로 보는 놀이는 isRight로 정해요
  const st = { level: levelOf(g.id), streakRight: G.streakRight, streakWrong: G.streakWrong };
  const levelBefore = st.level;
  const change = adapt(st, right);
  G.levels[g.id] = st.level; G.streakRight = st.streakRight; G.streakWrong = st.streakWrong;
  const sc = computeScores(accuracy, G.replayUsed, r.level);
  // ▶ 판별 원자료: 화면에서는 감점 없이 보여주지만, 기록에는 모두 남겨요
  const trial = Object.assign({
    trialId: S.sessionId + '-r' + G.roundNo, sessionId: S.sessionId, gameId: g.id, category: g.category,
    playerId: G.player, playerLabel: G.playerLabel, roundNo: G.roundNo, startedAt: G.trialStartedAt, answeredAt: new Date().toISOString(),
    level: levelBefore, levelAfter: st.level, questionType: r.type, seed: r.seed,
    accuracyScore: accuracy, correct: right, replayUsed: G.replayUsed, reviewCount: 0,
    pauseCount: G.pauseCount, pauseMs: Math.round(G.pauseMs),
    rtFirstMs: Math.round(G.pickTimes[0] - G.answerShownAt),
    rtTotalMs: Math.round(G.pickTimes[G.pickTimes.length - 1] - G.answerShownAt),
  }, sc, { appVersion: APP_VERSION, detail: g.detail(r, G.picks) });
  G.lastTrial = trial;
  Store.saveTrial(trial);
  Store.saveSession(sessionSummary(false));
  if (change !== 0) saveProfile();
  G.hist.typeHistory.push(r.type);
  G.hist.prevAnswers = g.answerKey(r);
  g.reveal(r, G.picks);
  Sound.chime(right);
  feedbackPanel(accuracy, change);
}
function feedbackPanel(acc, change) {
  const fb = G.game.feedback(G.round, acc);
  let title = '아쉬워요', color = '#B8501A', icon = ICON.replay;
  const tone = fb.tone || (acc === 100 ? 'good' : (acc > 0 ? 'half' : 'low'));   // 놀이가 제목·느낌을 정할 수도 있어요
  if (tone === 'good') { title = '맞았어요!'; color = '#2E7D4F'; icon = ICON.check; }
  else if (tone === 'half') { title = '아깝네요!'; icon = ICON.half; }
  if (fb.title) title = fb.title;
  const lvl = change > 0 ? '다음 판은 조금 어려워져요' : (change < 0 ? '다음 판은 조금 쉽게 할게요' : '');
  const last = G.roundNo >= roundsOf(G.game);
  setPanel(`${chipHTML()}
    <div class="titleRow"><span class="okIcon" style="background:${color}">${icon}</span><h2 style="font-size:28px;color:${color};white-space:nowrap">${title}</h2></div>
    <p>${fb.detail}</p>${lvl ? `<span class="lvl">${lvl}</span>` : ''}<div class="grow"></div>
    ${isDirect() ? '' : `<button type="button" class="btn btn-line" data-action="review" style="height:52px;font-size:20px">${ICON.replay} 천천히 다시 보기</button>`}
    <button type="button" class="btn btn-primary" data-action="next">${last ? '결과 보기' : '다음 판'} ${ICON.arrow}</button>`);
  Sound.speak(title.replace('!', '') + '. ' + fb.detail.replace(/<br>/g, ' ') + '. ' + fb.talk);
}
function afterReview() {
  if (G.lastTrial) {                 // 천천히 다시 본 횟수도 기록에 더해요
    G.lastTrial = Object.assign({}, G.lastTrial, { reviewCount: G.reviewCount });
    Store.saveTrial(G.lastTrial);
  }
  G.phase = 'feedback';
  G.game.revealAfterReview(G.round, G.picks);
  feedbackPanel(G.lastTrial ? G.lastTrial.accuracyScore : 0, 0);
}
function nextRound() {
  Timers.clear();
  if (G.roundNo >= roundsOf(G.game)) { finishSession(); return; }
  prepareRound();
  startRound();
}

/* ---------- 한 번(5판) 요약 ---------- */
function sessionSummary(completed) {
  const S = G.session;
  const ts = Store.cache.trials.filter(t => t.sessionId === S.sessionId);
  const mean = arr => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : null);
  return {
    sessionId: S.sessionId, gameId: S.gameId, category: S.category, playerId: G.player, playerLabel: G.playerLabel,
    startedAt: S.startedAt, endedAt: new Date().toISOString(), completed,
    startLevel: S.startLevel, endLevel: levelOf(S.gameId), resetFrom: S.resetFrom || '', maxLevel: ts.reduce((m, t) => Math.max(m, t.level), S.startLevel),
    nTrials: ts.length, correctCount: ts.filter(t => t.correct).length,
    sessionScore: mean(ts.map(t => t.trialScore)), weightedScore: mean(ts.map(t => t.weightedScore)),
    meanRtMs: mean(ts.map(t => t.rtTotalMs)), replayTotal: ts.reduce((a, t) => a + t.replayUsed, 0),
    reviewTotal: ts.reduce((a, t) => a + (t.reviewCount || 0), 0), pauseTotal: ts.reduce((a, t) => a + t.pauseCount, 0),
    device: { w: window.innerWidth, h: window.innerHeight, touch: matchMedia('(pointer: coarse)').matches },
    courseId: S.courseId || '', appVersion: APP_VERSION,
  };
}
/* ---------- 1단계부터 다시 (놀이별 난이도 초기화) ----------
   설명 화면에서 그 놀이만 1단계로 돌려요. 판·회차 기록은 지우지 않아요.
   대신 "언제, 몇 단계에서 1단계로 돌렸는지"를 profile.levelResets에 남기고,
   초기화 뒤 첫 회차 기록에 resetFrom(돌리기 전 단계)을 적어서 나중에 지표를 볼 때 구분할 수 있게 해요. */
function updateRuleLevel() {
  const lv = levelOf(G.game.id);
  $('#rule-level').textContent = `지금 ${lv}단계`;
  $('#rule-reset').hidden = lv <= 1;              // 이미 1단계면 버튼을 숨겨요
}
function showResetAsk(on) {
  $('#rule-main').hidden = on;
  $('#rule-ask').hidden = !on;
  if (on) Sound.speak('1단계부터 다시 할까요? 그동안의 기록은 그대로 남아요.');
}
function resetLevel() {
  const id = G.game.id, from = levelOf(id);
  if (from <= 1) { showResetAsk(false); return; }
  G.levels[id] = 1;
  G.streakRight = 0; G.streakWrong = 0;
  G.levelResets.push({ gameId: id, category: G.game.category, from, to: 1, at: new Date().toISOString(), appVersion: APP_VERSION });
  saveProfile();
  showResetAsk(false); updateRuleLevel();
  toast('1단계부터 시작해요. 기록은 그대로 있어요');
  Sound.speak('1단계부터 시작해요.');
}

// 이 놀이의 마지막 초기화가 마지막 회차보다 뒤면, 이번 회차가 "초기화 뒤 첫 회차"예요 (앱을 껐다 켜도 알 수 있게 저장된 기록으로 판단)
function resetFromFor(id) {
  const last = G.levelResets.filter(x => x.gameId === id).pop();
  if (!last) return '';
  const lastSess = ofPlayer(Store.cache.sessions).filter(s => s.gameId === id).map(s => s.startedAt).sort().pop();
  return !lastSess || last.at > lastSess ? last.from : '';
}

function saveProfile() {
  const bp = {};
  Object.keys(G.byPlayer).forEach(id => { bp[id] = { levels: Object.assign({}, G.byPlayer[id].levels), levelResets: G.byPlayer[id].levelResets.slice(-300) }; });
  const main = G.byPlayer.main;
  Store.saveProfile({ byPlayer: bp, names: Object.assign({}, G.names), levels: Object.assign({}, main.levels), levelResets: main.levelResets.slice(-300), level: main.levels.towel || 1, playerLabel: playerName('main'), soundOn: Sound.on, updatedAt: new Date().toISOString(), appVersion: APP_VERSION });
}
function finishSession() {
  G.phase = 'idle'; G.sessionStarted = false;
  const sum = sessionSummary(true);
  Store.saveSession(sum);
  saveProfile();
  const ts = Store.cache.trials.filter(t => t.sessionId === G.session.sessionId).sort((a, b) => a.roundNo - b.roundNo);
  $('#result-game').textContent = G.game.name;
  $('#result-line').innerHTML = `${ts.length}판 중 <span style="color:#2E7D4F">${sum.correctCount}판</span>을 맞히셨어요`;
  $('#marks').classList.toggle('many', ts.length > 5);
  $('#marks').innerHTML = ts.map(t => {
    const ok = t.accuracyScore === 100, part = !ok && t.accuracyScore > 0;
    const style = ok ? 'background:#2E7D4F;color:#FFFFFF' : 'background:#FFFFFF;border:3px solid #B8501A;color:#B8501A';
    return `<div class="m"><div class="dot" style="${style}">${ok ? ICON.check : (part ? ICON.half : ICON.replay)}</div>${t.roundNo}판</div>`;
  }).join('');
  $('#result-info').textContent = `지금 ${levelOf(G.game.id)}단계예요` + (sum.endLevel > sum.startLevel ? ' · 오늘 한 단계 올라갔어요!' : '');
  resultButtons('normal');
  $('#result-title').textContent = '오늘도 수고하셨어요!';
  $('#result-hint').textContent = '초록 체크는 맞힌 판, 주황은 다시 본 판이에요';
  if (G.course) { courseStep(sum, ts); return; }
  show('s-result');
  Sound.speak(`오늘도 수고하셨어요. ${ts.length}판 중 ${sum.correctCount}판을 맞히셨어요.`);
}
function resultButtons(mode) {      // normal / course(중간) / done(섞어서 하기 끝)
  $('#res-next').hidden = mode !== 'course';
  $('#res-again').hidden = mode === 'course';
  $('#res-again').textContent = mode === 'done' ? '한 번 더 섞어서' : '한 판 더';
  $('#res-again').dataset.action = mode === 'done' ? 'course' : 'again';
  $('#res-other').hidden = mode !== 'normal';
  $('#res-brag').hidden = mode === 'course';
  $('#res-home').textContent = mode === 'course' ? '여기까지 할게요' : '처음 화면으로';
}

/* ---------- 섞어서 하기 (랜덤 플레이) ----------
   영역마다 놀이를 하나씩 골라(최근에 덜 한 놀이를 먼저) 순서를 섞고, 놀이마다 2~3판씩 이어서 해요.
   회차 기록에는 courseId가 붙어서 나중에 "섞어서 한 날"을 따로 볼 수 있어요. */
function startCourse() {
  const mine = ofPlayer(Store.cache.sessions);
  const lastAt = id => mine.filter(x => x.gameId === id).reduce((m, x) => Math.max(m, new Date(x.startedAt).getTime() || 0), 0);
  const games = shuffle(Math.random, CATEGORIES.map(c => {
    const gs = gamesIn(c.id).slice().sort((a, b) => lastAt(a.id) - lastAt(b.id));
    if (!gs.length) return null;
    const pool = gs.slice(0, Math.min(2, gs.length));
    return pool[Math.floor(Math.random() * pool.length)].id;
  }).filter(Boolean));
  G.course = { id: 'c' + Date.now().toString(36), games, idx: 0, results: [] };
  Sound.speak(`섞어서 하기를 시작해요. 놀이 ${games.length}개를 조금씩 해 볼게요.`);
  openGame(games[0]);
}
function courseStep(sum, ts) {
  const C = G.course;
  C.results.push({ gameId: G.game.id, n: ts.length, ok: sum.correctCount });
  C.idx++;
  const marks = C.results.map(x => `<div class="m"><div class="dot" style="${x.ok === x.n ? 'background:#2E7D4F;color:#FFFFFF' : 'background:#FFFFFF;border:3px solid #B8501A;color:#B8501A'}">${x.ok}/${x.n}</div><span class="cname">${GAMES[x.gameId].name.split(' ').slice(0, 2).join(' ')}</span></div>`).join('');
  $('#marks').classList.add('many');
  $('#marks').innerHTML = marks;
  if (C.idx < C.games.length) {
    const next = GAMES[C.games[C.idx]];
    $('#result-game').textContent = `섞어서 하기 ${C.idx}/${C.games.length} · ${G.game.name}`;
    $('#result-title').textContent = '잘하셨어요!';
    $('#result-hint').textContent = '지금까지 한 놀이예요 (맞힌 판 / 한 판)';
    $('#result-info').textContent = `다음 놀이: ${next.name}`;
    $('#res-next').textContent = `다음 놀이 (${C.idx + 1}/${C.games.length})`;
    resultButtons('course');
    show('s-result');
    Sound.speak(`잘하셨어요. 다음은 ${next.name}예요.`.replace(/(.)예요\.$/, (m, ch) => (hasBatchim(ch) ? ch + '이에요.' : m)));
    return;
  }
  const n = C.results.reduce((a, x) => a + x.n, 0), ok = C.results.reduce((a, x) => a + x.ok, 0);
  const now = new Date(), month = ofPlayer(Store.cache.sessions).filter(s => { const d = new Date(s.startedAt); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
  const days = new Set(month.map(s => new Date(s.startedAt).toDateString())).size;
  $('#result-game').textContent = `섞어서 하기 완료 · 놀이 ${C.results.length}개`;
  $('#result-title').textContent = '오늘의 두뇌 운동 끝!';
  $('#result-line').innerHTML = `${n}판 중 <span style="color:#2E7D4F">${ok}판</span>을 맞히셨어요`;
  $('#result-hint').textContent = '놀이마다 맞힌 판 / 한 판이에요';
  $('#result-info').innerHTML = `오늘 출석 도장 ★ · 이번 달 ${days}일 하셨어요`;
  G.courseDone = { n, ok, games: C.results.length };
  resultButtons('done');
  G.course = null;
  show('s-result');
  Sound.speak(`오늘의 두뇌 운동을 모두 마치셨어요. 이번 달 ${days}일 하셨어요. 정말 잘하셨어요.`);
}
function quitSession(then) {
  if (G.hold) closeExit(false);
  Runner.stop(); Timers.clear();
  if (G.session && G.sessionStarted) Store.saveSession(sessionSummary(false));   // 중간에 그만둔 것도 기록
  G.sessionStarted = false; G.phase = 'idle';
  then();
}

/* ---------- 놀이 중 나가기 ----------
   패널 오른쪽 위 ✕ 버튼(또는 휴대폰 뒤로 가기)을 누르면 놀이를 멈추고 "그만할까요?"를 물어요.
   잘못 눌렀을 때를 위해 바로 끝내지 않고, "계속할게요"를 누르면 멈춘 곳부터 이어서 해요. */
function openExit() {
  if (G.hold) return;
  G.hold = true;                                            // 가나다 떨어지기처럼 움직이는 놀이도 멈춰요
  G.exitPaused = (G.phase === 'watch' || G.phase === 'review') && Runner.pause();
  Sound.stop();
  $('#exitBox').classList.add('on');
  Sound.speak('놀이를 그만할까요?');
}
function closeExit(resume) {
  $('#exitBox').classList.remove('on');
  if (resume && G.exitPaused) G.pauseMs += Runner.resume();
  G.exitPaused = false; G.hold = false;
}

/* 휴대폰 뒤로 가기: 처음 화면이 아닐 때 기록(history)에 한 칸을 넣어 두고,
   뒤로 가기를 누르면 사이트를 떠나는 대신 앞 화면으로 돌아가요. */
function ensureGuard() { if (!G.guard) { try { history.pushState({ brain: 1 }, ''); G.guard = true; } catch (e) { /* 막힌 곳에서는 그냥 둬요 */ } } }
function onBack() {
  G.guard = false;
  const cur = ($('.screen.on') || {}).id;
  if (cur === 's-home') return;
  if (cur === 's-play') { ensureGuard(); if (G.hold) closeExit(true); else openExit(); return; }
  if (cur === 's-result') { ACTIONS.other(); return; }
  if (cur === 's-report') { openRecords(); return; }
  if (cur === 's-rule' || cur === 's-ready') { quitSession(() => openCategory(G.catId || G.game.category)); return; }
  goHome();
}
window.addEventListener('popstate', onBack);
{ const baseShow = show; show = id => { baseShow(id); if (id !== 's-home') ensureGuard(); }; }

/* ---------- 설치형 웹앱 (인터넷 없이 쓰기) ----------
   GitHub Pages 같은 일반 웹에서 열었을 때만 서비스 워커(sw.js)를 켜요. claude.ai 안에서는 켜지 않아요.
   새 버전을 받으면 놀이 중에는 그대로 두고, 처음 화면으로 갈 때 새 버전으로 바꿔요. */
const IS_STANDALONE = matchMedia('(display-mode: fullscreen)').matches || matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const IS_SAMSUNG = /SamsungBrowser/i.test(navigator.userAgent);      // 갤럭시 기본 브라우저(삼성 인터넷)
if ('serviceWorker' in navigator && !window.claude && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  const hadController = !!navigator.serviceWorker.controller;      // 처음 설치할 때는 다시 불러오지 않아요
  navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController) return;
    if (($('.screen.on') || {}).id === 's-home') location.reload(); else G.reloadPending = true;
  });
}
// 브라우저가 저장 공간이 모자랄 때 기록을 지우지 않도록 "오래 보관"을 요청해요 (설치한 앱은 대개 바로 허락돼요)
if (!window.claude && navigator.storage && navigator.storage.persist) navigator.storage.persisted().then(ok => ok || navigator.storage.persist()).catch(() => {});
// "휴대폰에 설치" 버튼: 안드로이드 크롬은 설치 창을 바로 띄우고, 아이폰은 방법을 알려줘요
let installPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); installPrompt = e; if (!IS_STANDALONE) $('#btn-install').hidden = false; });
window.addEventListener('appinstalled', () => { installPrompt = null; $('#btn-install').hidden = true; toast('홈 화면에 설치했어요. 이제 인터넷 없이도 열려요'); });
if ((IS_IOS || IS_SAMSUNG) && !IS_STANDALONE && !window.claude) $('#btn-install').hidden = false;
async function installApp() {
  // 삼성 인터넷은 설치 창이 안 뜨는 경우가 있어서, 메뉴로 추가하는 방법을 먼저 알려줘요
  if (IS_SAMSUNG) {
    toast('오른쪽 아래 메뉴(≡) → "현재 페이지 추가" → "홈 화면"을 눌러 주세요', 8000);
    Sound.speak('메뉴를 누르고, 현재 페이지 추가, 홈 화면을 눌러 주세요.');
    if (installPrompt) { installPrompt.prompt(); installPrompt.userChoice.catch(() => {}); installPrompt = null; }
    return;
  }
  if (installPrompt) { installPrompt.prompt(); const r = await installPrompt.userChoice.catch(() => null); if (r && r.outcome === 'accepted') $('#btn-install').hidden = true; installPrompt = null; return; }
  if (IS_IOS) { toast('사파리 아래쪽 공유 버튼 → "홈 화면에 추가"를 눌러 주세요', 6000); Sound.speak('아래쪽 공유 버튼을 누르고, 홈 화면에 추가를 눌러 주세요.'); return; }
  toast('브라우저 메뉴(⋮) → "앱 설치" 또는 "홈 화면에 추가"를 눌러 주세요', 6000);
}

/* ---------- 잠깐 쉬기 ---------- */
function pauseGame(auto) {
  if (G.phase !== 'watch' && G.phase !== 'review') return;
  if (!Runner.pause()) return;
  G.pauseCount++;
  setPanel(`${chipHTML()}<h2 style="font-size:40px">쉬는 중</h2>
    <p>${auto ? '화면을 벗어나서<br>잠깐 멈췄어요' : '준비되면<br>눌러 주세요'}</p><div class="grow"></div>
    <button type="button" class="btn btn-primary" data-action="resume">${ICON.play} 다시 하기</button>
    <button type="button" class="btn btn-gray" data-action="quit">그만하기</button>`);
}
function resumeGame() { G.pauseMs += Runner.resume(); watchPanel(); }

/* ---------- 보호자용 기록 ---------- */
async function openRecords() {
  G.recPlayer = G.player;
  show('s-records');
  renderRecords();
  await Store.loadHistory();
  renderRecords();
}
function renderRecords() {
  const modeText = { cloud: '클라우드에 저장 중', local: '이 기기에 저장 중', memory: '임시 저장 (새로고침하면 사라져요)' };
  $('#store-chip').textContent = Store.ready ? modeText[Store.mode] : '불러오는 중…';
  $('#btn-csv-save').hidden = !Store.downloads;
  const f = G.recFilter;
  // 놀이가 많아져서 카테고리 차례로 한 줄에 놓고 옆으로 밀어 보게 했어요
  $('#rec-filters').innerHTML = [['all', '전체']].concat(CATEGORIES.flatMap(c => gamesIn(c.id).map(g => [g.id, g.name]))).map(([id, name]) =>
    `<button type="button" class="btn btn-gray ${f === id ? 'on' : ''}" data-action="filter" data-value="${id}" aria-pressed="${f === id}">${name}</button>`).join('');
  const who = G.recPlayer, whoLv = id => G.byPlayer[who].levels[id] || 1;
  $('#rec-who').innerHTML = ['main', 'family'].map(id => `<button type="button" class="btn btn-gray btn-small ${who === id ? 'on' : ''}" data-action="recWho" data-value="${id}" aria-pressed="${who === id}">${id === 'main' ? playerName('main') : '가족'}</button>`).join('');
  const ts = ofPlayer(Store.cache.trials, who).filter(t => f === 'all' || t.gameId === f);
  const ss = ofPlayer(Store.cache.sessions, who).filter(s => f === 'all' || s.gameId === f).sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));
  const done = ss.filter(s => s.completed && s.sessionScore !== null).slice(0, 5);
  const avg = done.length ? Math.round(done.reduce((a, s) => a + s.sessionScore, 0) / done.length) : '-';
  const recent = ts.slice(-25);
  const rt = recent.length ? (recent.reduce((a, t) => a + t.rtTotalMs, 0) / recent.length / 1000).toFixed(1) + '초' : '-';
  const lv = f === 'all' ? GAME_ORDER.map(id => `${GAMES[id].name.split(' ')[0]} ${whoLv(id)}`).join(' · ') : whoLv(f) + '단계';
  $('#stats').innerHTML = `
    <div class="stat"><small>지금 단계</small><b style="font-size:${f === 'all' ? 16 : 20}px">${lv}</b></div>
    <div class="stat"><small>최근 5회 평균 점수 (100점 기준)</small><b>${avg}</b></div>
    <div class="stat"><small>최근 25판 평균 반응 시간</small><b>${rt}</b></div>
    <div class="stat"><small>쌓인 기록</small><b>${ss.length}회 · ${ts.length}판</b></div>
    <label for="playerLabel">어르신 이름 (리포트와 파일 이름에 쓰여요)</label>
    <input id="playerLabel" type="text" maxlength="20" placeholder="예: 김순자">`;
  $('#playerLabel').value = G.names.main;
  $('#btn-sess-save').hidden = !Store.downloads;
  $('#btn-report').hidden = who !== 'main';
  const fmt = iso => { const d = new Date(iso); return isNaN(d) ? '-' : `${d.getMonth() + 1}.${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
  $('#rec-table').innerHTML = ss.length ? `<table>
    <thead><tr><th>날짜</th><th>놀이</th><th>판</th><th>맞힘</th><th>점수</th><th>가중</th><th>반응(초)</th><th>다시보기</th><th>단계</th><th>완료</th></tr></thead>
    <tbody>${ss.map(s => `<tr><td>${fmt(s.startedAt)}</td><td>${GAMES[s.gameId] ? GAMES[s.gameId].name : esc(s.gameId)}</td><td>${s.nTrials}</td><td>${s.correctCount}</td>
      <td>${s.sessionScore ?? '-'}</td><td>${s.weightedScore ?? '-'}</td><td>${s.meanRtMs ? (s.meanRtMs / 1000).toFixed(1) : '-'}</td>
      <td>${(s.replayTotal || 0) + (s.reviewTotal || 0)}</td><td>${s.startLevel}→${s.endLevel}${s.resetFrom ? `<br><small class="reset-note">${s.resetFrom}단계에서<br>1단계로 다시</small>` : ''}</td><td>${s.completed ? '예' : '중단'}</td></tr>`).join('')}</tbody></table>`
    : '<div class="empty">아직 기록이 없어요. 한 판 해 보세요!</div>';
}
const filteredTrials = () => ofPlayer(Store.cache.trials, G.recPlayer).filter(t => G.recFilter === 'all' || t.gameId === G.recFilter);
const filteredSessions = () => ofPlayer(Store.cache.sessions, G.recPlayer).filter(s => G.recFilter === 'all' || s.gameId === G.recFilter);
// 파일 이름: 두뇌놀이터_이름_놀이_날짜 (어느 게 최신인지, 누구 것인지 바로 알 수 있게)
function fileName(kind, ext) {
  const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const game = G.recFilter === 'all' ? '전체' : (GAMES[G.recFilter] ? GAMES[G.recFilter].name.replace(/\s/g, '') : G.recFilter);
  const who = playerName(G.recPlayer).replace(/[\\/:*?"<>|\s]/g, '');
  return `두뇌놀이터_${who}_${game}_${kind}_${day}.${ext}`;
}
const SESSION_COLS = ['sessionId', 'gameId', 'category', 'playerId', 'playerLabel', 'startedAt', 'endedAt', 'nTrials', 'correctCount', 'sessionScore', 'weightedScore',
  'meanRtMs', 'startLevel', 'endLevel', 'maxLevel', 'resetFrom', 'courseId', 'replayTotal', 'reviewTotal', 'pauseTotal', 'completed', 'appVersion'];
const sessionsCSV = rows => [SESSION_COLS.join(',')].concat(rows.map(s => SESSION_COLS.map(k => { const v = s[k] ?? ''; const t = String(v); return /[",\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; }).join(','))).join('\n');
async function copyText(text, okMsg) {
  try { await navigator.clipboard.writeText(text); toast(okMsg || '복사했어요'); }
  catch (e) { $('#copyText').value = text; $('#copyBox').classList.add('on'); }
}

/* ---------- 버튼 처리: data-action 이름으로 할 일을 찾아요 ---------- */
const ACTIONS = {
  course() { startCourse(); },
  courseNext() { if (G.course && G.course.idx < G.course.games.length) openGame(G.course.games[G.course.idx]); },
  install() { installApp(); },
  resetAsk() { showResetAsk(true); },
  resetNo() { showResetAsk(false); },
  resetYes() { resetLevel(); },
  exitAsk() { openExit(); },
  exitNo() { closeExit(true); },
  exitTo(el) { const to = el.dataset.value; quitSession(to === 'cat' ? () => openCategory(G.game.category) : goHome); },
  openCat(el) { openCategory(el.dataset.value); },
  soon() { toast('곧 새 놀이가 생겨요'); },
  openGame(el) { openGame(el.dataset.value); },
  backCat() { openCategory(G.game.category); },
  listen() { Sound.speak(G.game.ruleTalk); },
  ruleOk() { startSession(); },
  sound() { Sound.on = !Sound.on; if (!Sound.on) Sound.stop(); updateSoundBtn(); saveProfile(); },
  skipCount() { Timers.clear(); startRound(); },
  pause() { pauseGame(false); },
  resume() { resumeGame(); },
  quit() { quitSession(goHome); },
  pick(el) { onPick(Number(el.dataset.value)); },
  game(el) { if (G.phase === 'answer' && G.game.handle) G.game.handle(el.dataset.op, el.dataset.value, el); },
  replay() {
    if (G.phase !== 'answer' || G.replayUsed >= 1) return;
    G.replayUsed++; G.picks = [];
    watch(1);
  },
  review() { if (G.phase !== 'feedback') return; G.reviewCount++; watch(1.6); },
  next() { if (G.phase === 'feedback') nextRound(); },
  again() { startSession(); },
  other() { quitSession(() => openCategory(G.game.category)); },
  home() { quitSession(goHome); },
  records() { openRecords(); },
  filter(el) { G.recFilter = el.dataset.value; renderRecords(); },
  brag() {
    if (G.courseDone && $('#res-again').dataset.action === 'course') { const d = G.courseDone; copyText(`오늘 두뇌 놀이 ${d.games}개를 섞어서 모두 했어요! ${d.n}판 중 ${d.ok}판을 맞혔어요.`, '자랑 글을 복사했어요. 문자에 붙여 넣어 보내세요'); return; }
    const s = Store.cache.sessions.find(x => G.session && x.sessionId === G.session.sessionId);
    const text = s ? `오늘 ${G.game.name} 두뇌 놀이에서 ${s.nTrials}판 중 ${s.correctCount}판을 맞혔어요! 지금 ${levelOf(G.game.id)}단계예요.` : '오늘 두뇌 놀이를 했어요!';
    copyText(text, '자랑 글을 복사했어요. 문자에 붙여 넣어 보내세요');
  },
  async csvSave() {
    if (!Store.downloads) return;
    try { await Store.downloads.save({ filename: fileName('판별기록', 'csv'), data: toCSV(filteredTrials()) }); toast('파일을 저장했어요'); }
    catch (e) { if (!e || e.code !== 'declined') toast('파일을 저장하지 못했어요. 복사를 이용해 주세요'); }
  },
  csvCopy() { copyText(toCSV(filteredTrials())); },
  async sessCsvSave() {
    try { await Store.downloads.save({ filename: fileName('회차요약', 'csv'), data: sessionsCSV(filteredSessions()) }); toast('파일을 저장했어요'); }
    catch (e) { toast('파일을 저장하지 못했어요'); }
  },
  recWho(el) { G.recPlayer = el.dataset.value; renderRecords(); },
  report() {
    G.reportData = REPORT.build('main');
    $('#report-body').innerHTML = REPORT.html(G.reportData);
    $('#btn-report-save').hidden = !Store.downloads;
    show('s-report');
  },
  async reportSave() {
    const R = G.reportData; if (!R || !Store.downloads) return;
    const d = new Date(), day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    try { await Store.downloads.save({ filename: `두뇌놀이터_${R.name.replace(/[\\/:*?"<>|\s]/g, '')}_리포트_${day}.html`, data: REPORT.fileHTML(R) }); toast('리포트 파일을 저장했어요'); }
    catch (e) { toast('파일을 저장하지 못했어요'); }
  },
  switchPlayer() {
    usePlayer(G.player === 'main' ? 'family' : 'main');
    renderHome();
    toast(G.player === 'family' ? '가족 기록으로 따로 쌓여요' : `${playerName('main')} 기록으로 돌아왔어요`);
  },
  jsonCopy() { copyText(JSON.stringify({ profile: Store.cache.profile, sessions: Store.cache.sessions, trials: Store.cache.trials }, null, 2)); },
  closeCopy() { $('#copyBox').classList.remove('on'); },
  rotateOk() { document.body.classList.add('force-portrait'); },
};
document.addEventListener('click', e => {
  const el = e.target.closest('[data-action]');
  if (!el || el.disabled) return;
  Sound.unlock();
  const fn = ACTIONS[el.dataset.action];
  if (fn) fn(el);
});
document.addEventListener('change', e => {
  if (e.target.id === 'playerLabel') { G.names.main = e.target.value.trim().slice(0, 20); usePlayer(G.player); saveProfile(); renderRecords(); toast('어르신 이름을 저장했어요'); }
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseGame(true); });   // 다른 앱으로 가면 잠깐 멈춤
window.addEventListener('resize', fit);
window.addEventListener('orientationchange', () => setTimeout(fit, 200));

/* ---------- 시작! ---------- */
$$('.app-ver').forEach(el => { el.textContent = '버전 ' + APP_VERSION; });
document.head.insertAdjacentHTML('beforeend', `<style id="rp-css">${REPORT.CSS}</style>`);
fit();
goHome();
Store.init().then(() => {
  const p = Store.cache.profile;
  if (p && !G.sessionStarted) {               // 지난번 단계와 설정을 이어서
    const loadLevels = (src, dst) => { if (src && typeof src === 'object') Object.keys(src).forEach(k => { const v = src[k]; if (v >= 1 && v <= MAX_LEVEL) dst[k] = v; }); };
    if (p.byPlayer && typeof p.byPlayer === 'object') {             // 사람별로 저장된 형식
      Object.keys(G.byPlayer).forEach(id => { const b = p.byPlayer[id]; if (!b) return;
        loadLevels(b.levels, G.byPlayer[id].levels); if (Array.isArray(b.levelResets)) G.byPlayer[id].levelResets.push(...b.levelResets); });
    } else {                                                          // 예전 형식 → 어르신 것으로
      if (p.levels) loadLevels(p.levels, G.byPlayer.main.levels);
      else if (p.level >= 1 && p.level <= MAX_LEVEL) G.byPlayer.main.levels.towel = p.level;      // 수건돌리기만 있던 때
      if (Array.isArray(p.levelResets)) G.byPlayer.main.levelResets.push(...p.levelResets);
    }
    if (p.names && typeof p.names.main === 'string') G.names.main = p.names.main;
    else if (typeof p.playerLabel === 'string' && p.playerLabel !== '어르신') G.names.main = p.playerLabel;
    usePlayer('main');
    if (typeof p.soundOn === 'boolean') Sound.on = p.soundOn;
  }
  if ($('#s-home').classList.contains('on')) renderHome();
  if ($('#s-cat').classList.contains('on') && G.catId) openCategory(G.catId);
});
