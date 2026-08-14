import { useEffect, useState } from 'react';
import { useGame } from '../state/store';
import { Board } from './Board';
import { Palette } from './Palette';
import { HUD } from './HUD';
import { Controls } from './Controls';
import { TruthTable } from './TruthTable';
import { TimingDiagram } from './TimingDiagram';
import { Victory } from './Victory';
import { LevelSelect } from './LevelSelect';
import { Onboarding } from './Onboarding';
import { Title } from './Title';
import { Manual } from './Manual';
import { Stats } from './Stats';
import { Settings } from './Settings';
import { EditorPanel } from './Editor';
import { ShareModal } from './ShareModal';
import { StoryBeat } from './StoryBeat';
import { decodeLevel } from '../levels/share';

/** True when the viewport is taller than it is wide (portrait). */
function usePortrait(): boolean {
  const [portrait, setPortrait] = useState(
    () => typeof window !== 'undefined' && window.innerHeight > window.innerWidth,
  );
  useEffect(() => {
    const update = () => setPortrait(window.innerHeight > window.innerWidth);
    window.addEventListener('resize', update);
    window.addEventListener('orientationchange', update);
    return () => {
      window.removeEventListener('resize', update);
      window.removeEventListener('orientationchange', update);
    };
  }, []);
  return portrait;
}

function RotateScreen() {
  return (
    <div className="rotate">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
        <rect x="3" y="7" width="18" height="10" rx="2" />
        <path d="M7 3.5l-2 2 2 2M17 20.5l2-2-2-2" />
      </svg>
      <strong>Rotate your device</strong>
      <p>Signal Network is designed for landscape. Turn your device sideways to play.</p>
    </div>
  );
}

/** Global keyboard shortcuts, active only while playing a level. */
function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const s = useGame.getState();
      if (s.screen !== 'play') return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      // Undo / redo (⌘/Ctrl+Z, ⌘⇧Z or Ctrl+Y).
      if ((e.metaKey || e.ctrlKey) && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        s.redo();
        return;
      }
      if ((e.metaKey || e.ctrlKey) && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        s.duplicateSelected();
        return;
      }
      switch (e.key) {
        case 'r':
        case 'R':
          if (s.sandbox) s.freeStep();
          else if (!s.running) s.run();
          break;
        case ' ':
          e.preventDefault();
          if (s.sandbox) {
            s.freeStep();
            break;
          }
          if (s.running) break;
          if (s.sequential) s.stepTick();
          else s.run();
          break;
        case 'Delete':
        case 'Backspace':
          s.deleteSelected();
          break;
        case 'Escape':
          if (s.victory) s.dismissVictory();
          else if (s.pendingSource) s.cancelWire();
          else if (s.selection) s.clearSelection();
          break;
        case 'f':
        case 'F':
          s.fitToView();
          break;
        case 'm':
        case 'M':
          s.toggleMute();
          break;
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** Load a shared puzzle from a ?level=CODE URL on first mount, if present. */
function useSharedLevel() {
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get('level');
    if (!code) return;
    const level = decodeLevel(code);
    if (level) useGame.getState().openCustomLevel(level);
    // Clean the URL so a reload doesn't force the puzzle again.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
}

export function App() {
  const portrait = usePortrait();
  const screen = useGame((s) => s.screen);
  const sequential = useGame((s) => s.sequential);
  const sandbox = useGame((s) => s.sandbox);
  const editing = useGame((s) => s.editing);
  useShortcuts();
  useSharedLevel();
  if (portrait) return <RotateScreen />;
  if (screen === 'title') return <Title />;
  if (screen === 'manual') return <Manual />;
  if (screen === 'stats') return <Stats />;
  if (screen === 'settings') return <Settings />;
  if (screen === 'menu') return <LevelSelect />;
  const noPanel = sandbox || editing;
  return (
    <div className="app">
      <Palette />
      <div className="board-wrap">
        <Board />
        <HUD />
        {!editing && <Controls />}
      </div>
      {editing && <EditorPanel />}
      {!noPanel && (sequential ? <TimingDiagram /> : <TruthTable />)}
      <Victory />
      <Onboarding />
      <ShareModal />
      <StoryBeat />
    </div>
  );
}
