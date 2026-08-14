import { useGame } from '../state/store';
import { STORY_BEATS } from '../state/story';

/**
 * Story-beat overlay: a transmission from CORE. Lines print in sequentially
 * (staggered), terminal-styled. Dismiss with Continue. Reduced-motion shows all
 * lines at once.
 */
export function StoryBeat() {
  const activeBeat = useGame((s) => s.activeBeat);
  const dismissBeat = useGame((s) => s.dismissBeat);
  if (!activeBeat) return null;
  const beat = STORY_BEATS[activeBeat];
  if (!beat) return null;

  return (
    <div className="overlay story-overlay">
      <div className="story-panel">
        <div className="story-header">[ {beat.header} ]</div>
        <div className="story-lines">
          {beat.lines.map((line, i) => (
            <p key={i} style={{ animationDelay: `${i * 0.5}s` }}>
              {line}
            </p>
          ))}
          <span className="story-cursor" style={{ animationDelay: `${beat.lines.length * 0.5}s` }}>
            ▊
          </span>
        </div>
        <button className="btn primary story-continue" onClick={dismissBeat}>
          Continue
        </button>
      </div>
    </div>
  );
}
