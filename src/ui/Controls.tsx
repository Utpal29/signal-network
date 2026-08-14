import { useGame } from '../state/store';

/** Bottom control bar: Run / Skip, sequential Step+Reset, and the speed toggle. */
export function Controls() {
  const running = useGame((s) => s.running);
  const sequential = useGame((s) => s.sequential);
  const run = useGame((s) => s.run);
  const skipRun = useGame((s) => s.skipRun);
  const stepTick = useGame((s) => s.stepTick);
  const resetTicks = useGame((s) => s.resetTicks);
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);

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
