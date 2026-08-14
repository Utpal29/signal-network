import { useState } from 'react';
import { useGame } from '../state/store';
import { decodeLevel } from '../levels/share';

/** Modal shown after Publish: the share URL/code, with copy and play actions. */
export function ShareModal() {
  const shareCode = useGame((s) => s.shareCode);
  const closeShare = useGame((s) => s.closeShare);
  const openCustomLevel = useGame((s) => s.openCustomLevel);
  const [copied, setCopied] = useState(false);
  if (!shareCode) return null;

  const url = `${location.origin}${location.pathname}?level=${shareCode}`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  };
  const play = () => {
    const level = decodeLevel(shareCode);
    if (level) openCustomLevel(level);
  };

  return (
    <div className="overlay">
      <div className="share">
        <h2>Puzzle published</h2>
        <p className="share-sub">Anyone who opens this link gets your puzzle to solve.</p>
        <textarea className="share-code" readOnly value={url} rows={3} onFocus={(e) => e.target.select()} />
        <div className="share-actions">
          <button className="btn primary" onClick={copy}>
            {copied ? 'Copied ✓' : 'Copy link'}
          </button>
          <button className="btn" onClick={play}>
            Play it
          </button>
          <button className="btn ghost" onClick={closeShare}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
