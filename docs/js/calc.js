/* 계산 규칙만 모은 모듈. 화면(DOM)과 저장소에 의존하지 않는다.
   위치 부호: 왼쪽 = 음수, 오른쪽 = 양수, 0 = 중앙 경계선. 단위 = 매트 칸. */
(function (root) {
  'use strict';

  const CUPS_PER_CLUB = 6;
  const TOLERANCE = 0.15;      // 정답 허용 오차(칸)
  const MIN_ANSWER = 0.2;      // 허용 오차보다 커야 중앙·반대 방향이 정답 처리되지 않는다
  const MIN_HALF_CELLS = 3;    // 매트 좌우 최소 표시 칸 수
  const LIMITS = { distance: [1, 60], cups: [0, 36], height: [0, 3], factor: [5, 40], strike: [0.5, 60] };

  const CLUBS = [
    { cups: 3, name: '반 클럽' },
    { cups: 6, name: '한 클럽' },
    { cups: 9, name: '한 클럽 반' },
    { cups: 12, name: '두 클럽' },
    { cups: 18, name: '세 클럽' },
    { cups: 24, name: '네 클럽' }
  ];

  /* halfCells는 난이도별 고정값이다. 문제마다 바꾸면 매트 폭이 정답의 힌트가 된다. */
  const LEVELS = {
    easy:   { name: '쉬움',   min: 3, max: 15, step: 0.5, maxCups: 6,  maxClub: 6,  maxAnswer: 2,    halfCells: 3, heights: [0.1, 0.3, 0.1] },
    normal: { name: '보통',   min: 2, max: 30, step: 0.1, maxCups: 12, maxClub: 12, maxAnswer: 2.85, halfCells: 3, heights: [0.05, 0.35, 0.01] },
    hard:   { name: '어려움', min: 2, max: 30, step: 0.1, maxCups: 20, maxClub: 24, maxAnswer: 5.7,  halfCells: 6, heights: [0.05, 0.6, 0.01] }
  };

  /* 칠 거리 = 남은 거리 ± 높이(m) × 배수. 기계마다 다르며 제조사가 확인한 값이 아니다.
     NX: 골프존 유튜브 개정판을 정리한 글, 투비전: 김캐디 정리 글 기준.
     downFar는 farFrom(m) 이상 내리막에만 쓰는 배수. 프렌즈·SG는 확인된 값이 없어 직접 설정으로 둔다. */
  const MACHINES = {
    nx:     { name: '골프존 NX', up: 15, down: 10, downFar: 15, farFrom: 10 },
    tv26:   { name: '골프존 투비전 · 약간 빠름', up: 20, down: 10, green: 2.6 },
    tv31:   { name: '골프존 투비전 · 매우 빠름', up: 20, down: 15, green: 3.1 },
    custom: { name: '직접 설정 (프렌즈·SG 등)', up: 15, down: 10 }
  };
  /* 투비전은 이름에 그린 빠르기가 정해져 있고, 나머지는 고른 값(m.green)을 쓴다 */
  const machineOf = m => {
    const base = MACHINES[m && m.id] || MACHINES.nx;
    return Object.assign({}, base, base === MACHINES.custom ? { up: m.up, down: m.down } : null,
      { green: base.green || (m && m.green) || 3.1, fixedGreen: !!base.green });
  };

  /* height: 오르막 양수, 내리막 음수(m). 결과가 0 이하면 살짝 대기만 하는 퍼팅이다. */
  function factorFor(distance, height, M) {
    return height >= 0 ? M.up : (M.downFar && distance >= M.farFrom ? M.downFar : M.down);
  }
  const strike = (distance, height, M) => distance + height * factorFor(distance, height, M);
  /* 배수가 바뀌는 거리 ±1m의 내리막은 값이 갑자기 달라져 두 기준 사이로 안내한다 */
  const nearSwitch = (distance, height, M) => height < 0 && !!M.downFar && Math.abs(distance - M.farFrom) <= 1 + 1e-9;
  const strikeTolerance = correct => Math.max(0.5, correct * 0.1);
  function gradeStrike(value, correct) {
    const error = Math.abs(value - correct);
    return { error, ok: error <= strikeTolerance(correct) + 1e-9 };
  }
  /* 볼스피드(m/s) 어림값. 구르는 거리 = SPEED_K × 그린 스피드 × 속도² 이므로 거꾸로 푼다.
     SPEED_K는 공개된 골프존 표 2개(매우 빠름 5점, 약간 빠름 7점)에 맞춘 값이며 표와의 차이는 0.25m/s 이내다.
     distance에는 높낮이를 보정한 칠 거리를 넣는다. */
  const SPEED_K = 0.205;
  const GREENS = [[2.4, '보통'], [2.6, '약간 빠름'], [2.8, '빠름'], [3.1, '매우 빠름']];
  const ballSpeed = (distance, green) => (distance > 0 ? Math.sqrt(distance / (SPEED_K * green)) : 0);
  const speedText = (distance, green) => ballSpeed(distance, green).toFixed(1);

  const round1 = n => Math.round(n * 10 + 1e-7) / 10;
  const strikeText = s => (s <= 0 ? '살짝 대기만' : round1(s).toFixed(1) + 'm');
  const heightText = h => (h > 0 ? '오르막 ' : '내리막 ') + Math.abs(h).toFixed(2) + 'm';
  const strikeFormula = (d, h, M) => trim(d) + (h < 0 ? ' − ' : ' + ') + trim(Math.abs(h)) + '×' + trim(factorFor(d, h, M));

  /* 기본 공식: 이동 칸 수 = 컵 수 ÷ 거리. 우측 라이는 왼쪽, 좌측 라이는 오른쪽. */
  function answer(distance, side, cups) {
    if (!(distance > 0) || !(cups >= 0)) throw new RangeError('거리 또는 컵 수가 올바르지 않습니다');
    if (side !== 'left' && side !== 'right') throw new RangeError('라이 방향이 올바르지 않습니다');
    if (cups === 0) return 0;
    return (side === 'right' ? -1 : 1) * cups / distance;
  }

  function grade(position, correct) {
    const error = Math.abs(position - correct);
    return { error, ok: error <= TOLERANCE + 1e-9 };
  }

  const cupsAt = (distance, cells) => distance * cells;
  const halfCellsFor = pos => Math.max(MIN_HALF_CELLS, Math.ceil(Math.abs(pos) + 0.3));
  const clubName = cups => (CLUBS.find(c => c.cups === cups) || {}).name || '';
  const amountText = q => (q.unit === 'club' && clubName(q.cups)) || trim(q.cups) + '컵';
  const sideText = side => (side === 'left' ? '좌측' : '우측');
  const round2 = n => Math.round(Math.abs(n) * 100 + 1e-7) / 100;
  const trim = n => String(+n.toFixed(2));

  function positionText(pos) {
    const n = round2(pos);
    return n === 0 ? '중앙' : (pos < 0 ? '왼쪽 ' : '오른쪽 ') + n.toFixed(2) + '칸';
  }

  function formulaText(q) {
    const v = q.cups / q.distance, s = v.toFixed(4);
    return trim(q.cups) + '컵 ÷ ' + trim(q.distance) + 'm ' + (Math.abs(+s - v) < 1e-9 ? '= ' + trim4(v) : '≈ ' + s) + '칸';
  }
  const trim4 = n => String(+n.toFixed(4));

  const ORDINALS = ['', '첫', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉', '열'];
  const ordinal = n => (ORDINALS[n] || n) + ' 번째';

  /* 예: 0.4545 → "오른쪽 첫 번째 매트의 가운데보다 조금 안쪽" */
  function describe(pos) {
    const a = Math.abs(pos);
    if (round2(a) === 0) return '중앙 경계선 위';
    const dir = pos < 0 ? '왼쪽 ' : '오른쪽 ';
    const n = Math.floor(a + 1e-9), f = a - n;
    if (f < 0.05) return n === 0 ? '중앙 경계선에서 ' + dir + '바로 옆' : dir + ordinal(n) + ' 매트의 바깥쪽 경계선';
    if (f >= 0.95) return dir + ordinal(n + 1) + ' 매트의 바깥쪽 경계선';
    const where = f < 0.2 ? '안쪽 끝부분' : f < 0.3 ? '안쪽 ¼ 지점' : f < 0.47 ? '가운데보다 조금 안쪽'
      : f <= 0.53 ? '한가운데' : f <= 0.7 ? '가운데보다 조금 바깥쪽' : f <= 0.8 ? '바깥쪽 ¼ 지점' : '바깥쪽 끝부분';
    return dir + ordinal(n + 1) + ' 매트의 ' + where;
  }

  const sameQuestion = (a, b) => !!a && !!b && a.distance === b.distance && a.side === b.side && a.cups === b.cups && (a.h || 0) === (b.h || 0);

  /* 높낮이 문제로 쓸 수 있는가: 남은 거리 그대로 치면 틀려야 하고, 기준이 애매한 구간은 뺀다 */
  function goodHeight(distance, h, M) {
    const s = strike(distance, h, M);
    return s >= 1 && s <= LIMITS.strike[1] && !nearSwitch(distance, h, M) && Math.abs(s - distance) >= strikeTolerance(s) + 0.3;
  }

  /* machine을 넘기면 높낮이가 포함된 문제를 만든다 */
  function makeQuestion(levelId, previous, random, machine) {
    const rnd = random || Math.random, L = LEVELS[levelId] || LEVELS.normal;
    const pick = list => list[Math.floor(rnd() * list.length)];
    const steps = Math.round((L.max - L.min) / L.step);
    const cupList = Array.from({ length: L.maxCups }, (_, i) => i + 1);
    const clubList = CLUBS.filter(c => c.cups <= L.maxClub).map(c => c.cups);
    for (let i = 0; i < 3000; i++) {
      const distance = +(L.min + Math.floor(rnd() * (steps + 1)) * L.step).toFixed(1);
      const fits = c => c / distance >= MIN_ANSWER && c / distance <= L.maxAnswer;
      const unit = rnd() < 0.5 ? 'cup' : 'club';
      const options = (unit === 'cup' ? cupList : clubList).filter(fits);
      if (!options.length) continue;
      const q = { distance, side: rnd() < 0.5 ? 'left' : 'right', cups: pick(options), unit };
      if (machine) {
        const [lo, hi, step] = L.heights, n = Math.round((hi - lo) / step);
        q.h = +((rnd() < 0.5 ? -1 : 1) * (lo + Math.floor(rnd() * (n + 1)) * step)).toFixed(2);
        if (!goodHeight(distance, q.h, machine)) continue;
      }
      if (!sameQuestion(q, previous)) return q;
    }
    throw new Error('문제를 만들 수 없습니다');
  }

  const api = { GREENS, ballSpeed, speedText, MACHINES, machineOf, strike, nearSwitch, strikeTolerance, gradeStrike, strikeText, heightText, strikeFormula, round1,
    CUPS_PER_CLUB, TOLERANCE, MIN_ANSWER, LIMITS, CLUBS, LEVELS, answer, grade, cupsAt, halfCellsFor,
    clubName, amountText, sideText, positionText, formulaText, describe, sameQuestion, makeQuestion, trim };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PuttCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
