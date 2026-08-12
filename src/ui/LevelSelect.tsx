import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { Stars } from './Stars';

/** The campaign menu: a card per level with its par and earned stars. */
export function LevelSelect() {
  const openLevel = useGame((s) => s.openLevel);
  const progress = useGame((s) => s.progress);
  const goToTitle = useGame((s) => s.goToTitle);
  const goToManual = useGame((s) => s.goToManual);
  const cleared = LEVELS.filter((l) => progress[l.id]).length;

  return (
    <div className="menu">
      <div className="menu-nav">
        <button className="btn ghost" onClick={goToTitle}>
          ‹ Title
        </button>
        <span className="menu-nav-count">{cleared} / {LEVELS.length} online</span>
        <button className="btn" onClick={goToManual}>
          Field manual
        </button>
      </div>
      <header className="menu-head">
        <h1>Systems map</h1>
        <p>Wire the ship’s systems from logic gates. Clear every test to bring each one online.</p>
      </header>
      <div className="level-grid">
        {LEVELS.map((level, i) => {
          const record = progress[level.id];
          const prevSolved = i === 0 || !!progress[LEVELS[i - 1].id];
          const locked = !prevSolved && !record;
          return (
            <button
              key={level.id}
              className={`level-tile ${locked ? 'locked' : ''}`}
              disabled={locked}
              onClick={() => openLevel(level)}
            >
              <div className="tile-top">
                <span className="tile-num">{i + 1}</span>
                <Stars n={record?.stars ?? 0} size={14} />
              </div>
              <div className="tile-title">{level.title}</div>
              <div className="tile-par">
                {locked ? 'Locked' : `Par ${level.parGates} gate${level.parGates === 1 ? '' : 's'}`}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
