const Flight = (() => {
  const version = "flight-1";
  const maxTicks = 36000;
  function create(seed, y = 184) {
    return { seed, y, vy: -4.6, pipes: [], ticks: 0, score: 0, crash: null };
  }
  function spawn(run, x) {
    run.seed = (Math.imul(run.seed, 1664525) + 1013904223) >>> 0;
    run.pipes.push({ x, topHeight: Math.floor(48 + run.seed / 4294967296 * 198), passed: false });
  }
  function step(run) {
    if (!run.ticks) spawn(run, 328);
    run.ticks++;
    run.vy = Math.min(7.5, run.vy + 0.25);
    run.y += run.vy;
    if (run.y < 10) { run.y = 10; run.vy = 0; }
    if (288 - run.pipes.at(-1).x >= 155) spawn(run, 298);
    for (const pipe of run.pipes) {
      pipe.x -= 1.85;
      if (80 > pipe.x && 56 < pipe.x + 52 &&
          (run.y - 8 < pipe.topHeight || run.y + 8 > pipe.topHeight + 102)) {
        run.crash = "pipe";
        return;
      }
      if (!pipe.passed && pipe.x + 52 <= 56) { pipe.passed = true; run.score++; }
    }
    if (run.pipes[0].x + 52 < -10) run.pipes.shift();
    if (run.y >= 390) { run.y = 390; run.crash = "ground"; }
  }
  function verify(seed, ticks, flaps) {
    if (!Number.isInteger(ticks) || ticks < 1 || ticks > maxTicks || !Array.isArray(flaps) ||
        flaps.length > 6000 || flaps.some((n,i) => !Number.isInteger(n) || n < 1 || n >= ticks || (i && n <= flaps[i-1]))) return null;
    const run = create(seed);
    let input = 0;
    while (!run.crash && run.ticks < ticks) {
      if (flaps[input] === run.ticks) { run.vy = -4.6; input++; }
      step(run);
    }
    return run.crash && run.ticks === ticks ? run.score : null;
  }
  return { create, step, verify, version, maxTicks };
})();
