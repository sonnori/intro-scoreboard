/**
 * How long ago, in words.
 *
 * Intl.RelativeTimeFormat exists and is not used, because it says
 * "3 วันที่ผ่านมา" where a person says "3 วันก่อน", and the front door is read
 * at a glance by somebody looking for yesterday's taping.
 */
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

export function ago(ms, now = Date.now()) {
  const gap = now - ms;
  if (!Number.isFinite(gap) || gap < 0) return 'เมื่อสักครู่';
  if (gap < MIN) return 'เมื่อสักครู่';
  if (gap < HOUR) return `${Math.floor(gap / MIN)} นาทีก่อน`;
  if (gap < DAY) return `${Math.floor(gap / HOUR)} ชั่วโมงก่อน`;
  if (gap < 7 * DAY) return `${Math.floor(gap / DAY)} วันก่อน`;
  return new Date(ms).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
}
