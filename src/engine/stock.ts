// Med stock: how many days the units left will last at the item's goal, and when to refill.
import type { Item } from './tracker';

export interface StockInfo {
  left: number;
  /** Units used on an average day at the goal. */
  perDay: number;
  /** Whole days left at that pace (null when the goal uses nothing). */
  daysLeft: number | null;
  low: boolean;
  out: boolean;
}

/** Average scheduled days per week for a daily goal ("daily" or weekdays like "1,3,5"). */
function daysPerWeek(days: string) {
  if (!days || days === 'daily') return 7;
  return new Set(days.split(',').filter((d) => /^[0-6]$/.test(d))).size || 7;
}

export function stockInfo(item: Item): StockInfo | null {
  if (item.kind !== 'count' || item.stock == null) return null;
  const per = item.perCheck ?? 1;
  const perDay = item.period === 'week' ? (item.target * per) / 7 : (item.target * per * daysPerWeek(item.days)) / 7;
  const daysLeft = perDay > 0 ? Math.floor(item.stock / perDay) : null;
  const out = item.stock < per;
  return { left: item.stock, perDay, daysLeft, out, low: out || (daysLeft !== null && daysLeft <= (item.lowDays ?? 5)) };
}

/** "12 left · about 4 days" */
export function stockText(s: StockInfo, unit = 'left'): string {
  const n = Number.isInteger(s.left) ? s.left : Math.round(s.left * 10) / 10;
  if (s.out) return 'Out of stock';
  return `${n} ${unit}${s.daysLeft !== null ? ` · about ${s.daysLeft} day${s.daysLeft === 1 ? '' : 's'}` : ''}`;
}
