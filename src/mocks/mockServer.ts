import { ApiError } from '../api/ApiError';

export async function mockRequest<TResponse, TBody>(
  _method: string,
  path: string,
  _body?: TBody
): Promise<TResponse> {
  await new Promise((resolve) => globalThis.setTimeout(resolve, 400));
  throw new ApiError(
    'MOCK_NOT_CONFIGURED',
    `No contract-backed mock handler is available for ${path}`,
    501
  );
}
