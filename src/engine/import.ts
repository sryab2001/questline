// Reading a study-plan file (the "questline-quests" format the Prep Map generator
// writes): each quest becomes a Topics item, each chapter a section, each task a topic.
import { safeLink } from './topics';

export interface PlanTopic {
  title: string;
  link: string;
}

export interface PlanSection {
  title: string;
  topics: PlanTopic[];
}

export interface PlanSubject {
  id: string;
  name: string;
  wave: number;
  summary: string;
  sections: PlanSection[];
}

export interface StudyPlan {
  name: string;
  subjects: PlanSubject[];
}

const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export function parseStudyPlan(text: string): { plan: StudyPlan } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: "The file isn't valid JSON." };
  }
  const r = raw as { format?: unknown; name?: unknown; quests?: unknown };
  if (!r || typeof r !== 'object' || r.format !== 'questline-quests' || !Array.isArray(r.quests)) {
    return { error: 'This is not a Questline study plan (format "questline-quests").' };
  }
  const subjects: PlanSubject[] = [];
  for (const [i, q] of (r.quests as Record<string, unknown>[]).slice(0, 100).entries()) {
    if (!q || typeof q !== 'object') continue;
    const name = str(q.name, 200);
    if (!name) continue;
    const sections: PlanSection[] = [];
    for (const ch of Array.isArray(q.chapters) ? (q.chapters as Record<string, unknown>[]).slice(0, 50) : []) {
      if (!ch || typeof ch !== 'object') continue;
      const topics = (Array.isArray(ch.tasks) ? (ch.tasks as Record<string, unknown>[]) : [])
        .slice(0, 200)
        .map((t) => ({ title: str(t?.title, 300), link: safeLink(t?.link) }))
        .filter((t) => t.title);
      if (!topics.length) continue;
      const title = str(ch.title, 160) || `Part ${sections.length + 1}`;
      sections.push({ title: ch.optional ? `${title} (optional)` : title, topics });
    }
    if (!sections.length) continue;
    subjects.push({
      id: str(q.id, 100) || `subject-${i}`,
      name,
      wave: typeof q.wave === 'number' && q.wave > 0 ? Math.round(q.wave) : 1,
      summary: str(q.summary, 1000),
      sections,
    });
  }
  if (!subjects.length) return { error: 'The file has no subjects with topics in it.' };
  return { plan: { name: str(r.name, 200) || 'Study plan', subjects } };
}
