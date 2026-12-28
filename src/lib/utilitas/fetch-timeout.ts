export interface FetchWithTimeoutOptions extends RequestInit {
  timeoutMs?: number;
}

export function isAbortOrTimeoutError(err: unknown): boolean {
  if (!err) return false;
  if (err instanceof Error) {
    return err.name === 'AbortError' || err.name === 'TimeoutError';
  }
  return false;
}

/**
 * Wraps `fetch()` with an automatic `AbortController` timeout so serverless
 * functions (Vercel maxDuration 30s) fail fast with clean 504/502 JSON rather
 * than hanging until gateway timeout.
 */
export async function fetchWithTimeout(
  input: string | URL | Request,
  init: FetchWithTimeoutOptions = {},
  defaultTimeoutMs = 12_000,
): Promise<Response> {
  const { timeoutMs = defaultTimeoutMs, signal: externalSignal, ...rest } = init;
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return fetch(input, { ...rest, ...(externalSignal ? { signal: externalSignal } : {}) });
  }

  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort(new DOMException(`Upstream request timeout (${timeoutMs}ms)`, 'TimeoutError'));
  }, timeoutMs);

  const onExternalAbort = () => {
    controller.abort(externalSignal?.reason);
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort(externalSignal.reason);
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  try {
    return await fetch(input, {
      ...rest,
      signal: controller.signal,
    });
  } catch (err) {
    if (timedOut && (!err || (err instanceof Error && err.name === 'AbortError'))) {
      const timeoutErr = new Error(`Permintaan upstream melewati batas waktu (${timeoutMs} ms).`);
      timeoutErr.name = 'TimeoutError';
      throw timeoutErr;
    }
    throw err;
  } finally {
    clearTimeout(timer);
    if (externalSignal) {
      externalSignal.removeEventListener('abort', onExternalAbort);
    }
  }
}
