import { describe, expect, it } from 'vitest';
import { validationSettingsSchema } from './validation-settings.schema';

describe('validationSettingsSchema', () => {
  it('accepts a valid range', () => {
    expect(validationSettingsSchema.safeParse({ min: 12, max: 16 }).success).toBe(true);
  });

  it('rejects min equal to max', () => {
    expect(validationSettingsSchema.safeParse({ min: 12, max: 12 }).success).toBe(false);
  });

  it('rejects min greater than max', () => {
    expect(validationSettingsSchema.safeParse({ min: 16, max: 12 }).success).toBe(false);
  });

  it('rejects zero or negative values', () => {
    expect(validationSettingsSchema.safeParse({ min: 0, max: 16 }).success).toBe(false);
  });
});
