import { useGame } from '../state/store';

/** Bottom control bar: Run / Skip and the speed toggle. */
export function Controls() {
  const running = useGame((s) => s.running);
  const run = useGame((s) => s.run);
  const skipRun = useGame((s) => s.skipRun);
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
