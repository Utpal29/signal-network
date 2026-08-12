import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { Stars } from './Stars';

const BLURB: Record<number, string> = { 3: 'Beat par!', 2: 'Met par', 1: 'Solved' };

/** Victory overlay shown when a run passes all tests. */
export function Victory() {
  const victory = useGame((s) => s.victory);
  const dismiss = useGame((s) => s.dismissVictory);
  const goToMenu = useGame((s) => s.goToMenu);
  const openLevel = useGame((s) => s.openLevel);
  if (!victory) return null;

  const idx = LEVELS.findIndex((l) => l.id === victory.levelId);
  const next = LEVELS[idx + 1];

  return (
    <div className="overlay">
      <div className="victory">
        <h2>Level complete</h2>
        <Stars n={victory.stars} size={30} />
        <p className="v-sub">{BLURB[victory.stars]}</p>
        <p className="v-count">
          {victory.gateCount} gate{victory.gateCount === 1 ? '' : 's'} · par {victory.parGates}
        </p>
        <div className="v-actions">
          {victory.stars < 3 && (
            <button className="btn" onClick={dismiss}>
              Keep optimizing
            </button>
          )}
          {next && (
            <button className="btn primary" onClick={() => openLevel(next)}>
              Next level →
            </button>
          )}
          <button className="btn" onClick={goToMenu}>
            Levels
          </button>
        </div>
      </div>
    </div>
  );
}
