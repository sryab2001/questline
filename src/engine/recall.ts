// Recall deck: spaced repetition for what you study. A light SM-2 (the scheduler
// behind Anki): each successful recall pushes a card further out by its "ease";
// forgetting brings it back tomorrow and makes it come round more often.
import { addDays, type DayKey } from './day';

export type RecallRating = 'again' | 'hard' | 'good' | 'easy';
export type CardKind = 'explain' | 'resolve';

export interface CardSchedule {
  /** Days until the next review after the last one. */
  interval: number;
  ease: number;
  reps: number;
  lapses: number;
  due: DayKey;
}

export const NEW_CARD: Omit<CardSchedule, 'due'> = { interval: 0, ease: 2.5, reps: 0, lapses: 0 };
const MIN_EASE = 1.3;
const MAX_INTERVAL = 365;

/** A card made today is first reviewed tomorrow (explanations) or in 3 days (re-solves). */
export function firstDue(kind: CardKind, today: DayKey): DayKey {
  return addDays(today, kind === 'resolve' ? 3 : 1);
}

/** The schedule after rating a review today. */
export function review(card: Omit<CardSchedule, 'due'>, rating: RecallRating, today: DayKey): CardSchedule {
  let { interval, ease, reps, lapses } = card;
  if (rating === 'again') {
    lapses += 1;
    reps = 0;
    interval = 1;
    ease = Math.max(MIN_EASE, ease - 0.2);
  } else {
    if (rating === 'hard') {
      interval = Math.max(1, Math.round((interval || 1) * 1.2));
      ease = Math.max(MIN_EASE, ease - 0.15);
    } else {
      const base = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease);
      interval = rating === 'easy' ? Math.round(Math.max(base, 2) * 1.3) : base;
      if (rating === 'easy') ease += 0.15;
    }
    reps += 1;
  }
  interval = Math.min(MAX_INTERVAL, interval);
  return { interval, ease: Math.round(ease * 100) / 100, reps, lapses, due: addDays(today, interval) };
}

/** What the next review would be for each rating (shown on the buttons). */
export function previewIntervals(card: Omit<CardSchedule, 'due'>, today: DayKey): Record<RecallRating, number> {
  return {
    again: review(card, 'again', today).interval,
    hard: review(card, 'hard', today).interval,
    good: review(card, 'good', today).interval,
    easy: review(card, 'easy', today).interval,
  };
}

export function isDue(card: { due: DayKey }, today: DayKey) {
  return card.due <= today;
}

export interface RecallReview {
  day: DayKey;
  /** Main Quest (or other group) the card belongs to. */
  group: string;
  rating: RecallRating;
  /** Interval the card had when reviewed: a pass at 7+ days is real retention. */
  interval: number;
}

/** Retention per group: share of reviews at an interval of 7+ days that weren't "again". */
export function retention(reviews: RecallReview[], minReviews = 5) {
  const by = new Map<string, { passed: number; total: number }>();
  for (const r of reviews) {
    if (r.interval < 7) continue;
    const e = by.get(r.group) ?? { passed: 0, total: 0 };
    e.total += 1;
    if (r.rating !== 'again') e.passed += 1;
    by.set(r.group, e);
  }
  return [...by.entries()]
    .filter(([, e]) => e.total >= minReviews)
    .map(([group, e]) => ({ group, rate: e.passed / e.total, reviews: e.total }))
    .sort((a, b) => a.rate - b.rate);
}
