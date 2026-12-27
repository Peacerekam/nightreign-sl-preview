import { useEffect } from 'react';
import FilePicker from './components/FilePicker.jsx';
import Profile from './components/Profile.jsx';
import Welcome from './components/Welcome.jsx';
import { localDate } from './format.js';
import { useProfile } from './useProfile.js';

export default function App() {
  const { starting, profile, changes, modifiedAt, kept, busy, error, open, forget } = useProfile();

  // The page has become a different one, so let screen readers and the keyboard start at its heading.
  useEffect(() => {
    document.title = profile ? `${profile.name} – Nightreign Hub` : 'Nightreign Hub';
    if (changes > 0) document.querySelector('h1')?.focus();
  }, [changes, profile]);

  // Usually over in a blink. Showing the welcome page meanwhile would only make it flash by.
  if (starting) return null;

  return (
    <>
      <header className="topbar">
        <span className="brand">Nightreign Hub</span>
        {profile && (
          <FilePicker className="button" onFile={open} disabled={busy}>
            {busy ? 'Reading…' : 'Open a newer save'}
          </FilePicker>
        )}
      </header>
      <main>
        {profile && error && (
          <p role="alert" className="error">
            {error} Still showing the save you had open.
          </p>
        )}
        {profile ? (
          <Profile key={changes} profile={profile} savedOn={localDate(modifiedAt)} />
        ) : (
          <Welcome busy={busy} error={error} onFile={open} />
        )}
      </main>
      <footer>
        {profile && (
          <p>
            {kept
              ? 'Your save is kept in this browser and nowhere else, so your profile is here next time. '
              : 'This browser would not store your save, so you will have to open it again next time. '}
            <button
              type="button"
              className="link"
              onClick={() => (!kept || window.confirm('Remove your save from this browser?')) && forget()}
            >
              {kept ? 'Remove it' : 'Close this profile'}
            </button>
          </p>
        )}
        <p>
          Made by a fan. Not affiliated with or endorsed by FromSoftware or Bandai Namco. Names and artwork from ELDEN
          RING NIGHTREIGN belong to them.
        </p>
      </footer>
    </>
  );
}
