import { useMemo } from 'react';
import { useGame } from '../state/store';
import { verify } from '../sim/verify';
import { testTicks } from '../sim/types';

/**
 * Timing-diagram debug panel for sequential levels — the counterpart to the
 * truth table. Shows each signal's waveform tick by tick: inputs, then outputs
 * with the circuit's actual value, mismatched ticks flagged red. Tapping a tick
 * column loads that moment onto the board (state accrued up to it), and a test
 * selector switches timelines. This is the sequential debug loop.
 */
export function TimingDiagram() {
  const level = useGame((s) => s.level);
  const circuit = useGame((s) => s.circuit);
  const activeTest = useGame((s) => s.activeTest);
  const seqTick = useGame((s) => s.seqTick);
  const loadTick = useGame((s) => s.loadTick);

  const result = useMemo(() => verify(circuit, level), [circuit, level]);
  if (!level) return null;

  const row = result.rows[activeTest];
  const ticks = row ? row.ticks : testTicks(level.tests[activeTest]).map(() => null);
  const cols = ticks.length;

  const cell = (high: boolean, opts: { wrong?: boolean; active: boolean; onClick?: () => void }) => (
    <td
      className={`wv ${high ? 'hi' : 'lo'} ${opts.wrong ? 'wrong' : ''} ${opts.active ? 'active' : ''}`}
      onClick={opts.onClick}
    >
      <span>{high ? 1 : 0}</span>
    </td>
  );

  return (
    <aside className="timing">
      <div className="timing-head">
        <span>Timeline</span>
        <span className={result.pass ? 'ok' : 'bad'}>{result.pass ? 'All pass' : 'Failing'}</span>
      </div>

      {level.tests.length > 1 && (
        <div className="timing-tests">
          {level.tests.map((_, i) => (
            <button
              key={i}
              className={`tt-tab ${i === activeTest ? 'on' : ''} ${
                result.rows[i]?.pass ? 'pass' : 'fail'
              }`}
              onClick={() => loadTick(i, 0)}
            >
              {i + 1}
            </button>
          ))}
        </div>
      )}

      <div className="timing-body">
        {!result.valid && result.validationErrors[0] && (
          <div className="timing-note">{result.validationErrors[0].message}</div>
        )}
        <div className="timing-scroll">
          <table>
            <thead>
              <tr>
                <th className="sig">tick</th>
                {Array.from({ length: cols }, (_, i) => (
                  <th key={i} className={i === seqTick ? 'active' : ''} onClick={() => loadTick(activeTest, i)}>
                    {i}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {level.inputs.map((inp) => (
                <tr key={`in-${inp.id}`} className="in">
                  <th className="sig">{inp.label}</th>
                  {ticks.map((t, i) =>
                    cell(!!t?.inputs[inp.id], { active: i === seqTick, onClick: () => loadTick(activeTest, i) }),
                  )}
                </tr>
              ))}
              {level.outputs.map((outp) => (
                <tr key={`out-${outp.id}`} className="out">
                  <th className="sig">{outp.label}</th>
                  {ticks.map((t, i) =>
                    cell(!!t?.actual[outp.id], {
                      wrong: !!t && t.actual[outp.id] !== t.expected[outp.id],
                      active: i === seqTick,
                      onClick: () => loadTick(activeTest, i),
                    }),
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="timing-hint">
          Inputs on top, your outputs below. Red = wrong that tick. Tap a tick to inspect it on the board.
        </div>
      </div>
    </aside>
  );
}
