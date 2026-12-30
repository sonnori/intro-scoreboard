/** The colours a person can be given, and how they are handed out. */

export const SWATCHES = [
  '#12E3E3',
  '#3B6BFF',
  '#8B5CF6',
  '#FF2E88',
  '#FF4438',
  '#FF8A1F',
  '#FFC53D',
  '#A3E635',
  '#22C55E',
  '#E9EEF9',
];

/** Solo players get a colour by position, so nobody has to pick eight of them. */
export const SOLO_COLORS = [
  '#3B6BFF',
  '#FF4438',
  '#12E3E3',
  '#FFC53D',
  '#A3E635',
  '#FF2E88',
  '#8B5CF6',
  '#FF8A1F',
];

export const soloColor = (i) => SOLO_COLORS[i % SOLO_COLORS.length];

/**
 * A colour for someone joining a solo match.
 *
 * Solo colours belong to the person, not to the slot they stand in, so that
 * reordering the cards doesn't repaint everybody mid-show. Pick the first one
 * nobody is already wearing; once the palette is full they start to repeat,
 * which is still better than handing out a duplicate while a colour is free.
 */
export function freeSoloColor(players) {
  const taken = new Set(players.map((p) => p.color));
  return SOLO_COLORS.find((c) => !taken.has(c)) || soloColor(players.length);
}
