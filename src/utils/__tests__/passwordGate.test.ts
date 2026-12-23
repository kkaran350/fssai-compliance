import { describe, expect, it } from 'vitest';
import { MAX_FAILURES, WINDOW_MS, basicPassword, passwordGate } from '../passwordGate';

const basic = (pw: string) => `Basic ${Buffer.from(`team:${pw}`).toString('base64')}`;
function call(gate: ReturnType<typeof passwordGate>, auth?: string, path = '/', ip = '1.2.3.4') {
  const out = { status: 200, passed: false, headers: {} as Record<string, string> };
  const res = {
    setHeader: (k: string, v: string) => (out.headers[k] = v),
    status: (n: number) => ((out.status = n), res),
    send: () => res,
  };
  gate({ path, ip, headers: { authorization: auth } } as never, res as never, () => (out.passed = true));
  return out;
}

describe('password gate', () => {
  it('reads the password of a Basic header', () => {
    expect(basicPassword(basic('a:b c'))).toBe('a:b c');
    expect(basicPassword('Bearer x')).toBeNull();
    expect(basicPassword(undefined)).toBeNull();
  });

  it('is off without a password', () => {
    expect(call(passwordGate(undefined)).passed).toBe(true);
  });

  it('asks for the password, lets the right one through, and keeps the health check open', () => {
    const gate = passwordGate('s3cret');
    const none = call(gate);
    expect([none.passed, none.status, none.headers['WWW-Authenticate']]).toEqual([false, 401, expect.stringMatching(/^Basic/)]);
    expect(call(gate, basic('wrong')).status).toBe(401);
    expect(call(gate, basic('s3cret')).passed).toBe(true);
    expect(call(gate, undefined, '/healthz').passed).toBe(true);
  });

  it('blocks an address after too many wrong passwords, for 15 minutes', () => {
    let t = 0;
    const gate = passwordGate('s3cret', () => t);
    for (let i = 0; i < MAX_FAILURES; i++) call(gate, basic('guess' + i));
    expect(call(gate, basic('s3cret')).status).toBe(429);
    expect(call(gate, basic('s3cret'), '/', '5.6.7.8').passed).toBe(true); // other addresses are not affected
    t = WINDOW_MS + 1;
    expect(call(gate, basic('s3cret')).passed).toBe(true);
  });
});
