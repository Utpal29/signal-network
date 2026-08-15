import { useGame } from '../state/store';
import { gateCountsByType } from '../sim/circuit';
import { ComponentType } from '../sim/types';

/** Display order for palette buttons (gates, then stateful parts). */
const GATE_ORDER: ComponentType[] = ['NOT', 'AND', 'OR', 'NAND', 'DFF', 'CLOCK'];

export function Palette() {
  const level = useGame((s) => s.level);
  const circuit = useGame((s) => s.circuit);
  const armed = useGame((s) => s.armedGate);
  const armGate = useGame((s) => s.armGate);
  const disarm = useGame((s) => s.disarm);
  const sandbox = useGame((s) => s.sandbox);
  const editing = useGame((s) => s.editing);
  const daily = useGame((s) => s.daily);
  const unlimited = sandbox || editing || daily;
  if (!level) return null;

  const types = GATE_ORDER.filter((t) => (level.palette[t] ?? 0) > 0);
  const counts = gateCountsByType(circuit);

  return (
    <div className="palette">
      <div className="palette-title">Gates</div>
      {types.length === 0 && <div className="gate-count">None this level</div>}
      {types.map((t) => {
        const remaining = (level.palette[t] ?? 0) - counts[t];
        const isArmed = armed === t;
        return (
          <button
            key={t}
            className={`gate-btn ${isArmed ? 'armed' : ''}`}
            disabled={remaining <= 0 && !isArmed}
            onClick={() => (isArmed ? disarm() : armGate(t))}
          >
            <span>{t}</span>
            <span className="gate-count">{unlimited ? '∞' : `${remaining} left`}</span>
          </button>
        );
      })}
    </div>
  );
}
