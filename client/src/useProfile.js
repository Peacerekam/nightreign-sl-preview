import { readProfile, SaveFormatError } from '@nightreign-hub/save-reader';
import { useEffect, useState } from 'react';
import { forgetSave, keepSave, loadSave } from './savedGame.js';

const EMPTY = { starting: false, busy: false, error: null, profile: null, modifiedAt: null, kept: false, changes: 0 };

/** The opened save's profile, and what can be done with it. Everything happens in this browser. */
export function useProfile() {
  const [state, setState] = useState({ ...EMPTY, starting: true });
  const update = (changes) => setState((current) => ({ ...current, ...changes }));

  // Pick up where the last visit left off.
  useEffect(() => {
    let stale = false;
    (async () => {
      const saved = await loadSave().catch(() => null); // No storage is the same as nothing stored.
      const next = { starting: false };
      if (saved) {
        try {
          Object.assign(next, { profile: await readProfile(saved.bytes), modifiedAt: saved.modifiedAt, kept: true });
        } catch (error) {
          next.error = describe(error);
        }
      }
      if (!stale) update(next);
    })();
    return () => {
      stale = true;
    };
  }, []);

  async function open(file) {
    if (!file) return;
    update({ busy: true, error: null });
    try {
      const bytes = await file.arrayBuffer();
      const profile = await readProfile(bytes);
      const modifiedAt = file.lastModified;
      // Private windows and full disks can refuse. The profile is still worth showing.
      const kept = await keepSave({ bytes, modifiedAt }).then(() => true, () => false);
      // Counting the changes tells the page to start afresh, even when the same file is opened twice.
      setState(({ changes }) => ({ ...EMPTY, profile, modifiedAt, kept, changes: changes + 1 }));
      window.scrollTo(0, 0);
    } catch (error) {
      update({ busy: false, error: describe(error) });
    }
  }

  async function forget() {
    try {
      await forgetSave();
    } catch {
      // An older save may still be in there, but with storage that does not work there is nothing more to try.
      if (state.kept) return update({ error: 'This browser would not remove the save. Clearing the site’s data in its settings will.' });
    }
    return setState(({ changes }) => ({ ...EMPTY, changes: changes + 1 }));
  }

  return { ...state, open, forget };
}

function describe(error) {
  if (error instanceof SaveFormatError) return error.message;
  console.error(error);
  return 'Something went wrong while reading that file.';
}
