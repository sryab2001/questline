import { describe, expect, it } from 'vitest';

import { parseStudyPlan } from './import';

describe('study plan import', () => {
  it('turns quests into subjects, chapters into sections and tasks into topics', () => {
    const r = parseStudyPlan(
      JSON.stringify({
        format: 'questline-quests',
        version: 1,
        name: 'Job switch',
        quests: [
          {
            id: 'dsa',
            name: 'DSA',
            wave: 2,
            chapters: [
              { title: 'Arrays', tasks: [{ title: 'Two pointers', link: 'https://neetcode.io' }, { title: 'Sliding window', link: 'javascript:alert(1)' }] },
              { title: 'Extra', optional: true, tasks: [{ title: 'Tries' }] },
              { title: 'Empty', tasks: [] },
            ],
          },
          { id: 'none', name: 'No chapters' },
        ],
      }),
    );
    expect('plan' in r).toBe(true);
    if (!('plan' in r)) return;
    expect(r.plan.subjects).toHaveLength(1);
    const s = r.plan.subjects[0];
    expect(s).toMatchObject({ id: 'dsa', name: 'DSA', wave: 2 });
    expect(s.sections.map((x) => x.title)).toEqual(['Arrays', 'Extra (optional)']);
    expect(s.sections[0].topics).toEqual([
      { title: 'Two pointers', link: 'https://neetcode.io' },
      { title: 'Sliding window', link: '' },
    ]);
  });

  it('rejects other files', () => {
    expect(parseStudyPlan('{"quests":[]}')).toHaveProperty('error');
    expect(parseStudyPlan('not json')).toHaveProperty('error');
  });
});
