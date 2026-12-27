const test = require('node:test'), assert = require('node:assert/strict');
const C = require('../docs/js/calc.js'), S = require('../docs/js/store.js');
const near = (a, b) => assert.ok(Math.abs(a - b) < 5e-5, `${a} != ${b}`);

test('지침서 필수 계산값', () => {
  near(C.answer(4.4, 'left', 2), 0.4545);
  near(C.answer(7.3, 'right', 6), -0.8219);
  near(C.answer(12, 'left', 6), 0.5);
});
test('지침서 3.3 예시 표시값', () => {
  const t = (d, s, c) => C.positionText(C.answer(d, s, c));
  assert.equal(t(4.4, 'left', 2), '오른쪽 0.45칸'); assert.equal(t(7.3, 'right', 6), '왼쪽 0.82칸');
  assert.equal(t(12, 'left', 6), '오른쪽 0.50칸'); assert.equal(t(18, 'left', 4), '오른쪽 0.22칸');
  assert.equal(t(25, 'right', 6), '왼쪽 0.24칸');
});
test('클럽 환산', () => assert.deepEqual(C.CLUBS.map(c => [c.name, c.cups]),
  [['반 클럽', 3], ['한 클럽', 6], ['한 클럽 반', 9], ['두 클럽', 12], ['세 클럽', 18], ['네 클럽', 24]]));
test('위치 설명', () => {
  assert.equal(C.describe(2 / 4.4), '오른쪽 첫 번째 매트의 가운데보다 조금 안쪽');
  assert.equal(C.describe(0), '중앙 경계선 위'); assert.equal(C.describe(-0.5), '왼쪽 첫 번째 매트의 한가운데');
  assert.equal(C.describe(1), '오른쪽 첫 번째 매트의 바깥쪽 경계선'); assert.equal(C.describe(-2.5), '왼쪽 세 번째 매트의 한가운데');
});
test('허용 오차 경계 ±0.15', () => {
  assert.ok(C.grade(0.65, 0.5).ok); assert.ok(C.grade(0.35, 0.5).ok);
  assert.ok(!C.grade(0.66, 0.5).ok); assert.ok(!C.grade(-0.5, 0.5).ok);
});
test('암기표 6개 거리', () => {
  for (const [d, ...v] of [[4, 1, 2, 3, 4], [6, 1.5, 3, 4.5, 6], [8, 2, 4, 6, 8], [12, 3, 6, 9, 12], [16, 4, 8, 12, 16], [20, 5, 10, 15, 20]])
    assert.deepEqual([0.25, 0.5, 0.75, 1].map(p => C.cupsAt(d, p)), v);
});
test('잘못된 입력 거부', () => {
  assert.throws(() => C.answer(0, 'left', 2)); assert.throws(() => C.answer(NaN, 'left', 2)); assert.throws(() => C.answer(5, 'up', 2));
});
test('랜덤 문제 난이도별 2만 개', () => {
  for (const id of Object.keys(C.LEVELS)) {
    const L = C.LEVELS[id], seen = { left: 0, right: 0, cup: 0, club: 0 }; let prev = null, lo = 99, hi = 0;
    for (let i = 0; i < 20000; i++) {
      const q = C.makeQuestion(id, prev), a = C.answer(q.distance, q.side, q.cups);
      assert.ok(q.distance >= L.min && q.distance <= L.max && Number(q.distance.toFixed(1)) === q.distance);
      assert.ok(Math.abs(a) <= L.halfCells - 0.15 && Math.abs(a) >= C.MIN_ANSWER);
      assert.equal(Math.sign(a), q.side === 'left' ? 1 : -1);
      assert.ok(!C.grade(0, a).ok && !C.grade(-a, a).ok);
      assert.ok(!C.sameQuestion(q, prev));
      if (q.unit === 'club') assert.ok(C.clubName(q.cups));
      seen[q.side]++; seen[q.unit]++; prev = q; lo = Math.min(lo, q.distance); hi = Math.max(hi, q.distance);
    }
    assert.equal(lo, L.min); assert.equal(hi, L.max);
    for (const k in seen) assert.ok(seen[k] > 6000, id + k + seen[k]);
  }
});
test('기록: 통계, 오답, 재풀이, 저장 유지, 초기화', () => {
  const m = {}, st = { getItem: k => m[k] ?? null, setItem: (k, v) => { m[k] = v; } };
  let s = S.create(st, C); const q = { distance: 5, side: 'left', cups: 3, unit: 'club' };
  s.record(q, { ok: true, error: 0.1 }); s.record(q, { ok: false, error: 0.3 }); s.record(q, { ok: false, error: 0.2 });
  s = S.create(st, C);
  assert.deepEqual(s.data.stats, { total: 3, correct: 1, wrong: 2, errorSum: 0.1 + 0.3 + 0.2, streak: 0, best: 1 });
  assert.equal(s.data.wrongs.length, 1);
  s.record(q, { ok: true, error: 0 }, true);
  assert.equal(s.data.wrongs.length, 0); assert.equal(s.data.stats.total, 3);
  s.reset(); assert.equal(S.create(st, C).data.stats.total, 0);
});
test('손상된 기록·저장 불가에서도 시작', () => {
  assert.equal(S.create({ getItem: () => '{bad', setItem() {} }, C).data.stats.total, 0);
  const s = S.create({ getItem() { throw 1; }, setItem() { throw 1; } }, C); assert.equal(s.save(), false);
});
