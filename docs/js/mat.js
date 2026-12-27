/* 퍼팅 매트 SVG. 모든 화면이 이 그림 하나를 공유한다.
   중앙(위치 0)은 항상 두 칸 사이의 경계선이고, x = 폭/2 + 위치 × 칸 폭. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  function create(host, label) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'mat');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', label);
    host.append(svg);
    let view = { half: 3, ball: null, answer: null, marks: null }, W = 0, H = 0;

    const cell = () => W / (view.half * 2);
    const toX = pos => W / 2 + pos * cell();
    const toPos = x => (x - W / 2) / cell();
    const ballY = () => H - Math.min(46, H * 0.24);
    const goalY = () => Math.min(40, H * 0.2);
    const radius = () => Math.max(5, Math.min(13, cell() * 0.36));

    function draw() {
      if (!W || !H) return;
      const n = view.half, cw = cell(), r = radius(), by = ballY(), gy = goalY(), mid = W / 2;
      const out = [];
      for (let i = -n; i < n; i++) {
        out.push(`<rect class="${(i + n) % 2 ? 's1' : 's2'}" data-cell="${i}" x="${toX(i)}" y="0" width="${cw + 0.5}" height="${H}"/>`);
      }
      const every = cw >= 18 ? 1 : cw >= 9 ? 2 : 5;
      for (let i = 1; i <= n; i++) {
        if (i % every) continue;
        for (const s of [-1, 1]) out.push(`<text class="no" x="${toX(s * (i - 0.5))}" y="${H - 8}">${i}</text>`);
      }
      out.push(`<line class="center" x1="${mid}" x2="${mid}" y1="0" y2="${H}"/>`);
      if (view.marks) {
        const top = gy + 34, gap = (by - top) / Math.max(1, view.marks.length - 1);
        view.marks.forEach((m, i) => {
          const y = top + gap * i;
          for (const s of [-1, 1]) out.push(`<circle class="mark" cx="${toX(s * m.pos)}" cy="${y}" r="5"/>`,
            `<text class="mk" x="${toX(s * m.pos) + s * 9}" y="${y + 5}" text-anchor="${s < 0 ? 'end' : 'start'}">${m.text}</text>`);
        });
      }
      if (view.answer != null) out.push(`<line class="aim ans" x1="${toX(view.answer)}" y1="${by}" x2="${mid}" y2="${gy}"/>`);
      if (view.ball != null) out.push(`<line class="aim" x1="${toX(view.ball)}" y1="${by}" x2="${mid}" y2="${gy}"/>`);
      out.push(`<circle class="goal" cx="${mid}" cy="${gy}" r="10"/><circle class="goal-dot" cx="${mid}" cy="${gy}" r="4"/>`);
      if (view.answer != null) out.push(`<circle class="answer" cx="${toX(view.answer)}" cy="${by}" r="${r + 6}"/>`);
      if (view.ball != null) out.push(`<circle class="ball" cx="${toX(view.ball)}" cy="${by}" r="${r}"/>`);
      svg.innerHTML = out.join('');
    }
    function measure() {
      W = host.clientWidth; H = host.clientHeight;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      draw();
    }
    new ResizeObserver(measure).observe(host);

    return {
      svg, set(next) { view = Object.assign({}, view, next); draw(); },
      posAt: clientX => toPos(clientX - svg.getBoundingClientRect().left),
      nearBall: (x, y) => { const b = svg.getBoundingClientRect(); return Math.hypot(x - b.left - toX(view.ball), y - b.top - ballY()) < 34; }
    };
  }
  root.PuttMat = { create };
})(globalThis);
