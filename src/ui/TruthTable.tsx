import { useMemo, useState } from 'react';
import { useGame } from '../state/store';
import { verify } from '../sim/verify';

/**
 * The truth-table debug panel. Computed live from the circuit, so it updates as
 * the player wires. Tapping a row loads that input combination onto the board —
 * the heart of the debug loop.
 */
export function TruthTable() {
  const [open, setOpen] = useState(true);
  const circuit = useGame((s) => s.circuit);
  const level = useGame((s) => s.level);
  const activeInputs = useGame((s) => s.activeInputs);
  const loadTestInputs = useGame((s) => s.loadTestInputs);

  const result = useMemo(() => verify(circuit, level), [circuit, level]);
  if (!level) return null;

  const inputIds = level.inputs.map((t) => t.id);
  const outputIds = level.outputs.map((t) => t.id);
  const passCount = result.rows.filter((r) => r.pass).length;
  const rowIsActive = (inputs: Record<string, boolean>) =>
    inputIds.every((id) => !!activeInputs[id] === !!inputs[id]);
  // Header shows the friendly label (matching the board), keyed by id for data.
  const header = (t: { id: string; label: string }) => (
    <th key={t.id} title={t.id}>
      {t.label.toUpperCase()}
    </th>
  );

  return (
    <aside className={`truth ${open ? '' : 'collapsed'}`}>
      <button className="truth-head" onClick={() => setOpen((o) => !o)}>
        <span>Tests</span>
        <span className={result.pass ? 'ok' : 'bad'}>
          {result.pass ? 'All pass' : `${passCount}/${result.rows.length}`}
        </span>
      </button>
      {open && (
        <div className="truth-body">
          {!result.valid && result.validationErrors[0] && (
            <div className="truth-note">{result.validationErrors[0].message}</div>
          )}
          <div className="truth-scroll">
          <table>
            <thead>
              <tr>
                {level.inputs.map(header)}
                <th className="sep">→</th>
                {level.outputs.map(header)}
                <th />
              </tr>
            </thead>
            <tbody>
              {result.rows.map((row, i) => (
                <tr
                  key={i}
                  className={`${row.pass ? 'pass' : 'fail'} ${rowIsActive(row.inputs) ? 'active' : ''}`}
                  onClick={() => loadTestInputs(row.inputs)}
                >
                  {inputIds.map((id) => (
                    <td key={id}>{row.inputs[id] ? 1 : 0}</td>
                  ))}
                  <td className="sep" />
                  {outputIds.map((id) => {
                    const ok = row.actual[id] === row.expected[id];
                    return (
                      <td key={id} className={ok ? '' : 'wrong'}>
                        {row.expected[id] ? 1 : 0}
                      </td>
                    );
                  })}
                  <td className="mark">{row.pass ? '✓' : '✗'}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          <div className="truth-hint">Tap a row to load it onto the board</div>
        </div>
      )}
    </aside>
  );
}
