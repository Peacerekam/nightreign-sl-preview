import {
  belongTogether,
  countNewRuns,
  describeHistory,
  mergeHistories,
  packHistory,
  readHistory,
  SaveFormatError,
} from '@nightreign-hub/save-reader';
import { useEffect, useState } from 'react';
import demoUrl from './demo.bin?url';
import { localDate } from './format.js';
import { convertOldSave, forget, keep, loadKept } from './keptHistories.js';

const EMPTY = {
  starting: false,
  /** What is being opened: 'save', 'demo' or nothing. */
  busy: null,
  error: null,
  /** The history on screen, as { id?, openedAt, history, isDemo? }. Without an ID the browser would not store it. */
  record: null,
  profile: null,
  /** Other characters kept in this browser: [{ id, name }]. */
  others: [],
  /** What opening the last files brought: { files, added, isNew }. */
  news: null,
  changes: 0,
};

let start = null; // Kept outside, so that converting an old save cannot run twice at once.

/** The profile on screen, and what can be done with it. Everything happens in this browser. */
export function useProfile() {
  const [state, setState] = useState({ ...EMPTY, starting: true });
  const update = (changes) => setState((current) => ({ ...current, ...changes }));
  /** Counting the changes tells the page to start afresh, even when the same file is opened twice. */
  const replace = (next) => setState(({ changes }) => ({ ...EMPTY, ...next, changes: changes + 1 }));

  // Pick up where the last visit left off.
  useEffect(() => {
    let stale = false;
    start ??= pickUp();
    start.then((next) => !stale && setState({ ...EMPTY, ...next }));
    return () => {
      stale = true;
    };
  }, []);

  async function open(files) {
    if (files.length === 0) return;
    update({ busy: 'save', error: null });
    // Storage may not work at all. Then what is on screen is all there is to add to.
    const kept = await loadKept().catch(() => (state.record && !state.record.isDemo ? [state.record] : []));
    let latest = null;
    const [problems, touched, news] = [[], new Set(), { files: 0, added: 0, isNew: false }];
    for (const file of files) {
      try {
        const history = await readHistory(await file.arrayBuffer());
        latest = kept.find((record) => belongTogether(record.history, history));
        if (latest) {
          news.added += countNewRuns(history, latest.history);
          latest.history = mergeHistories(latest.history, history);
        } else {
          latest = { history };
          kept.push(latest);
          news.isNew = true;
        }
        touched.add(latest);
        news.files += 1;
      } catch (error) {
        problems.push(files.length > 1 ? `${file.name}: ${describe(error)}` : describe(error));
      }
    }
    const shown = latest ?? [...touched].at(-1);
    if (!shown) return update({ busy: null, error: problems.join(' ') });

    try {
      const profile = await describeHistory(shown.history);
      for (const record of touched) {
        record.openedAt = Date.now() + (record === shown ? 1 : 0);
        // Private windows and full disks can refuse. The profile is still worth showing.
        await keep(record).then(({ id }) => (record.id = id), () => (record.id = undefined));
      }
      replace({ record: shown, profile, others: await nameOthers(kept, shown), news, error: problems.join(' ') || null });
      window.scrollTo(0, 0);
    } catch (error) {
      update({ busy: null, error: describe(error) });
    }
  }

  /** Shows the demo without storing it, so it never mixes with the visitor's own expeditions. */
  async function openDemo() {
    update({ busy: 'demo', error: null });
    try {
      const response = await fetch(demoUrl);
      if (!response.ok) throw new Error(`The demo answered ${response.status}`);
      const history = await readHistory(await response.arrayBuffer());
      replace({ record: { history, isDemo: true }, profile: await describeHistory(history) });
      window.scrollTo(0, 0);
    } catch (error) {
      console.error(error);
      update({ busy: null, error: 'The demo did not load. Check your connection and try again.' });
    }
  }

  /** Shows another of the characters kept here. */
  async function show(id) {
    try {
      const kept = await loadKept();
      const record = kept.find((one) => one.id === id);
      if (!record) return;
      const opened = await keep({ ...record, openedAt: Date.now() });
      replace({ record: opened, profile: await describeHistory(opened.history), others: await nameOthers(kept, opened) });
      window.scrollTo(0, 0);
    } catch (error) {
      update({ error: describe(error) });
    }
  }

  async function remove() {
    try {
      if (state.record.id !== undefined) await forget(state.record.id);
    } catch {
      return update({ error: 'This browser would not remove it. Clearing the site’s data in its settings will.' });
    }
    return replace(await pickUp());
  }

  async function saveBackup() {
    try {
      const file = await packHistory(state.record.history);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([file], { type: 'application/gzip' }));
      link.download = `nightreign-expeditions-${localDate(Date.now())}.gz`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    } catch (error) {
      update({ error: describe(error) });
    }
  }

  return { ...state, open, openDemo, show, remove, saveBackup };
}

/** What the last visit left on screen, as far as this browser still has it. */
async function pickUp() {
  let error = null;
  // No storage is the same as nothing stored. A save that no longer reads is worth a word.
  await convertOldSave().catch((problem) => {
    if (problem instanceof SaveFormatError) error = problem.message;
  });
  const kept = await loadKept().catch(() => []);
  const [record] = kept;
  if (!record) return { error };
  try {
    return { record, profile: await describeHistory(record.history), others: await nameOthers(kept, record), error };
  } catch (problem) {
    return { error: describe(problem) };
  }
}

const nameOthers = (kept, shown) =>
  Promise.all(
    kept
      .filter((record) => record.id !== shown.id && record.id !== undefined)
      .map(async ({ id, history }) => ({ id, name: (await describeHistory({ ...history, runs: [] })).name })),
  );

function describe(error) {
  if (error instanceof SaveFormatError) return error.message;
  console.error(error);
  return 'Something went wrong while reading that file.';
}
