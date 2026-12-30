/**
 * The code box, as a promise.
 *
 * Callers want to write `if (await unlock()) …` — the question "may I change
 * this?" has one answer and the code of the thing being changed should read
 * as though it got it. So the dialog is a signal the view renders, and this
 * module turns it back into a promise for whoever asked.
 *
 * Asking twice while the box is open returns the SAME promise rather than
 * racing a second dialog onto the screen.
 */
import { signal } from '@preact/signals';
import * as session from '../data/session.js';

export const open = signal(false);
export const busy = signal(false);
export const error = signal('');

let waiting = null;

/** Ask for the code. Resolves true if it was accepted, false if they closed it. */
export function unlock() {
  if (session.api.authed) return Promise.resolve(true);
  if (waiting) return waiting.promise;

  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  waiting = { promise, resolve };

  error.value = '';
  busy.value = false;
  open.value = true;
  return promise;
}

function settle(ok) {
  const pending = waiting;
  waiting = null;
  open.value = false;
  busy.value = false;
  pending?.resolve(ok);
}

/** The dialog was dismissed — Escape, the backdrop, or the close button. */
export const dismiss = () => settle(false);

export async function submit(code) {
  const typed = String(code || '').trim();
  if (!typed) return;
  error.value = '';
  busy.value = true;
  try {
    await session.login(typed);
    settle(true);
  } catch (err) {
    // The only sensible answer to a wrong code is another code, and the box to
    // type it in is already open and in front of them. So the error is shown
    // here rather than thrown at the caller, who is still waiting.
    error.value = err.message;
    busy.value = false;
  }
}
