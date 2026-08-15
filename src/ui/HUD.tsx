import { useEffect } from 'react';
import { useGame } from '../state/store';
import { isGate } from '../sim/circuit';

/** "level-06" -> "Level 6" for the HUD eyebrow; special-cases the editor modes. */
function levelEyebrow(id: string): string {
  if (id === 'sandbox') return 'Free build';
  if (id === 'editor') return 'Editor';
  if (id === 'custom') return 'Shared puzzle';
  if (id === 'daily') return 'Daily puzzle';
  const n = parseInt(id.replace(/\D/g, ''), 10);
  return Number.isNaN(n) ? id : `Level ${n}`;
}

export function HUD() {
  const level = useGame((s) => s.level);
  const selection = useGame((s) => s.selection);
  const circuit = useGame((s) => s.circuit);
  const message = useGame((s) => s.message);
  const hintVisible = useGame((s) => s.hintVisible);
  const deleteSelected = useGame((s) => s.deleteSelected);
  const duplicateSelected = useGame((s) => s.duplicateSelected);
  const fitToView = useGame((s) => s.fitToView);
  const setMessage = useGame((s) => s.setMessage);
  const useHint = useGame((s) => s.useHint);
  const goToMenu = useGame((s) => s.goToMenu);
  const muted = useGame((s) => s.muted);
  const toggleMute = useGame((s) => s.toggleMute);
  const canUndo = useGame((s) => s.past.length > 0);
  const canRedo = useGame((s) => s.future.length > 0);
  const undo = useGame((s) => s.undo);
  const redo = useGame((s) => s.redo);

  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => setMessage(null), 1800);
    return () => clearTimeout(t);
  }, [message, setMessage]);

  if (!level) return null;

  const gateSelected =
    selection?.kind === 'node' && !!circuit.nodes[selection.id] && isGate(circuit.nodes[selection.id].kind);
  const deletable = selection?.kind === 'wire' || gateSelected;

  return (
    <>
      <div className="hud-top">
        <div className="hud-left">
          <button className="btn ghost" onClick={goToMenu} title="Back to levels">
            ‹ Levels
          </button>
          <div className="level-card">
            <div className="lv">{levelEyebrow(level.id)}</div>
            <h1>{level.title}</h1>
            <p>{level.brief}</p>
            {hintVisible && <p className="hint-text">💡 {level.hint}</p>}
          </div>
        </div>
        <div className="hud-actions">
          <button className="btn ghost icon" onClick={undo} disabled={!canUndo} aria-label="Undo" title="Undo">
            ↶
          </button>
          <button className="btn ghost icon" onClick={redo} disabled={!canRedo} aria-label="Redo" title="Redo">
            ↷
          </button>
          {gateSelected && (
            <button className="btn" onClick={duplicateSelected} title="Duplicate (⌘D)">
              Duplicate
            </button>
          )}
          {deletable && (
            <button className="btn danger" onClick={deleteSelected}>
              Delete
            </button>
          )}
          {!hintVisible && (
            <button className="btn" onClick={useHint}>
              Hint
            </button>
          )}
          <button className="btn" onClick={fitToView}>
            Fit
          </button>
          <button
            className="btn ghost icon"
            onClick={toggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
            title={muted ? 'Sound off' : 'Sound on'}
          >
            {muted ? '🔇' : '🔊'}
          </button>
        </div>
      </div>
      {message && <div className="toast">{message}</div>}
      <div className="hint">Tap a port then a target to wire · tap an input to flip it · drag to pan · long-press to delete</div>
    </>
  );
}
