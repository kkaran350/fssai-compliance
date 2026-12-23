import { describe, expect, it } from 'vitest';
import { classifyGeminiError, geminiFailureReason, withGeminiRetry } from '../geminiRetry';

const busy = new Error('{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}');
const badKey = new Error('{"error":{"code":400,"message":"API key not valid. Please pass a valid API key.","status":"INVALID_ARGUMENT"}}');
const opts = { sleep: async () => {}, log: () => {} };

describe('Gemini retries', () => {
  it('classifies the errors the API gives', () => {
    expect(classifyGeminiError(busy)).toBe('busy');
    expect(classifyGeminiError(badKey)).toBe('key');
    expect(classifyGeminiError(new Error('RESOURCE_EXHAUSTED: quota'))).toBe('quota');
    expect(classifyGeminiError(new Error('models/x is not found for API version v1beta'))).toBe('model');
    expect(classifyGeminiError(new TypeError('fetch failed'))).toBe('network');
    expect(geminiFailureReason(busy)).toMatch(/overloaded/);
  });

  it('retries a busy model, then succeeds', async () => {
    const calls: string[] = [];
    const r = await withGeminiRetry(async (m) => {
      calls.push(m);
      if (calls.length < 3) throw busy;
      return 'ok';
    }, opts);
    expect(r).toEqual({ result: 'ok', model: 'gemini-3.6-flash' });
    expect(calls).toHaveLength(3);
  });

  it('falls back to the next model when one stays busy or is unavailable', async () => {
    const calls: string[] = [];
    const r = await withGeminiRetry(async (m) => {
      calls.push(m);
      if (m === 'gemini-3.6-flash') throw busy;
      if (m === 'gemini-3.5-flash') throw new Error('NOT_FOUND');
      return m;
    }, opts);
    expect(r.model).toBe('gemini-2.5-flash');
    expect(calls).toEqual(['gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-3.5-flash', 'gemini-2.5-flash']);
  });

  it('does not retry a rejected key', async () => {
    let n = 0;
    await expect(withGeminiRetry(async () => { n++; throw badKey; }, opts)).rejects.toBe(badKey);
    expect(n).toBe(1);
  });
});
