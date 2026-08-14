import { useGame } from '../state/store';

/**
 * Editor side panel (replaces the tests panel while authoring). The author
 * builds a circuit on the board; naming it and pressing Publish derives its
 * truth table and mints a share code.
 */
export function EditorPanel() {
  const title = useGame((s) => s.editorTitle);
  const setTitle = useGame((s) => s.setEditorTitle);
  const publish = useGame((s) => s.publish);

  return (
    <aside className="editor-panel">
      <div className="editor-head">Editor</div>
      <div className="editor-body">
        <p className="editor-lead">
          Build any combinational circuit. Its behaviour <em>is</em> the puzzle — publish to get a
          shareable code others can solve.
        </p>
        <label className="editor-field">
          <span>Puzzle name</span>
          <input
            type="text"
            value={title}
            maxLength={40}
            placeholder="e.g. Two-way switch"
            onChange={(e) => setTitle(e.target.value)}
          />
        </label>
        <button className="btn primary editor-publish" onClick={publish}>
          Publish → share code
        </button>
        <p className="editor-hint">Tap an input to flip it and watch the outputs while you build.</p>
      </div>
    </aside>
  );
}
