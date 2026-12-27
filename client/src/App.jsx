import { useState } from 'react';
import Profile from './components/Profile.jsx';
import Upload from './components/Upload.jsx';

// Lets a page refresh keep the profile. Lives in this tab only and goes when it closes.
// Raise the number whenever the profile's shape changes, so old copies are ignored.
const STORAGE_KEY = 'nightreign-hub.profile.3';

function restoreProfile() {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY));
  } catch {
    return null;
  }
}

function rememberProfile(profile) {
  try {
    if (profile) sessionStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    else sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage can be full or blocked. The profile still shows, it just won't survive a refresh.
  }
}

export default function App() {
  const [profile, setProfile] = useState(restoreProfile);

  const show = (next) => {
    setProfile(next);
    rememberProfile(next);
    window.scrollTo(0, 0);
  };

  return (
    <>
      <header className="topbar">
        <span className="brand">Nightreign Hub</span>
        {profile && (
          <button type="button" className="button" onClick={() => show(null)}>
            Open another save
          </button>
        )}
      </header>
      <main>{profile ? <Profile profile={profile} /> : <Upload onProfile={show} />}</main>
    </>
  );
}
