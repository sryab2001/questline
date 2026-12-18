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
