import FilePicker from './components/FilePicker.jsx';
import Profile from './components/Profile.jsx';
import Welcome from './components/Welcome.jsx';
import { localDate } from './format.js';
import { useProfile } from './useProfile.js';

export default function App() {
  const { starting, profile, modifiedAt, kept, busy, error, open, forget } = useProfile();
  // Usually over in a blink. Showing the welcome page meanwhile would only make it flash by.
  if (starting) return null;

  return (
    <>
      <header className="topbar">
        <span className="brand">Nightreign Hub</span>
        {profile && (
          <div className="save-controls">
            <span className="muted">
              Save from {localDate(modifiedAt)}
              {!kept && ', not kept: this browser would not store it'}
            </span>
            <FilePicker className="button" onFile={open} disabled={busy}>
              {busy ? 'Reading…' : 'Open a newer save'}
            </FilePicker>
            <button type="button" className="button" onClick={forget}>
              Remove from browser
            </button>
          </div>
        )}
      </header>
      <main>
        {profile && error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {profile ? <Profile profile={profile} /> : <Welcome busy={busy} error={error} onFile={open} />}
      </main>
      <footer>
        Made by a fan. Not affiliated with or endorsed by FromSoftware or Bandai Namco. Names and artwork from ELDEN
        RING NIGHTREIGN belong to them.
      </footer>
    </>
  );
}
