import { useGame } from '../state/store';

/** Bottom control bar: Run / Skip, sequential Step+Reset, and the speed toggle. */
export function Controls() {
  const running = useGame((s) => s.running);
  const sequential = useGame((s) => s.sequential);
  const sandbox = useGame((s) => s.sandbox);
  const run = useGame((s) => s.run);
  const skipRun = useGame((s) => s.skipRun);
  const stepTick = useGame((s) => s.stepTick);
  const resetTicks = useGame((s) => s.resetTicks);
  const freeStep = useGame((s) => s.freeStep);
  const freeReset = useGame((s) => s.freeReset);
  const seqTick = useGame((s) => s.seqTick);
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);

  // Sandbox: no objective, so no Run — just step ticks forward with live inputs.
  if (sandbox) {
    return (
      <div className="controls">
        <span className="tick-count">tick {seqTick}</span>
        <button className="btn primary" onClick={freeStep}>
          Step ›
        </button>
        <button className="btn" onClick={freeReset} title="Back to tick 0">
          ⟲
        </button>
      </div>
    );
  }

  return (
    <div className="controls">
      {running ? (
        <button className="btn" onClick={skipRun}>
          Skip
        </button>
      ) : (
        <button className="btn primary" onClick={run}>
          ▶ Run
        </button>
      )}

      {sequential && !running && (
        <>
          <button className="btn" onClick={stepTick} title="Advance one tick">
            Step ›
          </button>
          <button className="btn" onClick={resetTicks} title="Back to tick 0">
            ⟲
          </button>
        </>
      )}

      <button
        className="btn toggle"
        onClick={() => setSpeed(speed === 'fast' ? 'slow' : 'fast')}
        title="Animation speed"
      >
        {speed === 'fast' ? 'Fast' : 'Slow'}
      </button>
    </div>
  );
}
