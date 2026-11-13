import { describe, expect, it } from 'vitest';

import { currentChapter, isMultiChapter, questRarity } from './main-quests';
import { linkHost, parsePack, questFromPack } from './quest-pack';
import { computeState } from './state';

const pack = {
  format: 'questline-quests',
  version: 1,
  name: 'Job switch',
  quests: [
    {
      id: 'dsa',
      name: 'Learn DSA',
      wave: 1,
      stat: 'INT',
      title: 'Pattern Hunter',
      habit: { name: 'NeetCode problem', target: 1, unit: 'problem', grade: 'C', schedule: 'daily' },
      chapters: [
        {
          title: 'Foundations',
          tasks: [
            { title: 'Big-O', type: 'practice', grade: 'C', criteria: ['Drop constants', 'Time vs space'] },
            { title: 'Explain 5 snippets aloud', type: 'build', grade: 'B', boss: true },
            { title: '', type: 'learn' },
          ],
        },
        { title: 'Patterns 1–5', tasks: [{ title: 'Arrays & Hashing', type: 'build', grade: 'B' }] },
        { title: 'P2 — Tries', optional: true, tasks: [{ title: 'Tries', type: 'weird', grade: 'Z' }] },
      ],
    },
    { name: 'Empty', chapters: [] },
  ],
};

describe('quest packs', () => {
  it('reads a pack, cleaning bad values and dropping empty quests and tasks', () => {
    const r = parsePack(JSON.stringify(pack));
    if ('error' in r) throw new Error(r.error);
    expect(r.pack.quests).toHaveLength(1);
    const q = r.pack.quests[0];
    expect(q.chapters[0].tasks.map((t) => t.title)).toEqual(['Big-O', 'Explain 5 snippets aloud']);
    expect(q.chapters[0].tasks[0].criteria).toEqual(['Drop constants', 'Time vs space']);
    expect(q.chapters[2]).toMatchObject({ optional: true, tasks: [{ title: 'Tries', type: 'learn', grade: 'D' }] });
    expect(q.habit).toMatchObject({ name: 'NeetCode problem', target: 1, schedule: 'daily', minTarget: null });
  });

  it('keeps web study links only', () => {
    const r = parsePack(
      JSON.stringify({
        format: 'questline-quests',
        version: 1,
        quests: [{ name: 'Q', chapters: [{ title: 'C', tasks: [{ title: 'a', link: 'https://neetcode.io/practice' }, { title: 'b', link: 'intent://evil' }] }] }],
      }),
    );
    if ('error' in r) throw new Error(r.error);
    const [a, b] = r.pack.quests[0].chapters[0].tasks;
    expect(a.link).toBe('https://neetcode.io/practice');
    expect(b.link).toBeUndefined();
    expect(linkHost('https://www.hellointerview.com/learn/x')).toBe('hellointerview.com');
  });

  it('explains files it cannot use', () => {
    expect(parsePack('not json')).toEqual({ error: expect.stringMatching(/not valid JSON/) });
    expect(parsePack('{"format":"other"}')).toEqual({ error: expect.stringMatching(/not a Questline quest pack/) });
    expect(parsePack(JSON.stringify({ ...pack, version: 2 }))).toEqual({ error: expect.stringMatching(/newer version/) });
  });

  it('optional chapters open last and do not hold back finishing the quest', () => {
    const r = parsePack(JSON.stringify(pack));
    if ('error' in r) throw new Error(r.error);
    const data = questFromPack(r.pack.quests[0], null);
    expect(data.templateId).toBe('pack:dsa');
    expect(isMultiChapter(data)).toBe(true);
    expect(questRarity(data)).toBe('Unique');
    data.chapters[0].tasks.forEach((t) => (t.doneDay = '2026-11-02'));
    data.chapters[1].tasks.forEach((t) => (t.doneDay = '2026-11-04'));
    expect(currentChapter(data)).toBe(2);
    const s = computeState({ habits: [], logs: [], closedDays: [], today: '2026-11-05', mainQuests: [{ id: 'q', name: 'Learn DSA', data }] });
    expect(s.mainQuests[0]).toMatchObject({ complete: true, completedDay: '2026-11-04' });
    expect(s.mainQuests[0].chapters[2].unlocked).toBe(true);
  });
});
