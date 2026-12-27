/* 계산 규칙만 모은 모듈. 화면(DOM)과 저장소에 의존하지 않는다.
   위치 부호: 왼쪽 = 음수, 오른쪽 = 양수, 0 = 중앙 경계선. 단위 = 매트 칸. */
(function (root) {
  'use strict';

  const CUPS_PER_CLUB = 6;
  const TOLERANCE = 0.15;      // 정답 허용 오차(칸)
  const MIN_ANSWER = 0.2;      // 허용 오차보다 커야 중앙·반대 방향이 정답 처리되지 않는다
  const MIN_HALF_CELLS = 3;    // 매트 좌우 최소 표시 칸 수
  const LIMITS = { distance: [1, 60], cups: [0, 36] };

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
    easy:   { name: '쉬움',   min: 3, max: 15, step: 0.5, maxCups: 6,  maxClub: 6,  maxAnswer: 2,    halfCells: 3 },
    normal: { name: '보통',   min: 2, max: 30, step: 0.1, maxCups: 12, maxClub: 12, maxAnswer: 2.85, halfCells: 3 },
    hard:   { name: '어려움', min: 2, max: 30, step: 0.1, maxCups: 20, maxClub: 24, maxAnswer: 5.7,  halfCells: 6 }
  };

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

  const sameQuestion = (a, b) => !!a && !!b && a.distance === b.distance && a.side === b.side && a.cups === b.cups;

  function makeQuestion(levelId, previous, random) {
    const rnd = random || Math.random, L = LEVELS[levelId] || LEVELS.normal;
    const pick = list => list[Math.floor(rnd() * list.length)];
    const steps = Math.round((L.max - L.min) / L.step);
    const cupList = Array.from({ length: L.maxCups }, (_, i) => i + 1);
    const clubList = CLUBS.filter(c => c.cups <= L.maxClub).map(c => c.cups);
    for (let i = 0; i < 500; i++) {
      const distance = +(L.min + Math.floor(rnd() * (steps + 1)) * L.step).toFixed(1);
      const fits = c => c / distance >= MIN_ANSWER && c / distance <= L.maxAnswer;
      const unit = rnd() < 0.5 ? 'cup' : 'club';
      const options = (unit === 'cup' ? cupList : clubList).filter(fits);
      if (!options.length) continue;
      const q = { distance, side: rnd() < 0.5 ? 'left' : 'right', cups: pick(options), unit };
      if (!sameQuestion(q, previous)) return q;
    }
    throw new Error('문제를 만들 수 없습니다');
  }

  const api = { CUPS_PER_CLUB, TOLERANCE, MIN_ANSWER, LIMITS, CLUBS, LEVELS, answer, grade, cupsAt, halfCellsFor,
    clubName, amountText, sideText, positionText, formulaText, describe, sameQuestion, makeQuestion, trim };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PuttCalc = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
