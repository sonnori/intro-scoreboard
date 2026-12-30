/**
 * Hand a file to the browser.
 *
 * An object URL rather than a data URL: a taping's log can run to a few
 * hundred kilobytes of CSV, and Safari refuses data URLs past a limit it does
 * not announce. Revoked on the next tick — not immediately, because Firefox
 * cancels a download whose URL vanished in the same frame as the click.
 */
export function download(filename, text, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

/** A filename a filesystem will accept, from whatever somebody typed. */
export function safeName(parts, extension) {
  const stem = parts
    .filter(Boolean)
    .join(' — ')
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim();
  return `${stem || 'scoreboard'}.${extension}`;
}
