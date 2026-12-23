/**
 * Calls a Gemini model with retries and fallback models.
 *
 * Google's API often answers "model is experiencing high demand" (503), rate-limits (429) or drops the
 * connection for a few seconds at a time. Such errors are retried with a short wait, then the next model is
 * tried. Errors that will not go away by retrying (a rejected key, a bad request) are thrown at once.
 */
export const GEMINI_MODELS = ['gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash'];

export type GeminiFailure = 'key' | 'quota' | 'busy' | 'network' | 'model' | 'other';

/** What kind of failure an error from the SDK (or fetch) is. */
export function classifyGeminiError(e: unknown): GeminiFailure {
  const raw = String((e as { message?: string })?.message ?? e ?? '');
  const status = Number((e as { status?: number })?.status) || 0;
  if (/API_KEY_INVALID|API key not valid|PERMISSION_DENIED|API_KEY|unregistered callers/i.test(raw) || status === 401 || status === 403) return 'key';
  if (/RESOURCE_EXHAUSTED|quota/i.test(raw) || status === 429) return 'quota';
  if (/UNAVAILABLE|high demand|overloaded|DEADLINE_EXCEEDED|INTERNAL|timed? ?out|aborted/i.test(raw) || [500, 502, 503, 504].includes(status)) return 'busy';
  if (/ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|ENOTFOUND|socket hang up|fetch failed|network/i.test(raw)) return 'network';
  if (/NOT_FOUND|is not found|not supported for generateContent/i.test(raw) || status === 404) return 'model';
  return 'other';
}

export interface RetryOptions {
  models?: string[];
  /** Attempts per model for a busy or rate-limited model. */
  attempts?: number;
  /** Wait before the second attempt, doubled after each one (ms). */
  backoffMs?: number;
  sleep?: (ms: number) => Promise<void>;
  log?: (message: string) => void;
}

export async function withGeminiRetry<T>(call: (model: string) => Promise<T>, opts: RetryOptions = {}): Promise<{ result: T; model: string }> {
  const models = opts.models ?? GEMINI_MODELS;
  const attempts = opts.attempts ?? 3;
  const backoff = opts.backoffMs ?? 2000;
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const log = opts.log ?? ((m: string) => console.warn(m));
  let last: unknown;
  for (const model of models) {
    for (let i = 0; i < attempts; i++) {
      try {
        return { result: await call(model), model };
      } catch (e) {
        last = e;
        const kind = classifyGeminiError(e);
        log(`Gemini ${model} attempt ${i + 1} failed (${kind}): ${String((e as Error)?.message ?? e).slice(0, 200)}`);
        if (kind === 'key' || kind === 'other') throw e;
        if (kind === 'model') break; // this model is not available to the key: try the next one
        if (i < attempts - 1) await sleep(backoff * 2 ** i);
      }
    }
  }
  throw last;
}

/** The user-facing reason for a Gemini failure. */
export function geminiFailureReason(e: unknown): string {
  return {
    key: 'the Gemini API key was rejected',
    quota: 'the Gemini quota is used up; try again later',
    busy: "Google's Gemini service is overloaded right now; try again in a minute",
    network: 'the server could not reach Google\'s Gemini service (a network problem on the server)',
    model: 'none of the Gemini models is available to this key',
    other: 'the Gemini request failed',
  }[classifyGeminiError(e)];
}
