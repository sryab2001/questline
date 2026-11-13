// Quest packs: a file of Main Quests to import (e.g. a personal study plan turned
// into quests). Kept outside the app's code, so personal plans never ship with it.
import { type Chapter, type MainQuestData, type QuestTask, TASK_TYPES, type TaskType } from './main-quests';
import type { TemplateHabit } from './quest-board';
import { type Grade, GRADES, type Stat, STATS } from './rules';

export const PACK_FORMAT = 'questline-quests';

export interface PackQuest {
  id: string;
  name: string;
  /** Suggested order: accept wave 1 first. */
  wave: number;
  summary: string;
  stat: Stat;
  title: string;
  habit: TemplateHabit | null;
  chapters: Chapter[];
}

export interface QuestPack {
  format: typeof PACK_FORMAT;
  version: 1;
  name: string;
  quests: PackQuest[];
}

const str = (x: unknown, max = 500) => (typeof x === 'string' ? x.trim().slice(0, max) : '');

function task(raw: unknown): QuestTask | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Record<string, unknown>;
  const title = str(t.title, 300);
  if (!title) return null;
  const type: TaskType = TASK_TYPES.includes(t.type as TaskType) ? (t.type as TaskType) : 'learn';
  const grade: Grade = GRADES.includes(t.grade as Grade) ? (t.grade as Grade) : 'D';
  const target = typeof t.target === 'number' && t.target > 1 ? Math.min(999, Math.round(t.target)) : null;
  const criteria = Array.isArray(t.criteria) ? t.criteria.map((c) => str(c, 300)).filter(Boolean).slice(0, 30) : [];
  return {
    title,
    type,
    grade,
    ...(t.boss ? { boss: true } : {}),
    target,
    count: 0,
    doneDay: null,
    ...(criteria.length ? { criteria } : {}),
    // Web links only: a quest file must not open other apps or schemes.
    ...(/^https?:\/\/\S+$/i.test(str(t.link)) ? { link: str(t.link) } : {}),
  };
}

function chapter(raw: unknown): Chapter | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Record<string, unknown>;
  const tasks = (Array.isArray(c.tasks) ? c.tasks : []).map(task).filter((x): x is QuestTask => !!x);
  if (tasks.length === 0) return null;
  // One Boss per chapter, last.
  const bosses = tasks.filter((t) => t.boss);
  const ordered = [...tasks.filter((t) => !t.boss), ...bosses.slice(1).map((b) => ({ ...b, boss: undefined })), ...bosses.slice(0, 1)];
  return { title: str(c.title, 120) || 'Chapter', bounty: str(c.bounty, 200), ...(c.optional ? { optional: true } : {}), tasks: ordered };
}

function habit(raw: unknown): TemplateHabit | null {
  if (!raw || typeof raw !== 'object') return null;
  const h = raw as Record<string, unknown>;
  const name = str(h.name, 80);
  const target = typeof h.target === 'number' && h.target > 0 ? h.target : 0;
  if (!name || !target) return null;
  return {
    name,
    stat: STATS.includes(h.stat as Stat) ? (h.stat as Stat) : 'INT',
    target,
    unit: str(h.unit, 20),
    grade: GRADES.includes(h.grade as Grade) ? (h.grade as Grade) : 'D',
    schedule: typeof h.schedule === 'string' && /^(daily|[0-6](,[0-6])*)$/.test(h.schedule) ? h.schedule : 'daily',
    minTarget: typeof h.minTarget === 'number' && h.minTarget > 0 && h.minTarget < target ? h.minTarget : null,
  };
}

/** "neetcode.io" from a study link, for showing it on a quest. */
export function linkHost(url: string): string {
  const m = /^https?:\/\/(?:www\.)?([^/?#]+)/i.exec(url);
  return m ? m[1] : url;
}

/** Reads a quest pack file. Returns the cleaned pack, or a reason it can't be used. */
export function parsePack(text: string): { pack: QuestPack } | { error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { error: 'This file is not a Questline quest pack (it is not valid JSON).' };
  }
  const r = raw as Record<string, unknown>;
  if (!r || r.format !== PACK_FORMAT) return { error: 'This file is not a Questline quest pack.' };
  if (r.version !== 1) return { error: 'This quest pack was made for a newer version of Questline.' };
  const quests: PackQuest[] = [];
  for (const q of Array.isArray(r.quests) ? r.quests : []) {
    const name = str(q?.name, 120);
    const chapters = (Array.isArray(q?.chapters) ? q.chapters : []).map(chapter).filter((x: Chapter | null): x is Chapter => !!x);
    if (!name || chapters.length === 0) continue;
    quests.push({
      id: str(q.id, 80) || name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name,
      wave: typeof q.wave === 'number' ? Math.max(1, Math.round(q.wave)) : 1,
      summary: str(q.summary, 600),
      stat: STATS.includes(q.stat) ? q.stat : 'INT',
      title: str(q.title, 80),
      habit: habit(q.habit),
      chapters,
    });
  }
  if (quests.length === 0) return { error: 'This quest pack has no usable quests.' };
  return { pack: { format: PACK_FORMAT, version: 1, name: str(r.name, 120) || 'Imported quests', quests } };
}

export function questFromPack(q: PackQuest, habitId: string | null): MainQuestData {
  return {
    v: 2,
    stat: q.stat,
    habitId,
    bounty: '',
    title: q.title,
    templateId: `pack:${q.id}`,
    chapters: q.chapters.map((c) => ({ ...c, tasks: c.tasks.map((t) => ({ ...t, doneDay: null, count: 0 })) })),
  };
}
