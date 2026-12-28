// 실제 브라우저 검증. 필요: npm i -D playwright. 실행: node tests/e2e.mjs [화면저장폴더]
import { chromium } from 'playwright';
import http from 'node:http';
import { readFileSync, mkdirSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const APP = fileURLToPath(new URL('../docs/', import.meta.url)), shots = process.argv[2];
if (shots) mkdirSync(shots, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
// 실제 배포(GitHub Pages)처럼 하위 경로에서 제공한다
const server = http.createServer((q, r) => {
  let p = new URL(q.url, 'http://x').pathname.replace(/^\/putting\//, ''); if (!p || p.endsWith('/')) p += 'index.html';
  try { const b = readFileSync(join(APP, p)); r.writeHead(200, { 'content-type': types[extname(p)] || 'text/plain' }); r.end(b); }
  catch { r.writeHead(404); r.end(); }
});
await new Promise(r => server.listen(0, r));
const URL0 = `http://localhost:${server.address().port}/putting/`;
let fails = 0; const errors = [];
const ok = (name, c, info = '') => { if (!c) fails++; console.log((c ? 'PASS ' : 'FAIL ') + name + (c ? '' : '  → ' + JSON.stringify(info))); };
const browser = await chromium.launch();
const open = async (w, h, extra = {}) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', ...extra });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message)); page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto(URL0); return { ctx, page };
};
const KEY = 'screen-putting:v1';
const data = p => p.evaluate(k => JSON.parse(localStorage.getItem(k)), KEY);
const seed = async (p, patch) => { // 특정 문제로 시작
  await p.evaluate(([k, d]) => { // 화면을 떠날 때의 자동 저장이 준비한 값을 덮지 않게 한다
    localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || '{}'), ...d })); Storage.prototype.setItem = () => {}; }, [KEY, patch]);
  await p.goto(URL0);
};
// 화면의 숫자판으로 입력한다. 빈 값은 모두 지운 상태.
const enter = async (p, f, v) => {
  await p.locator(`.tabs [data-field=${f}]`).tap();
  if (f === 'cups') { const club = p.locator(`[data-club="${v}"]`), cup = p.locator(`[data-cup="${v}"]`);
    if (await cup.count()) return cup.tap(); if (await club.count()) return club.tap();
    await p.locator('[data-club="24"]').tap(); for (let i = 24; i < +v; i += 0.5) await p.locator('[data-cups="0.5"]').tap(); return; }
  if (!v) for (let i = 0; i < 6; i++) await p.locator('[data-key="⌫"]').tap();
  for (const k of v) await p.locator(`[data-key="${k}"]`).tap();
};
const pick = async (p, id, v) => { if (!(await p.locator('#panel-machine').isVisible())) await p.locator('#machine-open').tap(); await p.selectOption(id, v); };
const dir = async (p, v) => { await p.locator('.tabs [data-field=height]').tap(); await p.locator(`[data-up="${v}"]`).tap(); };
const lie = async (p, v) => { await p.locator('.tabs [data-field=cups]').tap(); await p.locator(`[data-side=${v}]`).tap(); };
const prac = (q, more = {}) => ({ tab: 'practice', practice: { mode: 'random', q, pos: 0, moved: false, graded: null, ...more } });
const attr = (p, s, a) => p.locator(s).getAttribute(a).then(Number);
const pos = async p => { await p.waitForTimeout(30); return p.evaluate(() => { const m = document.querySelector('.view:not([hidden]) .mat'), b = m.querySelector('.ball'), n = m.querySelectorAll('rect').length; return (b.getAttribute('cx') - m.viewBox.baseVal.width / 2) / (m.viewBox.baseVal.width / n); }); };

{
  const { ctx, page: p } = await open(390, 760);
  const Q = { distance: 7.3, side: 'right', cups: 6, unit: 'club' };
  await seed(p, prac(Q));
  ok('문제 표시', (await p.locator('#question').innerText()).replace(/\s+/g, ' ') === '7.3m 우측 한 클럽', await p.locator('#question').innerText());
  const geo = await p.evaluate(() => { const m = document.querySelector('#practice-mat .mat'), r = [...m.querySelectorAll('rect')], c = m.querySelector('.center');
    return { n: r.length, edge: +r[r.length / 2].getAttribute('x'), c: +c.getAttribute('x1'), g: +m.querySelector('.goal').getAttribute('cx'), w: m.viewBox.baseVal.width,
      a: r[r.length / 2 - 1].className.baseVal, b: r[r.length / 2].className.baseVal }; });
  ok('중앙선 = 두 칸 사이 경계', geo.edge === geo.c && geo.c === geo.w / 2 && geo.a !== geo.b, geo);
  ok('목표점이 중앙선 위', geo.g === geo.c); ok('좌우 3칸 이상', geo.n >= 6);
  ok('움직이기 전 채점 불가', await p.locator('#action').isDisabled());
  const box = await p.locator('#practice-mat').boundingBox(), cw = box.width / 6, mid = box.x + box.width / 2;
  await p.touchscreen.tap(mid + cw * 1.5, box.y + 60);
  ok('매트 터치로 이동', Math.abs(await pos(p) - 1.5) < 0.02, await pos(p));
  const y1 = await attr(p, '#practice-mat .ball', 'cy');
  const cdp = await ctx.newCDPSession(p), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const by = box.y + y1; await touch('touchStart', mid + cw * 1.5 + 8, by);
  ok('공을 잡을 때 튀지 않음', Math.abs(await pos(p) - 1.5) < 0.02);
  for (let i = 1; i <= 10; i++) await touch('touchMove', mid + cw * 1.5 + 8 - i * cw * 0.2, by + i);
  await touch('touchEnd');
  ok('터치 드래그', Math.abs(await pos(p) + 0.5) < 0.03, await pos(p));
  ok('앞뒤 위치 고정', await attr(p, '#practice-mat .ball', 'cy') === y1);
  await p.locator('#center').tap(); ok('중앙 복귀', Math.abs(await pos(p)) < 1e-6);
  await p.locator('[data-move="0.05"]').tap(); ok('오른쪽 0.05', Math.abs(await pos(p) - 0.05) < 1e-4, await pos(p));
  await p.locator('[data-move="0.25"]').tap(); ok('오른쪽 0.25', Math.abs(await pos(p) - 0.3) < 1e-4, await pos(p));
  await p.locator('[data-move="-0.25"]').tap(); await p.locator('[data-move="-0.05"]').tap(); await p.locator('[data-move="-0.05"]').tap();
  ok('왼쪽 0.25 / 0.05', Math.abs(await pos(p) + 0.05) < 1e-4, await pos(p));
  const b = await p.locator('[data-move="-0.05"]').boundingBox();
  await touch('touchStart', b.x + 40, b.y + 20); await p.waitForTimeout(900); await touch('touchEnd');
  const held = await pos(p); await p.waitForTimeout(300);
  ok('길게 눌러 연속 이동', held < -0.3, held); ok('손 떼면 멈춤', await pos(p) === held);
  await p.locator('#center').tap(); for (let i = 0; i < 3; i++) await p.locator('[data-move="-0.25"]').tap();
  ok('실시간 위치 표시', await p.locator('#readout').innerText() === '왼쪽 0.75칸');
  ok('채점 전 정답 비노출', await p.locator('.answer').count() === 0 && !(await p.locator('#view-practice').innerText()).includes('0.82'));
  if (shots) await p.screenshot({ path: shots + '/1-practice.png' });
  await p.locator('#action').dblclick();
  let d = await data(p);
  ok('두 번 눌러도 한 번만 채점, 결과 유지', d.stats.total === 1 && !!d.practice.graded, d.stats);
  const r = (await p.locator('#result').innerText()).replace(/\s+/g, ' ');
  ok('정답·계산식·오차 표시', ['정답 오차 0.07칸', '선택 왼쪽 0.75칸', '정답 왼쪽 0.82칸', '6컵 ÷ 7.3m ≈ 0.8219칸'].every(t => r.includes(t)), r);
  ok('정답 원 위치', Math.abs((await attr(p, '#practice-mat .answer', 'cx') - geo.w / 2) / (geo.w / 6) + 0.8219) < 1e-3);
  const col = await p.evaluate(() => ['.ball', '.answer'].map(s => getComputedStyle(document.querySelector('#practice-mat ' + s)).fill));
  ok('흰 공 / 노란 원', col[0] === 'rgb(255, 255, 255)' && col[1] === 'rgb(255, 217, 26)', col);
  if (shots) await p.screenshot({ path: shots + '/2-graded.png' });
  await p.touchscreen.tap(mid, box.y + 60); await p.reload(); d = await data(p);
  ok('새로고침 뒤 재채점 불가', d.stats.total === 1 && await p.locator('#result').isVisible());
  await p.locator('#action').tap(); d = await data(p); ok('다음 문제', !d.practice.graded && d.stats.total === 1);

  await seed(p, prac({ distance: 12, side: 'left', cups: 6, unit: 'club' }));
  await p.locator('[data-move="-0.25"]').tap(); await p.locator('#action').tap(); d = await data(p);
  ok('반대 방향은 오답 + 목록 저장', d.stats.wrong === 1 && d.wrongs.length === 1 && d.stats.streak === 0, d.stats);
  if (shots) await p.screenshot({ path: shots + '/3-wrong.png' });
  await p.locator('[data-tab=stats]').tap();
  const st = (await p.locator('#stats').innerText()).replace(/\s+/g, ' ');
  ok('기록 화면', ['전체 문제 2', '정답 1', '오답 1', '정답률 50%', '평균 오차 0.41칸', '연속 정답 0'].every(t => st.includes(t)), st);
  if (shots) await p.screenshot({ path: shots + '/6-stats.png' });
  await p.locator('#retry').tap(); ok('오답 다시 풀기 시작', (await p.locator('#question').innerText()).includes('12.0m'));
  await p.locator('[data-move="0.25"]').tap(); await p.locator('[data-move="0.25"]').tap(); await p.locator('#action').tap(); d = await data(p);
  ok('다시 맞히면 목록에서 제거, 통계 유지', d.wrongs.length === 0 && d.stats.total === 2, d);
  await p.waitForTimeout(450); await p.locator('#action').tap(); ok('재풀이 종료', await p.locator('#view-stats').isVisible());
  await p.locator('#reset').tap(); await p.locator('#cancel-reset').tap(); ok('초기화 취소', (await data(p)).stats.total === 2);
  await p.locator('#reset').tap(); await p.locator('#do-reset').tap(); ok('초기화', (await data(p)).stats.total === 0);

  await p.locator('[data-tab=calc]').tap();
  const calc = async (dist, side, cups) => { await enter(p, 'distance', dist); await enter(p, 'cups', cups); await lie(p, side); return p.locator('#calc-main').innerText(); };
  ok('실전 4.4m 좌측 2컵', await calc('4.4', 'left', '2') === '오른쪽 0.45칸' && await p.locator('#calc-where').innerText() === '오른쪽 첫 번째 매트의 가운데보다 조금 안쪽');
  ok('실전 매트 위치 비례', Math.abs(await pos(p) - 0.4545) < 1e-3, await pos(p));
  if (shots) await p.screenshot({ path: shots + '/4-calc.png' });
  await enter(p, 'distance', '7.3'); await lie(p, 'right'); await p.locator('[data-club="6"]').tap();
  ok('클럽 버튼 즉시 계산', await p.locator('#calc-main').innerText() === '왼쪽 0.82칸' && await p.locator('#cups').innerText() === '6컵');
  await p.locator('.tabs [data-field=distance]').tap(); await p.locator('[data-dist="0.1"]').tap(); ok('거리 +0.1', await p.locator('#distance').innerText() === '7.4m');
  ok('숫자판 소수점', await calc('4.4', 'left', '2') === '오른쪽 0.45칸');
  await calc('2', 'left', '24'); ok('표시 범위 자동 확장', await p.locator('#calc-mat rect').count() === 26 && Math.abs(await pos(p) - 12) < 1e-2);
  if (shots) await p.screenshot({ path: shots + '/7-wide.png' });
  for (const v of ['', '0', '.']) { await enter(p, 'distance', v); ok(`잘못된 거리 "${v}" 안내`, await p.locator('#calc-main').innerText() === '거리 입력'); }
  await p.locator('[data-tab=chart]').tap(); await p.locator('[data-row="12"]').tap();
  ok('암기표 12m', (await p.locator('tr.on').innerText()).replace(/\s+/g, ' ').startsWith('12m 3 반 클럽 6 한 클럽 9 한 클럽 반 12 두 클럽 24 네 클럽'), await p.locator('tr.on').innerText());
  ok('암기표 매트 그림', await p.locator('#chart-mat .mark').count() === 10);
  if (shots) await p.screenshot({ path: shots + '/5-chart.png' });

  // 어려움 100문제를 실제 화면에서 풀기
  await p.locator('[data-tab=practice]').tap(); await p.locator('[data-level=hard]').tap(); let good = 0;
  for (let i = 0; i < 100; i++) {
    const q = (await data(p)).practice.q, a = (q.side === 'right' ? -1 : 1) * q.cups / q.distance;
    await p.touchscreen.tap(mid + a * box.width / 12, box.y + 60); await p.evaluate(() => document.getElementById('action').click());
    if ((await data(p)).practice.graded.ok) good++; await p.waitForTimeout(405); await p.evaluate(() => document.getElementById('action').click());
  }
  ok('화면에서 100문제 연속 정답', good === 100 && (await data(p)).stats.streak === 100, good);

  // 오프라인: 서버를 실제로 끄고 앱을 닫았다가 다시 연다
  await p.evaluate(() => navigator.serviceWorker.ready); await p.close(); await ctx.setOffline(true);
  const port = server.address().port; server.closeAllConnections(); await new Promise(r => server.close(r));
  const p2 = await ctx.newPage(); p2.on('pageerror', e => errors.push(e.message)); await p2.goto(URL0 + '?utm=x');
  ok('오프라인 재실행 + 기록 유지', (await data(p2)).stats.total === 100 && await p2.locator('#question').innerText() !== '');
  await p2.locator('[data-tab=calc]').tap(); await enter(p2, 'distance', '18'); await enter(p2, 'cups', '4'); await lie(p2, 'left');
  ok('오프라인 계산', await p2.locator('#calc-main').innerText() === '오른쪽 0.22칸');
  const css = await p2.evaluate(() => getComputedStyle(document.querySelector('nav')).display); ok('오프라인 스타일', css === 'flex');
  await ctx.close(); await new Promise(r => server.listen(port, r));
}
{ // 드래그 직후 바로 채점 버튼을 눌러도 무시되지 않아야 한다
  const { ctx, page: p } = await open(390, 760), cdp = await ctx.newCDPSession(p);
  const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await touch('touchStart', 300, 300); for (let i = 1; i < 10; i++) await touch('touchMove', 300 - i * 13, 300); await touch('touchEnd');
  await p.locator('#action').tap(); await p.waitForTimeout(500);
  ok('드래그 직후 채점 버튼', (await data(p)).stats.total === 1);
  await p.locator('#action').tap(); await p.waitForTimeout(500);
  ok('한 번 탭에 한 번만 넘어감', !(await data(p)).practice.graded && (await data(p)).stats.total === 1);
  await p.locator('[data-move="0.25"]').focus(); await p.keyboard.press('Enter'); await p.locator('#action').focus(); await p.keyboard.press('Enter');
  ok('키보드로 이동·채점', (await data(p)).stats.total === 2); await ctx.close();
}
{ // 기계 선택과 높낮이
  const { ctx, page: p } = await open(390, 760), txt = s => p.locator(s).innerText();
  await p.locator('[data-tab=calc]').tap();
  ok('평지는 칠 거리 숨김, 볼스피드 표시', !(await p.locator('#strike-box').isVisible()) && await txt('#calc-speed') === '약 2.6', await txt('#calc-speed'));
  await enter(p, 'distance', '5'); await enter(p, 'height', '0.2'); await p.locator('[data-flat]').tap();
  ok('평지 버튼은 0으로 두고 컵으로 이동', await txt('#height') === '평지' && await p.locator('#panel-cups').isVisible());
  await dir(p, 1); ok('방향을 고르면 숫자를 기다림', await txt('#calc-main') === '높이 입력'); await p.locator('[data-key="2"]').tap(); ok('높이는 2만 눌러도 0.2', await txt('#height') === '▲ 0.2m', await txt('#height'));
  await p.locator('[data-key="."]').tap(); await p.locator('[data-key="5"]').tap(); ok('1m 넘는 높이도 입력', await txt('#height') === '▲ 2.5m', await txt('#height')); await enter(p, 'height', '0.2');
  ok('NX 오르막 5m 0.2 = 8.0m, 공 위치 불변', await txt('#calc-strike') === '8.0m' && await txt('#calc-main') === '오른쪽 0.40칸', await txt('.answer-box'));
  if (shots) await p.screenshot({ path: shots + '/8-calc-up.png' });
  ok('오르막은 칠 거리 기준 볼스피드', await txt('#calc-speed') === '약 3.5', await txt('#calc-speed'));
  await pick(p, '#green', '2.4'); ok('느린 그린은 더 세게 + 배수 기준 안내', await txt('#calc-speed') === '약 4.0' && (await txt('#calc-slope')).includes('매우 빠름 기준')); await pick(p, '#green', '3.1');
  await pick(p, '#machine', 'tv31'); ok('투비전은 그린 고정', !(await p.locator('#green').isVisible())); ok('투비전 20배', await txt('#calc-strike') === '9.0m');
  await dir(p, 0); ok('투비전 매우 빠름 내리막 15배', await txt('#calc-strike') === '2.0m' && (await txt('#calc-slope')).includes('라이를 더'));
  await pick(p, '#machine', 'custom'); await p.fill('#f-down', '8'); ok('직접 설정', await txt('#calc-strike') === '3.4m');
  await p.fill('#f-down', '99'); ok('잘못된 배수는 무시', await txt('#calc-strike') === '3.4m' && await p.locator('#f-down').getAttribute('aria-invalid') === 'true');
  if (shots) await p.screenshot({ path: shots + '/9-custom.png' });
  await pick(p, '#machine', 'nx'); await enter(p, 'distance', '10'); await enter(p, 'height', '0.3'); ok('10m 부근 안내', await txt('#calc-slope') === '10m 부근은 5.5m~7.0m 사이로 치세요', await txt('#calc-slope'));
  await enter(p, 'distance', '3'); await enter(p, 'height', '0.5'); ok('0 이하는 살짝 대기만, 볼스피드 숨김', !(await p.locator('#speed-box').isVisible()) && await txt('#calc-strike') === '살짝 대기만');
  await enter(p, 'height', ''); ok('높이 빈칸 안내', await txt('#calc-main') === '높이 입력'); await enter(p, 'height', '0.1');
  await lie(p, 'right'); await p.locator('[data-cup="4"]').tap(); await p.locator('[data-new]').tap();
  ok('새 퍼팅: 높이·컵 초기화 후 거리로', await txt('#cups') === '0컵' && await txt('#height') === '평지' && await p.locator('.tabs [data-field=distance]').getAttribute('aria-pressed') === 'true');
  for (const k of ['[data-key="6"]', '[data-key="."]', '[data-key="6"]', '[data-next]', '[data-flat]', '[data-side=left]', '[data-club="12"]']) await p.locator(k).tap();
  ok('캡처와 같은 입력을 7번 눌러 완료', await txt('#calc-main') === '오른쪽 1.82칸', await txt('.answer-box'));
  await p.locator('.tabs [data-field=distance]').tap(); await p.locator('[data-clear]').tap(); await p.locator('[data-next]').tap(); ok('거리를 비우고 넘어가면 이전 값', await txt('#distance') === '6.6m');
  ok('휴대폰 키보드 안 뜸', await p.evaluate(() => !/INPUT/.test(document.activeElement.tagName)));
  await p.locator('[data-tab=chart]').tap(); await p.locator('[data-kind=strike]').tap();
  ok('칠 거리 표 5m', (await p.locator('#strikes tr').nth(1).innerText()).replace(/\s+/g, ' ').trim() === '5m 2 1.8 3 2.2 4 2.5 5 2.8 6.5 3.2 8 3.5 9.5 3.9', await p.locator('#strikes tr').nth(1).innerText());
  if (shots) await p.screenshot({ path: shots + '/10-chart.png' });
  await p.reload(); await p.locator('[data-tab=calc]').tap(); ok('기계 선택 기억', (await txt('#machine-open')).startsWith('골프존 NX'));
  await p.locator('[data-tab=practice]').tap(); await p.locator('#slope').tap(); ok('높낮이 연습 켜기', !!(await data(p)).practice.q.h && await p.locator('.question .slope').isVisible());
  const Q = { distance: 5, side: 'left', cups: 3, unit: 'club', h: 0.2 };
  await seed(p, { slope: true, ...prac(Q, { step: 1 }) });
  await p.locator('[data-move="0.25"]').tap(); await p.locator('[data-move="0.25"]').tap();
  ok('1단계 버튼', await txt('#action') === '다음: 칠 거리'); await p.locator('#action').dblclick();
  ok('2단계 전 채점 안 됨', (await data(p)).stats.total === 0 && await p.locator('#strike-pad').isVisible() && await p.locator('#action').isDisabled());
  await p.locator('[data-strike="2"]').tap(); await p.locator('[data-strike="0.5"]').tap(); ok('칠 거리 조작', await txt('#readout') === '칠 거리 7.5m · 볼스피드 약 3.4');
  if (shots) await p.screenshot({ path: shots + '/11-step2.png' });
  await p.locator('#back').tap(); ok('공 위치로 돌아가기', await p.locator('#pad').isVisible()); await p.locator('#action').tap(); await p.waitForTimeout(350); await p.locator('#action').tap(); let d = await data(p);
  ok('위치·거리 모두 맞으면 정답', d.stats.correct === 1 && d.practice.graded.ok, await txt('#result'));
  ok('채점 뒤 볼스피드', await txt('#readout') === '볼스피드 약 3.5m/s', await txt('#readout'));
  if (shots) await p.screenshot({ path: shots + '/12-graded.png' });
  await seed(p, { slope: true, ...prac(Q, { step: 1 }) }); await p.locator('[data-move="0.25"]').tap(); await p.locator('[data-move="0.25"]').tap(); await p.locator('#action').tap(); await p.waitForTimeout(350);
  await p.locator('[data-strike="-2"]').tap(); await p.locator('#action').tap(); d = await data(p);
  ok('거리만 틀리면 거리 오답 + 높이까지 저장', d.stats.wrong === 1 && d.wrongs[0].h === 0.2 && (await txt('#result')).includes('거리 오답'));
  await p.locator('[data-tab=stats]').tap(); await p.locator('#retry').tap(); ok('높낮이 오답 재풀이', (await txt('#question')).includes('오르막 0.20m'));
  await p.locator('#exit-retry').tap(); await p.locator('#slope').tap(); ok('끄면 기존 연습', !(await data(p)).practice.q.h); await ctx.close();
}
{ // 설치 요건
  const { ctx, page } = await open(390, 760), cdp = await ctx.newCDPSession(page); await page.evaluate(() => navigator.serviceWorker.ready);
  const m = await cdp.send('Page.getAppManifest'); ok('manifest 오류 없음', m.errors.length === 0 && !!m.data, m.errors);
  const e = (await cdp.send('Page.getInstallabilityErrors')).installabilityErrors.filter(x => x.errorId !== 'in-incognito'); ok('Chrome 설치 요건 충족', e.length === 0, e); await ctx.close();
}
// 화면 잘림: 주소창이 보이는 작은 화면까지
for (const [name, w, h] of [['갤럭시 소형', 360, 560], ['갤럭시 S', 360, 660], ['아이폰 SE', 375, 548], ['아이폰', 390, 664], ['아이폰 Pro Max', 430, 740], ['폴드 커버', 344, 720]]) for (const colorScheme of ['light', 'dark']) {
  const { ctx, page: p } = await open(w, h, { colorScheme });
  await seed(p, { level: 'hard', ...prac({ distance: 23.7, side: 'right', cups: 9, unit: 'club' }), wrongs: [{ distance: 23.7, side: 'right', cups: 9, unit: 'club' }], stats: { total: 1234, correct: 1000, wrong: 234, errorSum: 200, streak: 123, best: 200 } });
  const bad = [];
  const scan = async tag => bad.push(...(await p.evaluate(t => {
    const out = [], v = document.querySelector('.view:not([hidden])');
    if (document.documentElement.scrollWidth > innerWidth) out.push(t + ' 가로 넘침');
    if (!v.classList.contains('scrolls') && v.scrollHeight > v.clientHeight + 1) out.push(t + ' 세로 넘침 ' + (v.scrollHeight - v.clientHeight));
    for (const e of v.querySelectorAll('button,h1,h2,p,td,th,dd,.result,input')) if (e.offsetParent && (e.scrollWidth > e.clientWidth + 1 || (e.scrollHeight > e.clientHeight + 2 && e.tagName !== 'INPUT')) && getComputedStyle(e).display !== 'inline') out.push(t + ' 글자 잘림 ' + e.tagName + ' ' + e.textContent.slice(0, 20));
    for (const e of document.querySelectorAll('button')) if (e.offsetParent && e.getBoundingClientRect().height < 40) out.push(t + ' 작은 버튼 ' + e.textContent);
    return out; }, tag)));
  await scan('연습'); await p.locator('[data-move="-0.25"]').tap(); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-a.png` });
  await p.locator('#action').tap(); await scan('채점'); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-b.png` });
  await p.locator('[data-tab=calc]').tap(); await pick(p, '#machine', 'custom'); await enter(p, 'distance', '10.5'); await enter(p, 'height', '0.35'); await lie(p, 'right'); await scan('계산 컵판'); await p.locator('.tabs [data-field=height]').tap(); await scan('계산 숫자판'); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-k.png` }); await p.locator('#machine-open').tap(); await scan('계산 직접설정'); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-c.png` });
  await pick(p, '#machine', 'nx'); await dir(p, 0); await scan('계산 내리막'); await enter(p, 'distance', '2'); await enter(p, 'cups', '36'); await scan('계산 최대');
  await p.locator('[data-tab=chart]').tap(); await p.locator('[data-kind=strike]').tap(); await scan('칠 거리 표'); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-s.png` }); await p.locator('[data-kind=cups]').tap();
  await seed(p, { slope: true, ...prac({ distance: 23.7, side: 'right', cups: 9, unit: 'club', h: -0.35 }, { step: 1 }) }); await scan('높낮이1'); await p.locator('[data-move="-0.25"]').tap(); await p.locator('#action').tap(); await p.waitForTimeout(350); await p.locator('[data-strike="-2"]').tap(); await scan('높낮이2');
  await p.locator('#action').tap(); await scan('높낮이 채점'); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-h.png` });
  for (const t of ['calc', 'chart', 'stats']) { await p.locator(`[data-tab=${t}]`).tap(); await p.waitForTimeout(50); await scan(t); if (shots) await p.screenshot({ path: `${shots}/fit-${w}x${h}-${colorScheme}-${t}.png` }); }
  ok(`화면 잘림 없음 ${name} ${w}×${h} ${colorScheme}`, !bad.length, bad); await ctx.close();
}
ok('콘솔 오류 없음', !errors.length, errors);
await browser.close(); server.close(); console.log(fails ? `실패 ${fails}건` : '전체 통과'); process.exit(fails ? 1 : 0);
