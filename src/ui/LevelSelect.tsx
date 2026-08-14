import { useGame } from '../state/store';
import { LEVELS } from '../levels';
import { LevelSpec } from '../sim/types';
import { Stars } from './Stars';

const campaign = LEVELS.filter((l) => (l.chapter ?? 'campaign') === 'campaign');
const advanced = LEVELS.filter((l) => l.chapter === 'advanced');

/** The campaign menu: a card per level, split into the campaign and advanced chapters. */
export function LevelSelect() {
  const openLevel = useGame((s) => s.openLevel);
  const progress = useGame((s) => s.progress);
  const goToTitle = useGame((s) => s.goToTitle);
  const goToManual = useGame((s) => s.goToManual);
  const cleared = LEVELS.filter((l) => progress[l.id]).length;
  // The advanced chapter unlocks once every campaign system is online.
  const campaignDone = campaign.every((l) => progress[l.id]);

  const tile = (level: LevelSpec, num: number, locked: boolean) => {
    const record = progress[level.id];
    return (
      <button
        key={level.id}
        className={`level-tile ${locked ? 'locked' : ''}`}
        disabled={locked}
        onClick={() => openLevel(level)}
      >
        <div className="tile-top">
          <span className="tile-num">{num}</span>
          <Stars n={record?.stars ?? 0} size={14} />
        </div>
        <div className="tile-title">{level.title}</div>
        <div className="tile-par">
          {locked ? 'Locked' : `Par ${level.parGates} gate${level.parGates === 1 ? '' : 's'}`}
        </div>
      </button>
    );
  };

  return (
    <div className="menu">
      <div className="menu-nav">
        <button className="btn ghost" onClick={goToTitle}>
          ‹ Title
        </button>
        <span className="menu-nav-count">
          {cleared} / {LEVELS.length} online
        </span>
        <button className="btn" onClick={goToManual}>
          Field manual
        </button>
      </div>
      <header className="menu-head">
        <h1>Systems map</h1>
        <p>Wire the ship’s systems from logic gates. Clear every test to bring each one online.</p>
      </header>
      <div className="level-grid">
        {campaign.map((level, i) => {
          const prevSolved = i === 0 || !!progress[campaign[i - 1].id];
          return tile(level, i + 1, !prevSolved && !progress[level.id]);
        })}
      </div>

      <header className="menu-head chapter-head">
        <h2>Advanced systems</h2>
        <p>
          {campaignDone
            ? 'Tighter budgets and stateful puzzles — where the real logic design begins.'
            : 'Locked until every system above is online.'}
        </p>
      </header>
      <div className="level-grid">
        {advanced.map((level, i) => {
          const prevSolved = i === 0 ? campaignDone : !!progress[advanced[i - 1].id];
          return tile(level, i + 1, !prevSolved && !progress[level.id]);
        })}
      </div>
    </div>
  );
}
