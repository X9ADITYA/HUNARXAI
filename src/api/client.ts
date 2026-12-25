import { ApiError } from './ApiError';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeMockError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;
  if (!isRecord(error)) {
    return new ApiError('MOCK_ERROR', 'Mock request failed', 500);
  }
  return new ApiError(
    typeof error.code === 'string' ? error.code : 'MOCK_ERROR',
    typeof error.message === 'string' ? error.message : 'Mock request failed',
    typeof error.status === 'number' ? error.status : 500
  );
}

export async function apiRequest<TResponse, TBody = unknown>(
  method: HttpMethod,
  path: string,
  body?: TBody
): Promise<TResponse> {
  if (import.meta.env.VITE_USE_MOCKS === 'true') {
    try {
      const { mockRequest } = await import('../mocks/mockServer');
      return await mockRequest<TResponse, TBody>(method, path, body);
    } catch (error) {
      throw normalizeMockError(error);
    }
  }

  const apiUrl = import.meta.env.VITE_API_URL;
  if (!apiUrl) {
    throw new ApiError('CONFIG', 'VITE_API_URL is not configured', 0);
  }

  const controller = new AbortController();
  const timeoutId = globalThis.setTimeout(() => controller.abort(), 15000);
  try {
    const token =
      typeof localStorage === 'undefined'
        ? null
        : localStorage.getItem('benchwork_token');
    const response = await fetch(new URL(path, apiUrl), {
      method,
      headers: {
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });

    const responseText = await response.text();
    let responseBody: unknown = responseText;
    if (responseText) {
      try {
        responseBody = JSON.parse(responseText);
      } catch {
        responseBody = responseText;
      }
    }

    if (!response.ok) {
      const errorBody = isRecord(responseBody) ? responseBody : {};
      if (response.status === 401 && typeof localStorage !== 'undefined') {
        localStorage.removeItem('benchwork_token');
      }
      throw new ApiError(
        typeof errorBody.code === 'string' ? errorBody.code : 'HTTP_ERROR',
        typeof errorBody.message === 'string'
          ? errorBody.message
          : response.statusText || 'Request failed',
        response.status
      );
    }

    return responseBody as TResponse;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('TIMEOUT', 'Request timed out after 15 seconds', 0);
    }
    throw new ApiError('NETWORK', 'Unable to reach the server', 0);
  } finally {
    globalThis.clearTimeout(timeoutId);
  }
}
