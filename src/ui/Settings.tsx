import { useState } from 'react';
import { useGame } from '../state/store';

/**
 * Settings — consolidates the preferences that were scattered across the HUD
 * (sound, animation speed) plus a progress reset. All persist via the store.
 */
export function Settings() {
  const goToTitle = useGame((s) => s.goToTitle);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const speed = useGame((s) => s.speed);
  const setSpeed = useGame((s) => s.setSpeed);
  const resetProgress = useGame((s) => s.resetProgress);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="settings">
      <header className="status-top">
        <button className="btn ghost" onClick={goToTitle}>
          ‹ Back
        </button>
        <h1>Settings</h1>
        <span />
      </header>

      <div className="settings-body">
        <div className="set-row">
          <div className="set-label">
            <strong>Sound</strong>
            <span>Pulse ticks, gate fire, and the level-complete chime.</span>
          </div>
          <button className="btn toggle" onClick={toggleMute}>
            {muted ? 'Off' : 'On'}
          </button>
        </div>

        <div className="set-row">
          <div className="set-label">
            <strong>Animation speed</strong>
            <span>How fast pulses travel and timelines play.</span>
          </div>
          <button className="btn toggle" onClick={() => setSpeed(speed === 'fast' ? 'slow' : 'fast')}>
            {speed === 'fast' ? 'Fast' : 'Slow'}
          </button>
        </div>

        <div className="set-row">
          <div className="set-label">
            <strong>Reduced motion</strong>
            <span>Marching traces and sweeps follow your system setting automatically.</span>
          </div>
          <span className="set-auto">Auto</span>
        </div>

        <div className="set-row danger-row">
          <div className="set-label">
            <strong>Reset progress</strong>
            <span>Clears every star and best score on this device. Can’t be undone.</span>
          </div>
          {confirming ? (
            <div className="set-confirm">
              <button
                className="btn danger"
                onClick={() => {
                  resetProgress();
                  setConfirming(false);
                }}
              >
                Confirm
              </button>
              <button className="btn ghost" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </div>
          ) : (
            <button className="btn danger" onClick={() => setConfirming(true)}>
              Reset
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
