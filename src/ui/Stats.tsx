import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { Stars } from './Stars';

/**
 * Ship status — a progress dashboard. Reads the same score records the game
 * saves (and that a future backend would sync), so it doubles as a preview of
 * the leaderboard/histogram data model.
 */
export function Stats() {
  const progress = useGame((s) => s.progress);
  const goToTitle = useGame((s) => s.goToTitle);
  const openLevel = useGame((s) => s.openLevel);

  const records = LEVELS.map((l) => progress[l.id]).filter(Boolean);
  const cleared = records.length;
  const starsEarned = records.reduce((n, r) => n + r.stars, 0);
  const maxStars = LEVELS.length * 3;
  const threeStar = records.filter((r) => r.stars === 3).length;

  return (
    <div className="status">
      <header className="status-top">
        <button className="btn ghost" onClick={goToTitle}>
          ‹ Back
        </button>
        <h1>Ship status</h1>
        <span />
      </header>

      <div className="status-body">
        <div className="stat-tiles">
          <div className="stat-tile">
            <div className="st-num">
              {cleared}
              <span>/ {LEVELS.length}</span>
            </div>
            <div className="st-label">Systems online</div>
          </div>
          <div className="stat-tile">
            <div className="st-num">
              {starsEarned}
              <span>/ {maxStars}</span>
            </div>
            <div className="st-label">Stars earned</div>
          </div>
          <div className="stat-tile">
            <div className="st-num">{threeStar}</div>
            <div className="st-label">Fully optimised</div>
          </div>
        </div>

        <div className="status-list">
          {LEVELS.map((level, i) => {
            const rec = progress[level.id];
            const prevSolved = i === 0 || !!progress[LEVELS[i - 1].id];
            const locked = !prevSolved && !rec;
            return (
              <button
                key={level.id}
                className={`status-row ${locked ? 'locked' : ''}`}
                disabled={locked}
                onClick={() => openLevel(level)}
              >
                <span className="sr-num">{i + 1}</span>
                <span className="sr-title">{locked ? '— locked —' : level.title}</span>
                <span className="sr-gates">
                  {rec ? `${rec.gateCount} / par ${level.parGates}` : `par ${level.parGates}`}
                </span>
                <Stars n={rec?.stars ?? 0} size={13} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
