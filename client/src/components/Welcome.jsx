import { useState } from 'react';
import FilePicker from './FilePicker.jsx';

const SAVE_FOLDER = '%APPDATA%\\Nightreign';

export default function Welcome({ busy, error, onFiles, onDemo }) {
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  async function copyFolder() {
    try {
      await navigator.clipboard.writeText(SAVE_FOLDER);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="welcome">
      <h1 tabIndex={-1}>See your expeditions laid out</h1>
      <p className="lead">
        Open your Nightreign save to see your Deep of Night rating, how you fare against each Nightlord, and the route
        and timeline of your last 100 expeditions.
      </p>

      <p className="touch-only notice">
        On a phone? Your save is on the PC you play on, so open this page there. A profile stays in the browser that
        opened it.
      </p>

      <FilePicker
        className={`dropzone${dragging ? ' is-dragging' : ''}`}
        onFiles={onFiles}
        disabled={Boolean(busy)}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          if (!busy) onFiles([...event.dataTransfer.files]);
        }}
      >
        <strong>{busy === 'save' ? 'Reading your save…' : 'Choose NR0000.sl2'}</strong>
        <span className="mouse-only">or drop it here</span>
      </FilePicker>

      <p className="demo-offer">
        No save on this device?
        <button type="button" className="button" onClick={onDemo} disabled={Boolean(busy)}>
          {busy === 'demo' ? 'Opening the demo…' : 'Try the demo'}
        </button>
      </p>

      <p role="alert" className="error">
        {error}
      </p>

      <p className="hint">
        On PC the save is in a numbered folder inside <code>{SAVE_FOLDER}</code>{' '}
        <button type="button" className="link mouse-only" onClick={copyFolder}>
          {copied ? 'Copied' : 'Copy path'}
        </button>
      </p>
      <p className="hint">
        The game forgets all but your last 100 expeditions. This page keeps every one it has seen, so open your save
        here now and then. Have older copies of it? Choose them all at once.
      </p>
      <p className="hint">
        Nothing leaves this device. Your browser reads the save without changing it, and you can remove what it keeps
        whenever you like.
      </p>
    </section>
  );
}
