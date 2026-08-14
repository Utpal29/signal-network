import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { Stars } from './Stars';

const BLURB: Record<number, string> = { 3: 'Beat par', 2: 'Met par', 1: 'Solved' };

/** Victory overlay shown when a run passes all tests. */
export function Victory() {
  const victory = useGame((s) => s.victory);
  const dismiss = useGame((s) => s.dismissVictory);
  const goToMenu = useGame((s) => s.goToMenu);
  const openLevel = useGame((s) => s.openLevel);
  if (!victory) return null;

  const idx = LEVELS.findIndex((l) => l.id === victory.levelId);
  const next = LEVELS[idx + 1];
  const underPar = victory.parGates - victory.gateCount;

  return (
    <div className="overlay">
      <div className="victory">
        <div className="v-rays" aria-hidden="true" />
        {victory.newBest && <div className="v-best">New best</div>}
        <h2>System online</h2>
        <Stars n={victory.stars} size={34} animate />
        <p className="v-sub">{BLURB[victory.stars]}</p>

        <div className="v-score">
          <span className="v-gc">{victory.gateCount}</span>
          <span className="v-gc-label">
            gate{victory.gateCount === 1 ? '' : 's'} · par {victory.parGates}
          </span>
          {underPar > 0 && <span className="v-under">−{underPar} under par</span>}
        </div>

        <div className="v-actions">
          {victory.stars < 3 && (
            <button className="btn" onClick={dismiss}>
              Keep optimizing
            </button>
          )}
          {next && (
            <button className="btn primary" onClick={() => openLevel(next)}>
              Next system →
            </button>
          )}
          <button className="btn" onClick={goToMenu}>
            Map
          </button>
        </div>
      </div>
    </div>
  );
}
