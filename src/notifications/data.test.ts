import { describe, expect, it } from 'vitest';

import { notificationData } from './data';

const response = (content: Record<string, unknown>) => ({ notification: { request: { content } } });

describe('notificationData', () => {
  it('reads data from an in-app listener response', () => {
    expect(notificationData(response({ data: { itemId: 'a1' } }))).toEqual({ itemId: 'a1' });
  });

  it('reads the JSON string a background task gets', () => {
    expect(notificationData(response({ dataString: '{"itemId":"a1"}' }))).toEqual({ itemId: 'a1' });
  });

  it('copes with nothing usable', () => {
    expect(notificationData(response({ dataString: 'not json' }))).toEqual({});
    expect(notificationData(response({ data: {} }))).toEqual({});
    expect(notificationData({})).toEqual({});
  });
});

describe('splitLogText', () => {
  it('splits on commas, new lines and semicolons', async () => {
    const { splitLogText } = await import('./data');
    expect(splitLogText(' Cooked,  walked 2 km\ntemple;; ')).toEqual(['Cooked', 'walked 2 km', 'temple']);
    expect(splitLogText('  ')).toEqual([]);
    expect(splitLogText(Array.from({ length: 15 }, (_, i) => `t${i}`).join(','))).toHaveLength(10);
  });
});
