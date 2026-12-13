// Learning items: topics grouped into sections, marked learned, and (optionally)
// due for review some days later.

export interface Topic {
  id: string;
  itemId: string;
  section: string;
  title: string;
  link: string;
  note: string;
  doneAt: number | null;
  reviewedAt: number | null;
  sortOrder: number;
}

const DAY = 86_400_000;

/** Learned, review switched on, and the review interval has passed since it was learned or last reviewed. */
export function dueForReview(t: Topic, reviewAfterDays: number, now: number): boolean {
  if (!t.doneAt || reviewAfterDays <= 0) return false;
  return (t.reviewedAt ?? t.doneAt) + reviewAfterDays * DAY <= now;
}

export interface TopicStats {
  total: number;
  done: number;
  toReview: number;
  /** Topics learned per week over the last 4 weeks. */
  perWeek: number;
  /** Estimated finish at that pace (epoch ms), or null. */
  finishAt: number | null;
  sections: { name: string; topics: Topic[]; done: number }[];
}

export function topicStats(topics: Topic[], reviewAfterDays: number, now: number): TopicStats {
  const sorted = [...topics].sort((a, b) => a.sortOrder - b.sortOrder);
  const done = sorted.filter((t) => t.doneAt).length;
  const recent = sorted.filter((t) => t.doneAt && t.doneAt > now - 28 * DAY).length;
  const perWeek = Math.round((recent / 4) * 10) / 10;
  const left = sorted.length - done;
  const sections: TopicStats['sections'] = [];
  for (const t of sorted) {
    let s = sections.find((x) => x.name === t.section);
    if (!s) sections.push((s = { name: t.section, topics: [], done: 0 }));
    s.topics.push(t);
    if (t.doneAt) s.done += 1;
  }
  return {
    total: sorted.length,
    done,
    toReview: sorted.filter((t) => dueForReview(t, reviewAfterDays, now)).length,
    perWeek,
    finishAt: left > 0 && perWeek > 0 ? now + (left / perWeek) * 7 * DAY : null,
    sections,
  };
}

/** Only web links open from a topic. */
export const safeLink = (s: unknown): string => (typeof s === 'string' && /^https?:\/\/\S+$/i.test(s.trim()) ? s.trim() : '');

