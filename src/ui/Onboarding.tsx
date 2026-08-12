import { useGame } from '../state/store';
import { LEVELS } from '../levels';

/**
 * First-run onboarding for the early levels. Shows the level's `tutorialText`
 * (authored in the level JSON, so it stays theme-agnostic) as a dismissible
 * card the first time a player opens that level. Only the first three levels
 * onboard — after that the game teaches through play.
 */
const ONBOARD_MAX_INDEX = 3;

export function Onboarding() {
  const level = useGame((s) => s.level);
  const seen = useGame((s) => s.onboardingSeen);
  const markSeen = useGame((s) => s.markOnboardingSeen);
  if (!level) return null;

  const index = LEVELS.findIndex((l) => l.id === level.id);
  const steps = level.tutorialText ?? [];
  const shouldShow = index > -1 && index < ONBOARD_MAX_INDEX && steps.length > 0 && !seen[level.id];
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
