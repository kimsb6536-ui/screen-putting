/* 화면 연결. 계산은 PuttCalc, 저장은 PuttStore, 그림은 PuttMat이 맡는다. */
{
  const C = PuttCalc, $ = id => document.getElementById(id);
  let storage;
  try { storage = localStorage; } catch (e) { storage = { getItem: () => null, setItem() { throw e; } }; }
  const store = PuttStore.create(storage, C), D = store.data;

  /* 드래그 직후 0.3초 안의 탭은 브라우저가 click을 생략할 수 있다. 터치는 손을 떼는 순간 처리하고
     뒤따라오는 click은 무시한다. 마우스와 키보드는 click으로 처리한다. */
  function onTap(el, fn) {
    let handled = 0, id = null;
    el.addEventListener('pointerdown', e => { id = e.pointerType === 'mouse' ? null : e.pointerId; });
    el.addEventListener('pointercancel', () => { id = null; });
    el.addEventListener('pointerup', e => {
      if (e.pointerId !== id) return;
      id = null;
      const r = el.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) return;
      handled = Date.now(); fn(e);
    });
    el.addEventListener('click', e => { if (e.detail === 0 || Date.now() - handled > 700) fn(e); });
  }

  /* ---------- 연습 ---------- */
  const pMat = PuttMat.create($('practice-mat'), '퍼팅 매트. 터치하거나 끌어서 공을 좌우로 옮깁니다.');
  let gradedAt = 0;
  const half = () => (P().mode === 'retry' ? C.halfCellsFor(5.7) : C.LEVELS[D.level].halfCells);
  const P = () => D.practice;
  if (!C.LEVELS[D.level]) D.level = 'normal';

  function newQuestion() {
    const prev = P() && P().q;
    D.practice = { mode: 'random', q: C.makeQuestion(D.level, prev), pos: 0, moved: false, graded: null };
    store.save(); drawPractice();
  }
  function startRetry() {
    if (!D.wrongs.length) return;
    const queue = D.wrongs.slice();
    D.practice = { mode: 'retry', q: queue.shift(), queue, pos: 0, moved: false, graded: null };
    store.save(); show('practice');
  }
  function next() {
    const p = P();
    if (p.mode === 'retry' && p.queue.length) {
      const queue = p.queue.slice();
      D.practice = { mode: 'retry', q: queue.shift(), queue, pos: 0, moved: false, graded: null };
      store.save(); drawPractice();
    } else if (p.mode === 'retry') { newQuestion(); show('stats'); }
    else newQuestion();
  }
  function moveTo(pos) {
    const p = P();
    if (p.graded) return;
    const n = half();
    p.pos = Math.round(Math.max(-n, Math.min(n, pos)) * 100) / 100 || 0;
    p.moved = true;
    drawPractice();
  }
  function check() {
    const p = P();
    if (p.graded || !p.moved) return;                 // 중복 채점 방지
    const correct = C.answer(p.q.distance, p.q.side, p.q.cups);
    p.graded = Object.assign({ correct }, C.grade(p.pos, correct));
    gradedAt = Date.now();
    store.record(p.q, p.graded, p.mode === 'retry');   // 채점 상태와 기록을 한 번에 저장
    drawPractice();
  }
  function drawPractice() {
    const p = P(), g = p.graded, s = D.stats, retry = p.mode === 'retry';
    $('levels').hidden = retry; $('exit-retry').hidden = !retry;
    $('levels').innerHTML = Object.entries(C.LEVELS).map(([id, l]) =>
      `<button type="button" data-level="${id}" aria-pressed="${id === D.level}">${l.name}</button>`).join('');
    $('mini').textContent = retry ? `남은 오답 ${p.queue.length + (g ? 0 : 1)}개`
      : s.total ? `${s.total}문제 · ${Math.round(s.correct / s.total * 100)}%\n연속 ${s.streak}` : '첫 문제';
    $('question').innerHTML = `<span>${p.q.distance.toFixed(1)}m</span><span>${C.sideText(p.q.side)} ${C.amountText(p.q)}</span>`;
    $('readout').textContent = p.moved ? C.positionText(p.pos) : '공을 옮겨 보세요';
    $('pad').hidden = !!g; $('result').hidden = !g;
    if (g) {
      $('result').className = 'result' + (g.ok ? '' : ' bad');
      $('result').innerHTML = `<h2>${g.ok ? '정답' : '오답'}<span>오차 ${g.error.toFixed(2)}칸</span></h2>
        <p><span><i class="dot"></i>선택 ${C.positionText(p.pos)}</span><span><i class="dot y"></i>정답 ${C.positionText(g.correct)}</span></p>
        <p>${C.formulaText(p.q)}</p>`;
    }
    $('action').textContent = !g ? '정답 확인' : retry && !p.queue.length ? '오답 풀이 마치기' : '다음 문제';
    $('action').disabled = !g && !p.moved;
    pMat.set({ half: half(), ball: p.pos, answer: g ? g.correct : null });
  }

  onTap($('action'), () => {
    if (!P().graded) check();
    else if (Date.now() - gradedAt > 400) next();      // 두 번 눌려 결과를 건너뛰는 것 방지
  });
  onTap($('center'), () => moveTo(0));
  $('exit-retry').onclick = newQuestion;
  $('levels').onclick = e => {
    const id = e.target.dataset.level;
    if (id && id !== D.level) { D.level = id; newQuestion(); }
  };

  /* 방향 버튼: 한 번 누르면 한 칸씩, 길게 누르면 연속 이동 */
  let hold = 0;
  const stopHold = () => { clearTimeout(hold); hold = 0; };
  document.querySelectorAll('[data-move]').forEach(b => {
    const step = +b.dataset.move, go = () => moveTo(P().pos + step);
    b.addEventListener('pointerdown', e => {
      if (e.button) return;
      stopHold(); go();
      const repeat = () => { go(); hold = setTimeout(repeat, Math.abs(step) > 0.1 ? 160 : 70); };
      hold = setTimeout(repeat, 380);
    });
    b.addEventListener('click', e => { if (e.detail === 0) go(); });   // 키보드·화면낭독기
    b.addEventListener('contextmenu', e => e.preventDefault());
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(t, stopHold);
  });
  addEventListener('blur', stopHold);
  addEventListener('keydown', e => {
    if (D.tab !== 'practice' || $('confirm').open || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
    e.preventDefault();
    moveTo(P().pos + (e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.25 : 0.05));
  });

  /* 매트: 빈 곳을 누르면 공이 그 위치로, 공을 잡으면 잡은 지점 그대로 끌린다 */
  let grab = null;
  pMat.svg.addEventListener('pointerdown', e => {
    if (P().graded || e.button || grab) return;
    const at = pMat.posAt(e.clientX), onBall = pMat.nearBall(e.clientX, e.clientY);
    grab = { id: e.pointerId, offset: onBall ? P().pos - at : 0 };
    pMat.svg.setPointerCapture(e.pointerId);
    if (!onBall) moveTo(at);
  });
  pMat.svg.addEventListener('pointermove', e => { if (grab && grab.id === e.pointerId) moveTo(pMat.posAt(e.clientX) + grab.offset); });
  for (const t of ['pointerup', 'pointercancel', 'lostpointercapture']) pMat.svg.addEventListener(t, e => {
    if (grab && grab.id === e.pointerId) { grab = null; store.save(); }
  });

  /* ---------- 실전 계산 ---------- */
  const cMat = PuttMat.create($('calc-mat'), '계산된 공 위치를 표시한 매트');
  const parse = (el, [lo, hi]) => {
    const t = el.value.trim().replace(',', '.');
    const n = /^(\d+\.?\d*|\.\d+)$/.test(t) ? +t : NaN;
    return n >= lo && n <= hi ? n : null;
  };
  function drawCalc() {
    const d = parse($('distance'), C.LIMITS.distance), c = parse($('cups'), C.LIMITS.cups), side = D.calc.side;
    document.querySelectorAll('[data-side]').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === side));
    document.querySelectorAll('[data-club]').forEach(b => b.setAttribute('aria-pressed', +b.dataset.club === c));
    if (d === null || c === null) {
      const [lo, hi] = d === null ? C.LIMITS.distance : C.LIMITS.cups;
      $('calc-main').textContent = d === null ? '거리 입력' : '컵 수 입력';
      $('calc-where').textContent = `${lo}~${hi}${d === null ? 'm' : '컵'} 사이로 입력하세요`;
      $('calc-formula').textContent = '\u00a0';
      cMat.set({ half: 3, ball: null });
      return;
    }
    Object.assign(D.calc, { distance: d, cups: c }); store.save();
    const pos = C.answer(d, side, c), n = C.halfCellsFor(pos);
    $('calc-main').textContent = C.positionText(pos);
    $('calc-where').textContent = C.describe(pos);
    $('calc-formula').textContent = C.formulaText({ distance: d, cups: c }) + (n > 3 ? ` · 좌우 ${n}칸 표시` : '');
    cMat.set({ half: n, ball: pos });
  }
  const bump = (el, by, limits, fallback) => {
    const now = parse(el, limits), v = (now === null ? fallback : now) + by;
    el.value = String(+Math.max(limits[0], Math.min(limits[1], v)).toFixed(2));
    drawCalc();
  };
  $('clubs').innerHTML = C.CLUBS.map(c => `<button type="button" data-club="${c.cups}">${c.name}</button>`).join('');
  $('distance').value = D.calc.distance; $('cups').value = D.calc.cups;
  $('view-calc').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const { dist, cups, side, club } = b.dataset;
    if (dist) bump($('distance'), +dist, C.LIMITS.distance, D.calc.distance);
    else if (cups) bump($('cups'), +cups, C.LIMITS.cups, D.calc.cups);
    else if (club) { $('cups').value = club; drawCalc(); }
    else if (side) { D.calc.side = side; drawCalc(); }
  });
  for (const id of ['distance', 'cups']) {
    $(id).addEventListener('input', drawCalc);
    $(id).addEventListener('focus', e => e.target.select());
    $(id).addEventListener('keydown', e => { if (e.key === 'Enter') e.target.blur(); });
  }

  /* ---------- 암기표 ---------- */
  const tMat = PuttMat.create($('chart-mat'), '선택한 거리에서 위치별 컵 수를 표시한 매트');
  const DISTANCES = [4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 25, 30];
  const PARTS = [0.25, 0.5, 0.75, 1, 2];
  function drawChart() {
    if (!DISTANCES.includes(D.chart)) D.chart = 4;
    $('chart').innerHTML = DISTANCES.map(d => `<tr class="${d === D.chart ? 'on' : ''}"><td><button type="button" data-row="${d}" aria-pressed="${d === D.chart}">${d}m</button></td>${
      PARTS.map(p => { const c = C.cupsAt(d, p); return `<td>${C.trim(c)}<small>${C.clubName(c)}</small></td>`; }).join('')}</tr>`).join('');
    $('chart-title').textContent = `${D.chart}m 위치별 컵 수`;
    tMat.set({ half: 3, marks: PARTS.map(p => ({ pos: p, text: C.trim(C.cupsAt(D.chart, p)) })) });
  }
  $('chart').onclick = e => {
    const tr = e.target.closest('tr'); if (!tr) return;
    D.chart = +tr.querySelector('button').dataset.row; store.save(); drawChart();
  };

  /* ---------- 학습 기록 ---------- */
  function drawStats() {
    const s = D.stats, any = s.total > 0;
    $('stats').innerHTML = [['전체 문제', s.total], ['정답', s.correct], ['오답', s.wrong],
      ['정답률', any ? Math.round(s.correct / s.total * 100) + '%' : '–'],
      ['평균 오차', any ? (s.errorSum / s.total).toFixed(2) + '칸' : '–'],
      ['연속 정답', s.streak], ['최고 연속', s.best]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
    $('retry').disabled = !D.wrongs.length;
    $('retry').textContent = D.wrongs.length ? `오답 ${D.wrongs.length}개 다시 풀기` : '다시 풀 오답이 없습니다';
    // 정답은 보여 주지 않는다. 다시 풀기 전에 답이 노출되기 때문이다.
    $('wrongs').innerHTML = D.wrongs.map(w => `<li><span>${w.distance.toFixed(1)}m</span><span>${C.sideText(w.side)} ${C.amountText(w)}</span></li>`).join('');
    $('storage-warn').hidden = store.save();
  }
  $('retry').onclick = startRetry;
  $('reset').onclick = () => $('confirm').showModal();
  $('cancel-reset').onclick = () => $('confirm').close();
  $('do-reset').onclick = () => {
    store.reset(); $('confirm').close();
    if (P().mode === 'retry') newQuestion();
    drawStats();
  };

  /* ---------- 메뉴 ---------- */
  const VIEWS = { practice: drawPractice, calc: drawCalc, chart: drawChart, stats: drawStats };
  function show(tab) {
    stopHold();
    D.tab = VIEWS[tab] ? tab : 'practice';
    for (const id in VIEWS) $('view-' + id).hidden = id !== D.tab;
    document.querySelectorAll('nav button').forEach(b => {
      if (b.dataset.tab === D.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    VIEWS[D.tab](); store.save();
  }
  document.querySelectorAll('nav button').forEach(b => onTap(b, () => show(b.dataset.tab)));
  addEventListener('pagehide', () => store.save());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { stopHold(); store.save(); } });

  if (!P() || !P().q) newQuestion();
  show(D.tab);

  /* ---------- 설치와 오프라인 (독립 주소로 열었을 때만) ---------- */
  if (self === top && 'serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(() => {});
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if (!matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      $('install').hidden = false;
      $('install-text').textContent = ios ? 'Safari에서 공유 버튼을 누르고 ‘홈 화면에 추가’를 선택하세요.'
        : '브라우저 메뉴에서 ‘홈 화면에 추가’ 또는 ‘앱 설치’를 선택하세요.';
      let prompt = null;
      addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; $('install-btn').hidden = false; });
      $('install-btn').onclick = () => { if (prompt) { prompt.prompt(); prompt = null; $('install-btn').hidden = true; } };
      addEventListener('appinstalled', () => { $('install').hidden = true; });
    }
  }
}
