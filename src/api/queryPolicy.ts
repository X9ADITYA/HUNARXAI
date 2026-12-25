export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (failureCount >= 2 || typeof error !== 'object' || error === null) {
    return false;
  }

  const apiError = error as { code?: unknown; status?: unknown };
  return (
    apiError.code === 'NETWORK' ||
    (typeof apiError.status === 'number' && apiError.status >= 500)
  );
}
