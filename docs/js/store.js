/* 학습 기록 저장. 화면에 의존하지 않으며 storage만 주입받는다. */
(function (root) {
  'use strict';
  const KEY = 'screen-putting:v1';   // 앱을 갱신해도 바꾸지 말 것. 바꾸면 기존 기록이 사라진다.
  const MAX_WRONGS = 100;
  const emptyStats = () => ({ total: 0, correct: 0, wrong: 0, errorSum: 0, streak: 0, best: 0 });
  const defaults = () => ({ stats: emptyStats(), wrongs: [], level: 'normal', tab: 'practice', practice: null,
    calc: { distance: 4.4, side: 'left', cups: 2, height: 0, up: true }, chart: 4, chartKind: 'cups',
    slope: false, machine: { id: 'nx', up: 15, down: 10, green: 3.1 } });

  function create(storage, calc) {
    let data = defaults(), persistent = true;
    try {
      const saved = JSON.parse(storage.getItem(KEY) || 'null');
      if (saved && typeof saved === 'object') {
        const base = defaults();
        data = Object.assign(data, saved);
        data.calc = Object.assign(base.calc, saved.calc);          // 이전 버전 기록에 새 항목을 채운다
        data.machine = Object.assign(base.machine, saved.machine);
        data.stats = Object.assign(emptyStats(), saved.stats);
        if (!Array.isArray(data.wrongs)) data.wrongs = [];
      }
    } catch (e) { /* 손상된 기록은 기본값으로 시작 */ }

    function save() {
      try { storage.setItem(KEY, JSON.stringify(data)); persistent = true; }
      catch (e) { persistent = false; }
      return persistent;
    }
    const without = q => data.wrongs.filter(w => !calc.sameQuestion(w, q));

    /* 랜덤 문제만 통계에 넣는다. 오답 재풀이는 오답 목록만 갱신한다. */
    function record(q, result, isRetry) {
      if (!isRetry) {
        const s = data.stats;
        s.total++; s.errorSum += result.error;
        if (result.ok) { s.correct++; s.streak++; s.best = Math.max(s.best, s.streak); }
        else { s.wrong++; s.streak = 0; }
      }
      if (result.ok) { if (isRetry) data.wrongs = without(q); }
      else data.wrongs = [{ distance: q.distance, side: q.side, cups: q.cups, unit: q.unit, h: q.h }].concat(without(q)).slice(0, MAX_WRONGS);
      save();
    }
    function reset() { data.stats = emptyStats(); data.wrongs = []; save(); }
    return { get data() { return data; }, get persistent() { return persistent; }, save, record, reset };
  }
  const api = { KEY, create };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.PuttStore = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
