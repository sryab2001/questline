import { describe, expect, it } from 'vitest';

import { localStamp, toCsv } from './csv';

describe('csv', () => {
  it('quotes, escapes and defuses formulas', () => {
    const out = toCsv(['a', 'b'], [['x, y', 'say "hi"'], ['=SUM(A1)', -3.5], [null, 'line\nbreak']]);
    expect(out.startsWith('﻿')).toBe(true);
    expect(out.slice(1).split('\r\n')).toEqual(['a,b', '"x, y","say ""hi"""', "'=SUM(A1),-3.5", ',"line\nbreak"', '']);
  });

  it('formats local date and time', () => {
    expect(localStamp(new Date(2026, 0, 5, 9, 7).getTime())).toEqual(['2026-01-05', '09:07']);
  });
});
