/**
 * Shortcuts are bound to physical key positions, not characters: an operator
 * running a Thai keyboard layout still gets Q W E R T where the caps say so.
 * KEYS is what we print on the card, CODES is what we listen for.
 */
export const KEYS = {
  a: ['Q', 'W', 'E', 'R', 'T'],
  b: ['U', 'I', 'O', 'P', '['],
  solo: ['Q', 'W', 'E', 'R', 'T', 'U', 'I', 'O'],
};

export const CODES = {
  a: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT'],
  b: ['KeyU', 'KeyI', 'KeyO', 'KeyP', 'BracketLeft'],
  solo: ['KeyQ', 'KeyW', 'KeyE', 'KeyR', 'KeyT', 'KeyU', 'KeyI', 'KeyO'],
};

/** Which slot, if any, this keypress is asking for. */
export function slotFor(event, roster) {
  const codes = CODES[roster] || [];
  if (event.code) return codes.indexOf(event.code);
  // A browser with no KeyboardEvent.code: fall back to the printed letter.
  const keys = KEYS[roster] || [];
  return keys.indexOf(String(event.key || '').toUpperCase());
}
