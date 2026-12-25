import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './ApiError';
import { apiRequest } from './client';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('apiRequest', () => {
  it('normalizes HTTP failures to ApiError', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.stubEnv('VITE_API_URL', 'http://localhost:8000');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ code: 'INVALID', message: 'Bad request' }), {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        })
      )
    );

    await expect(apiRequest('GET', '/example')).rejects.toMatchObject({
      name: 'ApiError',
      code: 'INVALID',
      status: 400,
    });
  });

  it('uses the single client fetch path for successful responses', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.stubEnv('VITE_API_URL', 'http://localhost:8000');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 })
      )
    );

    await expect(apiRequest<{ ok: boolean }>('GET', '/example')).resolves.toEqual({
      ok: true,
    });
  });

  it('reports an unconfigured API URL instead of silently falling back', async () => {
    vi.stubEnv('VITE_USE_MOCKS', 'false');
    vi.stubEnv('VITE_API_URL', '');

    await expect(apiRequest('GET', '/example')).rejects.toBeInstanceOf(ApiError);
  });
});
