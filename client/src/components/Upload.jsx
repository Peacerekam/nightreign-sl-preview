import { useState } from 'react';
import { readSave } from '../api.js';

const SAVE_FOLDER = '%APPDATA%\\Nightreign';

export default function Upload({ onProfile }) {
  const [status, setStatus] = useState({ busy: false, error: null });
  const [dragging, setDragging] = useState(false);
  const [copied, setCopied] = useState(false);

  async function open(file) {
    if (!file || status.busy) return;
    setStatus({ busy: true, error: null });
    try {
      onProfile(await readSave(file));
    } catch (error) {
      setStatus({ busy: false, error: error.message });
    }
  }

  async function copyFolder() {
    try {
      await navigator.clipboard.writeText(SAVE_FOLDER);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="upload">
      <h1>See your expeditions laid out</h1>
      <p className="lead">
        Open your Nightreign save to see your Deep of Night rating, how you fare against each Nightlord, and your last
        100 expeditions.
      </p>

      <label
        className={`dropzone${dragging ? ' is-dragging' : ''}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          open(event.dataTransfer.files[0]);
        }}
      >
        <input
          type="file"
          accept=".sl2,.bak"
          disabled={status.busy}
          onChange={(event) => {
            open(event.target.files[0]);
            event.target.value = ''; // so picking the same file again still fires
          }}
        />
        <strong>{status.busy ? 'Reading your save…' : 'Choose NR0000.sl2'}</strong>
        <span>or drop it here</span>
      </label>

      <p role="alert" className="error">
        {status.error}
      </p>

      <p className="hint">
        On PC it is in a numbered folder inside <code>{SAVE_FOLDER}</code>{' '}
        <button type="button" className="link" onClick={copyFolder}>
          {copied ? 'Copied' : 'Copy path'}
        </button>
      </p>
      <p className="hint">The file is only read, never changed, and the server does not keep a copy.</p>
    </section>
  );
}
