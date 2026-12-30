/**
 * The code box.
 *
 * One dialog, shared by the front door and the board, because the moment it
 * is needed is the same in both: somebody is about to change something the
 * other machines will see. Scoring never comes here — that is this app's one
 * real line, and it is drawn in api.js.
 *
 * `unlock()` resolves true once the code is accepted, false if they closed
 * the box. Errors are shown inside it rather than thrown at the caller: the
 * only sensible response to a wrong code is to type another one, and the
 * place to do that is already open and in front of them.
 */
import * as net from './api.js';

const $ = (id) => document.getElementById(id);

let pending = null;

/** Ask for the code; resolve true if it was accepted. */
export function unlock() {
  // Already open — whoever asked second waits on the same answer rather than
  // racing a second dialog onto the screen.
  if (pending) return pending.promise;

  const sheet = $('gateSheet');
  const input = $('gateCode');
  const error = $('gateError');

  error.hidden = true;
  input.value = '';
  setBusy(false);
  sheet.showModal();
  input.focus();

  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  pending = { promise, resolve, sheet };
  return promise;
}

function setBusy(on) {
  $('gateGo').disabled = on;
  $('gateCode').disabled = on;
  $('gateGo').textContent = on ? 'กำลังตรวจ…' : 'ปลดล็อก';
}

function settle(ok) {
  const p = pending;
  if (!p) return;
  pending = null;
  p.sheet.close();
  p.resolve(ok);
}

async function submit() {
  const code = $('gateCode').value.trim();
  if (!code) return;
  const error = $('gateError');
  error.hidden = true;
  setBusy(true);
  try {
    await net.login(code);
    settle(true);
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    setBusy(false);
    // Clear and keep the caret here: the next thing they do is type it again,
    // and a box still holding the wrong code makes them delete it first.
    $('gateCode').value = '';
    $('gateCode').focus();
  }
}

/** Wire the dialog once, at boot. Both entry points share it. */
export function startGate() {
  const sheet = $('gateSheet');

  $('gateForm').addEventListener('submit', (e) => {
    e.preventDefault();
    submit();
  });
  $('gateCancel').addEventListener('click', () => settle(false));

  // Escape and the backdrop close a <dialog> without telling anybody, so the
  // waiting caller would hang forever. Catch it where the browser reports it.
  sheet.addEventListener('close', () => settle(false));
}
