import { describe, expect, it } from 'vitest';

import { normalizeServerUrl } from './client';

describe('normalizeServerUrl', () => {
  it('assumes https and drops trailing slashes', () => {
    expect(normalizeServerUrl(' questline.example.com/ ')).toBe('https://questline.example.com');
    expect(normalizeServerUrl('http://127.0.0.1:8090//')).toBe('http://127.0.0.1:8090');
    expect(normalizeServerUrl('HTTPS://a.b')).toBe('HTTPS://a.b');
    expect(normalizeServerUrl('  ')).toBe('');
  });
});
