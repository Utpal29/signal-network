import { useGame } from '../state/store';
import { GATE_ARITY, GateType } from '../sim/types';
import { applyGate } from '../sim/evaluate';

/**
 * Field manual: how to play, the controls, and a gate reference. The gate truth
 * tables are generated from the real sim (applyGate), so they can never drift
 * from what the game actually computes.
 */

const GATE_BLURB: Record<GateType, string> = {
  NOT: 'Inverts its input. On becomes off; off becomes on.',
  AND: 'On only when every input is on.',
  OR: 'On when at least one input is on.',
  NAND: 'On unless every input is on — an AND, then inverted. On its own it can build any other gate.',
};

/** All input combinations for an arity, as arrays of booleans. */
function combos(arity: number): boolean[][] {
  const rows: boolean[][] = [];
  for (let i = 0; i < 1 << arity; i += 1) {
    rows.push(Array.from({ length: arity }, (_, b) => Boolean((i >> (arity - 1 - b)) & 1)));
  }
  return rows;
}

function GateCard({ type }: { type: GateType }) {
  const arity = GATE_ARITY[type];
  const headers = arity === 1 ? ['A'] : ['A', 'B'];
  return (
    <div className="gate-card">
      <div className="gate-card-head">
        <span className="gc-name">{type}</span>
        <p className="gc-blurb">{GATE_BLURB[type]}</p>
      </div>
      <table className="gc-table">
        <thead>
          <tr>
            {headers.map((h) => (
              <th key={h}>{h}</th>
            ))}
            <th className="sep">→</th>
            <th>OUT</th>
          </tr>
        </thead>
        <tbody>
          {combos(arity).map((inputs, i) => (
            <tr key={i}>
              {inputs.map((v, k) => (
                <td key={k}>{v ? 1 : 0}</td>
              ))}
              <td className="sep" />
              <td className={applyGate(type, inputs) ? 'on' : ''}>{applyGate(type, inputs) ? 1 : 0}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const CONTROLS: [string, string][] = [
  ['Place a gate', 'Tap a gate in the palette to arm it, then tap the board.'],
  ['Wire it up', 'Tap an output port, then tap an input port. No dragging.'],
  ['Flip an input', 'Tap an input terminal to toggle it on/off.'],
  ['Move around', 'Drag to pan · pinch or scroll to zoom · double-tap to fit.'],
  ['Delete', 'Select a gate or wire and press Delete, or long-press it.'],
  ['Run', 'Press Run to send pulses. Skip jumps to the result.'],
  ['Keyboard', 'R run · Space step · Del delete · ⌘D duplicate · ⌘Z undo · Esc cancel · F fit.'],
];

const GATES: GateType[] = ['NOT', 'AND', 'OR', 'NAND'];

export function Manual() {
  const goToTitle = useGame((s) => s.goToTitle);
  const goToMenu = useGame((s) => s.goToMenu);

  return (
    <div className="manual">
      <header className="manual-top">
        <button className="btn ghost" onClick={goToTitle}>
          ‹ Back
        </button>
        <h1>Field manual</h1>
        <button className="btn" onClick={goToMenu}>
          Systems →
        </button>
      </header>

      <div className="manual-body">
        <section className="manual-sec">
          <h2>How it works</h2>
          <p className="manual-lead">
            Each system gives you inputs, a required output, and a box of logic gates. Wire a circuit
            that produces the right output for <em>every</em> test, then Run it. Clear all the tests to
            bring the system online.
          </p>
        </section>

        <section className="manual-sec">
          <h2>Controls</h2>
          <dl className="ctrl-list">
            {CONTROLS.map(([k, v]) => (
              <div className="ctrl" key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="manual-sec">
          <h2>Gates</h2>
          <p className="manual-lead">
            Read the tables left to right: inputs, then the output the gate produces. Gates arrive one
            at a time across the campaign.
          </p>
          <div className="gate-grid">
            {GATES.map((g) => (
              <GateCard key={g} type={g} />
            ))}
          </div>
        </section>

        <section className="manual-sec">
          <h2>Memory &amp; ticks</h2>
          <p className="manual-lead">
            Later systems run over <em>time</em>, measured in ticks. Most parts settle instantly each
            tick, but the <b>DFF</b> (flip-flop) is different: its output is whatever its input was on
            the <em>previous</em> tick. That one-tick memory is what lets a circuit count, remember, and
            react to a sequence.
          </p>
          <p className="manual-lead">
            Because a DFF&rsquo;s output comes from stored state, you can wire its output back into its
            own logic — a <b>feedback loop</b> that would be illegal with gates alone. On these systems
            the tests become a <b>timeline</b>: press Run to play it out tick by tick, and tap any tick
            to inspect that moment on the board.
          </p>
        </section>

        <section className="manual-sec">
          <h2>Scoring</h2>
          <ul className="score-list">
            <li>
              <span className="stars"><span className="star on">★</span></span>
              Solve the system — any working circuit.
            </li>
            <li>
              <span className="stars"><span className="star on">★</span><span className="star on">★</span></span>
              Meet par — use no more gates than the target.
            </li>
            <li>
              <span className="stars"><span className="star on">★</span><span className="star on">★</span><span className="star on">★</span></span>
              Beat par — solve it with fewer gates than the target.
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}
