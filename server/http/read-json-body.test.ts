import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));

import { readJsonBody } from './read-json-body';

describe('readJsonBody', () => {
  const request = (body: string, headers?: HeadersInit) =>
    new Request('http://localhost/api', { method: 'POST', body, headers });

  it('reads valid UTF-8 JSON within the byte limit', async () => {
    expect(await readJsonBody(request('{"text":"да"}'), 30)).toEqual({
      ok: true,
      value: { text: 'да' },
    });
  });

  it('rejects oversized bodies even without a content-length header', async () => {
    expect(await readJsonBody(request('"яя"'), 5)).toEqual({ ok: false, status: 413 });
  });

  it('rejects a declared oversized body', async () => {
    expect(await readJsonBody(request('{}', { 'content-length': '100' }), 10)).toEqual({
      ok: false,
      status: 413,
    });
  });

  it('rejects malformed JSON', async () => {
    expect(await readJsonBody(request('{'), 10)).toEqual({ ok: false, status: 400 });
  });
});
