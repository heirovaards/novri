import { afterEach, describe, expect, it } from 'vitest';
import { isDemoMode } from './is-demo-mode';

const original = process.env.demo;

afterEach(() => {
  if (original === undefined) delete process.env.demo;
  else process.env.demo = original;
});

describe('isDemoMode', () => {
  it('is on when the variable is absent', () => {
    delete process.env.demo;
    expect(isDemoMode()).toBe(true);
  });

  it('is off when the variable is set to any value', () => {
    process.env.demo = '@88=}v"9>O\\I%@<V';
    expect(isDemoMode()).toBe(false);
  });

  it('is off when the variable is set to the empty string, because it still exists', () => {
    process.env.demo = '';
    expect(isDemoMode()).toBe(false);
  });

  it('is off for values that read as falsy, because only existence is consulted', () => {
    for (const value of ['0', 'false', 'off', 'no']) {
      process.env.demo = value;
      expect(isDemoMode()).toBe(false);
    }
  });
});
