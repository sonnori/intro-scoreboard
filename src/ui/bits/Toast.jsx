import { useEffect } from 'preact/hooks';
import { notice, say } from '../../state/board.js';
import './Toast.css';

/**
 * One line, bottom of the screen, gone in a few seconds.
 *
 * Deliberately not a queue. During a taping the operator is looking at the
 * board, not at the app, so a stack of messages is a stack nobody reads — the
 * newest replaces the last one and the rest is in the console.
 */
export function Toast() {
  const current = notice.value;

  useEffect(() => {
    if (!current) return undefined;
    const timer = setTimeout(() => say(null), current.tone === 'bad' ? 7000 : 3500);
    return () => clearTimeout(timer);
  }, [current?.at]);

  if (!current) return null;
  return (
    <output class={`toast toast--${current.tone}`} aria-live="polite">
      {current.text}
    </output>
  );
}
