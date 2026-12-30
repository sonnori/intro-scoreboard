/**
 * The front door's list.
 *
 * One flat list of boards, which is what it has always been — the difference
 * is that it is now searchable and boards can be put away, so a crew that
 * tapes every week is not scrolling past กกกกก and test from March.
 *
 * Filtering is done here, on the client, over the whole list. Firestore could
 * do it with an index per question, but the list is tens of documents and the
 * snapshot already arrives whole; asking the server would cost a round trip
 * per keystroke to answer something a `filter` answers instantly.
 */
import { computed, signal } from '@preact/signals';

/** Every board, newest first, pushed live by Firestore. */
export const all = signal([]);

/** Still waiting for the first snapshot. */
export const loading = signal(true);

export const term = signal('');
export const showArchived = signal(false);

/** What is on screen, after the search box and the archive switch. */
export const shown = computed(() => {
  const needle = term.value.trim().toLowerCase();
  return all.value.filter((b) => {
    if (b.archived !== showArchived.value) return false;
    if (!needle) return true;
    return `${b.name} ${b.game}`.toLowerCase().includes(needle);
  });
});

export const archivedCount = computed(() => all.value.filter((b) => b.archived).length);
export const liveCount = computed(() => all.value.filter((b) => !b.archived).length);
