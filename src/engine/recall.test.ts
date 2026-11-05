import { describe, expect, it } from 'vitest';

import { firstDue, NEW_CARD, previewIntervals, retention, review } from './recall';

const T = '2026-11-05';

describe('Recall deck scheduling', () => {
  it('spaces a card out as it keeps being remembered: 1, 3, then x ease', () => {
    let c = review(NEW_CARD, 'good', T);
    expect(c).toMatchObject({ interval: 1, reps: 1, due: '2026-11-06' });
    c = review(c, 'good', T);
    expect(c.interval).toBe(3);
    c = review(c, 'good', T);
    expect(c.interval).toBe(8);
    c = review(c, 'good', T);
    expect(c.interval).toBe(20);
  });

  it('brings a forgotten card back tomorrow and makes it come round more often', () => {
    let c = review(review(review(NEW_CARD, 'good', T), 'good', T), 'good', T);
    c = review(c, 'again', T);
    expect(c).toMatchObject({ interval: 1, reps: 0, lapses: 1, ease: 2.3, due: '2026-11-06' });
    c = review(review(review(c, 'good', T), 'good', T), 'good', T);
    expect(c.interval).toBe(7);
  });

  it('stretches easy cards and never goes below the minimum ease', () => {
    expect(review(NEW_CARD, 'easy', T).interval).toBe(3);
    let c = { ...NEW_CARD };
    for (let i = 0; i < 10; i++) c = review(c, 'again', T);
    expect(c.ease).toBe(1.3);
    expect(previewIntervals(review(review(NEW_CARD, 'good', T), 'good', T), T)).toEqual({ again: 1, hard: 4, good: 8, easy: 10 });
  });

  it('waits a few days before the first re-solve of a built problem', () => {
    expect(firstDue('explain', T)).toBe('2026-11-06');
    expect(firstDue('resolve', T)).toBe('2026-11-08');
  });

  it('measures retention only on reviews at 7+ day intervals', () => {
    const r = (group: string, rating: 'again' | 'good', interval: number) => ({ day: T, group, rating, interval });
    const reviews = [
      ...Array.from({ length: 8 }, (_, i) => r('Backend', i < 7 ? 'good' : 'again', 8)),
      ...Array.from({ length: 6 }, (_, i) => r('System Design', i < 3 ? 'good' : 'again', 10)),
      ...Array.from({ length: 9 }, () => r('Python', 'again', 1)),
    ];
    expect(retention(reviews)).toEqual([
      { group: 'System Design', rate: 0.5, reviews: 6 },
      { group: 'Backend', rate: 0.875, reviews: 8 },
    ]);
  });
});
