import { useEffect } from 'react';
import FilePicker from './components/FilePicker.jsx';
import Profile from './components/Profile.jsx';
import Welcome from './components/Welcome.jsx';
import { plural } from './format.js';
import { useProfile } from './useProfile.js';

export default function App() {
  const { starting, profile, record, others, news, changes, busy, error, open, show, remove, saveBackup } = useProfile();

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
          <FilePicker className="button" onFiles={open} disabled={busy}>
            {busy ? 'Reading…' : 'Open another save'}
          </FilePicker>
        )}
      </header>
      <main>
        {profile && error && (
          <p role="alert" className="error">
            {error}
          </p>
        )}
        {profile ? (
          <Profile key={changes} profile={profile} news={describeNews(news, profile)} />
        ) : (
          <Welcome busy={busy} error={error} onFiles={open} />
        )}
      </main>
      <footer>
        {profile && (
          <Keeping
            profile={profile}
            isKept={record.id !== undefined}
            others={others}
            onBackup={saveBackup}
            onRemove={remove}
            onShow={show}
          />
        )}
        <p>
          Made by a fan. Not affiliated with or endorsed by FromSoftware or Bandai Namco. Names and artwork from ELDEN
          RING NIGHTREIGN belong to them.
        </p>
      </footer>
    </>
  );
}

function describeNews(news, { recorded }) {
  if (!news || (news.isNew && news.files === 1)) return null;
  const total = `${plural(recorded.runs, 'expedition')} kept here now.`;
  if (news.isNew) return `Put ${news.files} saves together. ${total}`;
  return news.added > 0 ? `Added ${plural(news.added, 'expedition')}. ${total}` : 'Nothing new in that save.';
}

/** What this browser holds, and the ways to copy, remove or switch it. */
function Keeping({ profile, isKept, others, onBackup, onRemove, onShow }) {
  const kept = plural(profile.recorded.runs, 'expedition');
  const confirmAndRemove = () => {
    const question = `Remove ${profile.name} and ${kept} from this browser? The game itself only remembers the last 100, so save a backup first if you may want them back.`;
    if (!isKept || window.confirm(question)) onRemove();
  };
  return (
    <>
      <p>
        {isKept
          ? `${kept} kept in this browser and nowhere else. Browsers can lose what they store, so save a backup now and then: a file you can open here like a save. It holds your companions’ names too.`
          : 'This browser would not store your expeditions. Save a backup to open here next time.'}
      </p>
      <p className="buttons">
        <button type="button" className="button" onClick={onBackup}>
          Save a backup
        </button>
        <button type="button" className="link" onClick={confirmAndRemove}>
          {isKept ? 'Remove from this browser' : 'Close this profile'}
        </button>
      </p>
      {others.length > 0 && (
        <p>
          Also kept here:{' '}
          {others.map(({ id, name }) => (
            <button key={id} type="button" className="link" onClick={() => onShow(id)}>
              {name}
            </button>
          ))}
        </p>
      )}
    </>
  );
}
