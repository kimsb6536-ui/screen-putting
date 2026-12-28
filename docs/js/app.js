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
  const machine = () => C.machineOf(D.machine);
  const blank = more => Object.assign({ pos: 0, moved: false, graded: null, step: 1 }, more);
  const half = () => (P().mode === 'retry' ? C.halfCellsFor(5.7) : C.LEVELS[D.level].halfCells);
  const P = () => D.practice;
  if (!C.LEVELS[D.level]) D.level = 'normal';

  function newQuestion() {
    const prev = P() && P().q;
    D.practice = blank({ mode: 'random', q: C.makeQuestion(D.level, prev, null, D.slope ? machine() : null) });
    store.save(); drawPractice();
  }
  function startRetry() {
    if (!D.wrongs.length) return;
    const queue = D.wrongs.slice();
    D.practice = blank({ mode: 'retry', q: queue.shift(), queue });
    store.save(); show('practice');
  }
  function next() {
    const p = P();
    if (p.mode === 'retry' && p.queue.length) {
      const queue = p.queue.slice();
      D.practice = blank({ mode: 'retry', q: queue.shift(), queue });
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
  function strikeTo(value) {
    const p = P(), [lo, hi] = C.LIMITS.strike;
    if (p.graded || p.step !== 2) return;
    p.strike = Math.round(Math.max(lo, Math.min(hi, value)) * 10) / 10;
    p.struck = true;
    drawPractice();
  }
  const ready = p => (p.step === 2 ? p.struck : p.moved);
  function check() {
    const p = P();
    if (p.graded || !ready(p)) return;                 // 중복 채점 방지
    if (p.q.h && p.step !== 2) {                       // 높낮이 문제는 공 위치 다음에 칠 거리를 묻는다
      p.step = 2;
      if (p.strike == null) p.strike = p.q.distance;
      store.save(); return drawPractice();
    }
    const correct = C.answer(p.q.distance, p.q.side, p.q.cups);
    p.graded = Object.assign({ correct }, C.grade(p.pos, correct));
    if (p.q.h) {
      const M = machine(), want = C.strike(p.q.distance, p.q.h, M);
      p.graded.strike = Object.assign({ correct: want, formula: C.strikeFormula(p.q.distance, p.q.h, M) }, C.gradeStrike(p.strike, want));
      p.graded.posOk = p.graded.ok;
      p.graded.ok = p.graded.ok && p.graded.strike.ok;
    }
    gradedAt = Date.now();
    store.record(p.q, p.graded, p.mode === 'retry');   // 채점 상태와 기록을 한 번에 저장
    drawPractice();
  }
  function drawPractice() {
    const p = P(), g = p.graded, s = D.stats, retry = p.mode === 'retry', two = p.step === 2 && !g;
    $('levels').hidden = $('slope').hidden = retry; $('slope').setAttribute('aria-pressed', !!D.slope); $('exit-retry').hidden = !retry;
    $('levels').innerHTML = Object.entries(C.LEVELS).map(([id, l]) =>
      `<button type="button" data-level="${id}" aria-pressed="${id === D.level}">${l.name}</button>`).join('');
    $('mini').textContent = retry ? `남은 오답 ${p.queue.length + (g ? 0 : 1)}개`
      : s.total ? `${s.total}문제\n${Math.round(s.correct / s.total * 100)}% · 연속 ${s.streak}` : '첫 문제';
    $('question').innerHTML = `<span>${p.q.distance.toFixed(1)}m</span><span>${C.sideText(p.q.side)} ${C.amountText(p.q)}</span>${p.q.h ? `<span class="slope">${C.heightText(p.q.h)}</span>` : ''}`;
    $('readout').textContent = two ? (p.struck ? `칠 거리 ${p.strike.toFixed(1)}m · 볼스피드 약 ${C.speedText(p.strike, machine().green)}` : `칠 거리를 정하세요 (지금 ${p.strike.toFixed(1)}m)`) : p.moved ? C.positionText(p.pos) : '공을 옮겨 보세요';
    if (g) $('readout').textContent = `볼스피드 약 ${C.speedText(g.strike ? g.strike.correct : p.q.distance, machine().green)}m/s`;
    $('pad').hidden = !!g || two; $('strike-pad').hidden = !two; $('result').hidden = !g;
    if (g) {
      $('result').className = 'result' + (g.ok ? '' : ' bad');
      const k = g.strike;
      $('result').innerHTML = k ? `<h2>${g.ok ? '정답' : g.posOk ? '거리 오답' : k.ok ? '위치 오답' : '오답'}<span>오차 ${g.error.toFixed(2)}칸 · ${k.error.toFixed(1)}m</span></h2>
        <p><span><i class="dot"></i>${C.positionText(p.pos)}</span><span><i class="dot y"></i>${C.positionText(g.correct)}</span><span>${C.trim(p.q.cups)}컵 ÷ ${C.trim(p.q.distance)}m</span></p>
        <p><span><i class="dot"></i>${p.strike.toFixed(1)}m</span><span><i class="dot y"></i>${C.strikeText(k.correct)}</span><span>${k.formula}</span></p>` : `<h2>${g.ok ? '정답' : '오답'}<span>오차 ${g.error.toFixed(2)}칸</span></h2>
        <p><span><i class="dot"></i>선택 ${C.positionText(p.pos)}</span><span><i class="dot y"></i>정답 ${C.positionText(g.correct)}</span></p>
        <p>${C.formulaText(p.q)}</p>`;
    }
    $('action').textContent = !g ? (p.q.h && !two ? '다음: 칠 거리' : '정답 확인') : retry && !p.queue.length ? '오답 풀이 마치기' : '다음 문제';
    $('action').disabled = !g && !ready(p);
    pMat.set({ half: half(), ball: p.pos, answer: g ? g.correct : null });
  }

  onTap($('action'), () => {
    if (!P().graded) check();
    else if (Date.now() - gradedAt > 400) next();      // 두 번 눌려 결과를 건너뛰는 것 방지
  });
  onTap($('center'), () => moveTo(0));
  $('exit-retry').onclick = newQuestion;
  $('back').onclick = () => { P().step = 1; drawPractice(); };
  $('slope').onclick = () => { D.slope = !D.slope; newQuestion(); };
  $('levels').onclick = e => {
    const id = e.target.dataset.level;
    if (id && id !== D.level) { D.level = id; newQuestion(); }
  };

  /* 방향 버튼: 한 번 누르면 한 칸씩, 길게 누르면 연속 이동 */
  let hold = 0;
  const stopHold = () => { clearTimeout(hold); hold = 0; };
  document.querySelectorAll('[data-move],[data-strike]').forEach(b => {
    const step = +(b.dataset.move || b.dataset.strike), fast = Math.abs(step) !== 0.05;
    const go = () => (b.dataset.move ? moveTo(P().pos + step) : strikeTo(P().strike + step));
    b.addEventListener('pointerdown', e => {
      if (e.button) return;
      stopHold(); go();
      const repeat = () => { go(); hold = setTimeout(repeat, fast ? 160 : 70); };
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
    const dir = e.key === 'ArrowLeft' ? -1 : 1;
    if (P().step === 2) strikeTo(P().strike + dir * (e.shiftKey ? 2 : 0.5));
    else moveTo(P().pos + dir * (e.shiftKey ? 0.25 : 0.05));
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
  /* 입력 중인 글자를 그대로 들고 있는다("6." 같은 중간 상태 포함). 휴대폰 키보드는 띄우지 않는다. */
  const T = { distance: { value: String(D.calc.distance) }, height: { value: String(D.calc.height) }, cups: { value: String(D.calc.cups) } };
  let field = 'distance', fresh = true;      // fresh: 다음에 누르는 숫자가 기존 값을 새로 쓴다

  function drawInputs(h, c) {
    const flat = h === 0, up = D.calc.up, isCups = field === 'cups', isMachine = field === 'machine', M = machine();
    const press = (sel, test) => document.querySelectorAll(sel).forEach(b => b.setAttribute('aria-pressed', test(b.dataset)));
    $('distance').textContent = (T.distance.value || '–') + 'm';
    $('height-label').textContent = flat ? '높이' : up ? '오르막' : '내리막';
    $('height').textContent = flat && !(field === 'height' && !fresh) ? '평지' : (up ? '▲ ' : '▼ ') + (T.height.value || '–') + 'm';
    $('side-label').textContent = C.sideText(D.calc.side) + ' 라이';
    $('cups').textContent = T.cups.value + '컵';
    press('.tabs [data-field]', x => x.field === field);
    press('[data-up]', x => !flat && !!+x.up === up);
    press('[data-flat]', () => flat);
    press('[data-side]', x => x.side === D.calc.side);
    press('[data-club]', x => +x.club === c);
    press('[data-cup]', x => +x.cup === c);
    $('panel-number').hidden = isCups || isMachine; $('panel-cups').hidden = !isCups; $('panel-machine').hidden = !isMachine;
    document.querySelectorAll('.dist').forEach(b => { b.hidden = field !== 'distance'; });
    document.querySelectorAll('.hgt').forEach(b => { b.hidden = field !== 'height'; });
    $('machine-open').textContent = M.name + (M.fixedGreen ? '' : ' · ' + C.GREENS.find(g => g[0] === M.green)[1]) + ' ▾';
    $('machine-open').setAttribute('aria-expanded', isMachine);
  }
  function drawCalc() {
    const d = parse(T.distance, C.LIMITS.distance), c = parse(T.cups, C.LIMITS.cups), side = D.calc.side;
    const h = parse(T.height, C.LIMITS.height), M = machine();
    drawInputs(h, c);
    $('strike-box').hidden = $('speed-box').hidden = true; $('calc-slope').textContent = '\u00a0';
    if (d === null || c === null || h === null) {
      const [name, [lo, hi], unit] = d === null ? ['거리', C.LIMITS.distance, 'm'] : c === null ? ['컵 수', C.LIMITS.cups, '컵'] : ['높이', C.LIMITS.height, 'm'];
      $('calc-main').textContent = name + ' 입력';
      $('calc-where').textContent = `${lo}~${hi}${unit} 사이로 입력하세요`;
      $('calc-formula').textContent = '\u00a0';
      cMat.set({ half: 3, ball: null });
      return;
    }
    Object.assign(D.calc, { distance: d, cups: c, height: h }); store.save();
    const pos = C.answer(d, side, c), n = C.halfCellsFor(pos);
    $('calc-main').textContent = C.positionText(pos);
    $('calc-where').textContent = C.describe(pos);
    $('calc-formula').textContent = C.formulaText({ distance: d, cups: c }) + (n > 3 ? ` · 좌우 ${n}칸 표시` : '');
    cMat.set({ half: n, ball: pos });
    $('speed-box').hidden = false; $('calc-speed').textContent = '약 ' + C.speedText(d, M.green);
    if (h) {
      const signed = D.calc.up ? h : -h, s = C.strike(d, signed, M);
      $('strike-box').hidden = false;
      $('calc-strike').textContent = C.strikeText(s);
      $('calc-strike').className = s <= 0 ? 'word' : '';
      if (s <= 0) $('speed-box').hidden = true; else $('calc-speed').textContent = '약 ' + C.speedText(s, M.green);
      const span = [d - h * M.downFar, d - h * M.down].map(C.strikeText);
      $('calc-slope').textContent = C.nearSwitch(d, signed, M)
        ? (d - h * M.downFar > 0 ? `10m 부근은 ${span[0]}~${span[1]} 사이로 치세요` : '10m 부근은 기준이 바뀝니다. 약하게 치세요')
        : C.strikeFormula(d, signed, M) + (signed < 0 ? ' · 내리막은 라이를 더 보세요' : ' · ' + (M.downFar && M.green !== 3.1 ? '배수는 매우 빠름 기준' : M.name));
    }
  }
  const bump = (el, by, limits, fallback) => {
    const now = parse(el, limits), v = (now === null ? fallback : now) + by;
    el.value = String(+Math.max(limits[0], Math.min(limits[1], v)).toFixed(2));
    drawCalc();
  };
  $('clubs').innerHTML = C.CLUBS.map(c => `<button type="button" data-club="${c.cups}">${c.name}</button>`).join('');

  /* 비우고 넘어가면: 거리는 마지막 값으로, 높이는 평지로 둔다 */
  function goTo(name) {
    if (parse(T.distance, C.LIMITS.distance) === null && field === 'distance') T.distance.value = String(D.calc.distance);
    if (parse(T.height, C.LIMITS.height) === null && field === 'height') T.height.value = '0';
    field = name; fresh = true; drawCalc();
  }
  function typeKey(k) {
    if (field !== 'distance' && field !== 'height') return;
    const t = T[field], isHeight = field === 'height';
    let v = t.value;
    if (k === '⌫') v = v === '0.' ? '' : v.slice(0, -1);
    else {
      if (fresh) v = '';
      if (k === '.') {
        if (isHeight && /^0\.[1-9]$/.test(v)) v = v[2] + '.';     // 1.2m처럼 1m가 넘는 높이
        else if (!v.includes('.')) v = (v || '0') + '.';
      } else if (isHeight && (v === '' || v === '0') && k !== '0') v = '0.' + k;   // 높이는 1m 미만이 대부분이라 1, 3만 눌러도 0.13
      else if (/\.\d\d$/.test(v) || (!v.includes('.') && v.length >= 2)) return;
      else v = (v === '0' ? '' : v) + k;
    }
    t.value = v; fresh = false; drawCalc();
  }
  $('view-calc').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return;
    const x = b.dataset;
    if (x.key) typeKey(x.key);
    else if (x.field) goTo(x.field === 'machine' && field === 'machine' ? 'distance' : x.field);
    else if (x.next) goTo(field === 'distance' ? 'height' : 'cups');
    else if (x.dist) { fresh = true; bump(T.distance, +x.dist, C.LIMITS.distance, D.calc.distance); }
    else if (x.clear) { T.distance.value = ''; fresh = false; drawCalc(); }
    else if (x.up) {
      D.calc.up = !!+x.up;
      if (!parse(T.height, C.LIMITS.height)) { T.height.value = ''; fresh = false; }   // 방향을 고르면 숫자를 기다린다
      drawCalc();
    } else if (x.flat) { T.height.value = '0'; goTo('cups'); }
    else if (x.cups) bump(T.cups, +x.cups, C.LIMITS.cups, D.calc.cups);
    else if (x.cup || x.club) { T.cups.value = x.cup || x.club; drawCalc(); }
    else if (x.side) { D.calc.side = x.side; drawCalc(); }
    else if (x.new) { T.height.value = '0'; T.cups.value = '0'; goTo('distance'); }
  });
  addEventListener('keydown', e => {          // 컴퓨터 키보드
    if (D.tab !== 'calc' || e.ctrlKey || e.metaKey || e.altKey || /INPUT|SELECT/.test(e.target.tagName)) return;
    if (/^[0-9.]$/.test(e.key)) typeKey(e.key); else if (e.key === 'Backspace') typeKey('⌫');
  });

  /* 기계 선택: 실전 계산과 암기표의 선택칸이 같은 값을 쓴다 */
  const selects = document.querySelectorAll('.machine');
  function drawMachine() {
    selects.forEach(s => { s.value = C.MACHINES[D.machine.id] ? D.machine.id : 'nx'; });
    document.querySelector('.factor').hidden = D.machine.id !== 'custom';
    greens.forEach(s => { s.hidden = machine().fixedGreen; s.value = D.machine.green; });
  }
  const greens = document.querySelectorAll('.green');
  greens.forEach(s => {
    s.innerHTML = C.GREENS.map(([v, name]) => `<option value="${v}">그린 ${name}</option>`).join('');
    s.onchange = () => { D.machine.green = +s.value; store.save(); drawMachine(); VIEWS[D.tab](); };
  });
  selects.forEach(s => {
    s.innerHTML = Object.entries(C.MACHINES).map(([id, m]) => `<option value="${id}">${m.name}</option>`).join('');
    s.onchange = () => { D.machine.id = s.value; machineChanged(); };
  });
  function machineChanged() {
    const p = P();
    if (p.q.h && !p.graded && p.mode === 'random') newQuestion();   // 이전 기계 기준으로 고른 문제는 버린다
    store.save(); drawMachine(); VIEWS[D.tab]();
  }
  for (const [id, key] of [['f-up', 'up'], ['f-down', 'down']]) {
    const el = $(id);
    el.value = D.machine[key];
    el.addEventListener('focus', () => el.select());
    el.addEventListener('input', () => {
      const v = parse(el, C.LIMITS.factor);
      el.setAttribute('aria-invalid', v === null);
      if (v !== null) { D.machine[key] = v; machineChanged(); }
    });
    el.addEventListener('blur', () => { el.value = D.machine[key]; el.removeAttribute('aria-invalid'); });
  }

  /* ---------- 암기표 ---------- */
  const tMat = PuttMat.create($('chart-mat'), '선택한 거리에서 위치별 컵 수를 표시한 매트');
  const DISTANCES = [4, 5, 6, 7, 8, 10, 12, 14, 16, 18, 20, 25, 30];
  const PARTS = [0.25, 0.5, 0.75, 1, 2];
  const HEIGHTS = [-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3];
  function drawChart() {
    const byStrike = D.chartKind === 'strike', M = machine();
    document.querySelectorAll('[data-kind]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.kind === 'strike') === byStrike));
    $('chart-cups').hidden = byStrike; $('chart-strike').hidden = !byStrike;
    if (byStrike) {
      $('strikes').innerHTML = DISTANCES.map(d => `<tr><td>${d}m</td>${HEIGHTS.map(h => {
        const s = C.strike(d, h, M); return s <= 0 ? '<td class="soft">살짝</td>' : `<td>${C.trim(C.round1(s))}<small>${C.speedText(s, M.green)}</small></td>`; }).join('')}</tr>`).join('');
      $('strike-note').textContent = `큰 숫자는 칠 거리(m), 작은 숫자는 대략의 볼스피드(m/s)입니다. 오르막 ${M.up}배, 내리막 ${M.down}배` + (M.downFar ? `(${M.farFrom}m 이상 ${M.downFar}배)` : '') + ' 기준입니다.';
      return;
    }
    if (!DISTANCES.includes(D.chart)) D.chart = 4;
    $('chart').innerHTML = DISTANCES.map(d => `<tr class="${d === D.chart ? 'on' : ''}"><td><button type="button" data-row="${d}" aria-pressed="${d === D.chart}">${d}m</button></td>${
      PARTS.map(p => { const c = C.cupsAt(d, p); return `<td>${C.trim(c)}<small>${C.clubName(c)}</small></td>`; }).join('')}</tr>`).join('');
    $('chart-title').textContent = `${D.chart}m 위치별 컵 수`;
    tMat.set({ half: 3, marks: PARTS.map(p => ({ pos: p, text: C.trim(C.cupsAt(D.chart, p)) })) });
  }
  $('chart-kind').onclick = e => { const k = e.target.dataset.kind; if (k) { D.chartKind = k; store.save(); drawChart(); } };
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
    $('wrongs').innerHTML = D.wrongs.map(w => `<li><span>${w.distance.toFixed(1)}m</span><span>${w.h ? C.heightText(w.h) + ' · ' : ''}${C.sideText(w.side)} ${C.amountText(w)}</span></li>`).join('');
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
  drawMachine();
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
