import { useState } from 'react';
import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { decodeLevel } from '../levels/share';
import { AmbientBoard } from './AmbientBoard';

/** Landing / title hero. The front door before level select. */
export function Title() {
  const progress = useGame((s) => s.progress);
  const goToMenu = useGame((s) => s.goToMenu);
  const goToManual = useGame((s) => s.goToManual);
  const goToStats = useGame((s) => s.goToStats);
  const goToSettings = useGame((s) => s.goToSettings);
  const openSandbox = useGame((s) => s.openSandbox);
  const openEditor = useGame((s) => s.openEditor);
  const openDaily = useGame((s) => s.openDaily);
  const dailyStreak = useGame((s) => s.dailyStreak);
  const openCustomLevel = useGame((s) => s.openCustomLevel);
  const openLevel = useGame((s) => s.openLevel);
  const continueLevel = useGame((s) => s.continueLevel);
  const [loading, setLoading] = useState(false);
  const [code, setCode] = useState('');
  const [badCode, setBadCode] = useState(false);

  const loadCode = () => {
    // Accept a raw code or a full ?level=... link.
    const raw = code.includes('level=') ? code.split('level=')[1].split('&')[0] : code;
    const level = decodeLevel(raw.trim());
    if (level) openCustomLevel(level);
    else setBadCode(true);
  };

  const cleared = LEVELS.filter((l) => progress[l.id]).length;
  const hasProgress = cleared > 0;
  const next = continueLevel();

  return (
    <div className="title">
      <AmbientBoard />
      <div className="title-vignette" />
      <main className="title-content">
        <p className="title-eyebrow">Logic · Signals · Systems</p>
        <h1 className="title-name">
          Signal <span>Network</span>
        </h1>
        <p className="title-tag">Wire the ship’s systems from logic gates. Bring each one online.</p>

        <div className="title-actions">
          {hasProgress ? (
            <>
              <button className="tbtn primary" onClick={() => openLevel(next)}>
                Continue → {next.title}
              </button>
              <button className="tbtn" onClick={goToMenu}>
                All systems
              </button>
            </>
          ) : (
            <button className="tbtn primary" onClick={() => openLevel(LEVELS[0])}>
              ▶ Start
            </button>
          )}
          <button className="tbtn" onClick={goToManual}>
            Field manual
          </button>
        </div>

        <div className="title-links">
          <button onClick={openDaily}>Daily{dailyStreak > 0 ? ` 🔥${dailyStreak}` : ''}</button>
          <span>·</span>
          <button onClick={openSandbox}>Sandbox</button>
          <span>·</span>
          <button onClick={openEditor}>Create</button>
          <span>·</span>
          <button onClick={() => setLoading((v) => !v)}>Load code</button>
          <span>·</span>
          <button onClick={goToStats}>Ship status</button>
          <span>·</span>
          <button onClick={goToSettings}>Settings</button>
        </div>

        {loading && (
          <div className="title-load">
            <input
              type="text"
              value={code}
              placeholder="Paste a puzzle code or link"
              onChange={(e) => {
                setCode(e.target.value);
                setBadCode(false);
              }}
            />
            <button className="btn primary" onClick={loadCode}>
              Play
            </button>
            {badCode && <span className="title-load-err">Not a valid code</span>}
          </div>
        )}

        {hasProgress && (
          <p className="title-progress">
            {cleared} / {LEVELS.length} systems online
          </p>
        )}
      </main>
      <footer className="title-foot">SIGNAL-NET · REV.3</footer>
    </div>
  );
}
