import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { isSequential } from '../sim/types';

/**
 * First-run onboarding. Shows the level's `tutorialText` (authored in the level
 * JSON, so it stays theme-agnostic) as a dismissible card the first time a
 * player opens that level. Onboarding fires for the first three levels and for
 * the first level that introduces a genuinely new mechanic — the sequential
 * (tick-based) systems — after which the game teaches through play.
 */
const ONBOARD_MAX_INDEX = 3;
const FIRST_SEQUENTIAL_ID = LEVELS.find((l) => isSequential(l))?.id;

export function Onboarding() {
  const level = useGame((s) => s.level);
  const seen = useGame((s) => s.onboardingSeen);
  const markSeen = useGame((s) => s.markOnboardingSeen);
  const activeBeat = useGame((s) => s.activeBeat);
  // Let a story beat finish first; the onboarding shows after it's dismissed.
  if (!level || activeBeat) return null;

  const index = LEVELS.findIndex((l) => l.id === level.id);
  const steps = level.tutorialText ?? [];
  const eligible = index < ONBOARD_MAX_INDEX || level.id === FIRST_SEQUENTIAL_ID;
  const shouldShow = index > -1 && eligible && steps.length > 0 && !seen[level.id];
  if (!shouldShow) return null;

  return (
    <div className="overlay">
      <div className="onboard">
        <div className="onboard-tag">Level {index + 1} · {level.title}</div>
        <ol className="onboard-steps">
          {steps.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        <button className="btn primary" onClick={() => markSeen(level.id)}>
          Got it
        </button>
      </div>
    </div>
  );
}
