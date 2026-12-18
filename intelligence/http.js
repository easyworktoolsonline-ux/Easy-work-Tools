// Shared fetch helper with a per-request timeout.
// Node's fetch has NO default timeout, so a stalled connection would hang a
// job forever. Always route network calls through here.
export function fetchWithTimeout(url, options = {}, timeoutMs = 30000) {
  const timeoutSignal = AbortSignal.timeout(timeoutMs);
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal;
  return fetch(url, { ...options, signal });
}
