import { describe, it, expect } from 'vitest';
import { createRequire } from 'module';

const require = createRequire(import.meta.url);
const cron = require('node-cron');
const { CRON_OPTIONS } = require('../../utils/cronOptions');

describe('CRON_OPTIONS', () => {
  it('schedules in Paris time', () => {
    expect(CRON_OPTIONS.timezone).toBe('Europe/Paris');
  });

  it('makes node-cron fire at 09:15 Paris time, not UTC', () => {
    const task = cron.schedule('15 9 * * 1', () => {}, CRON_OPTIONS);
    try {
      const next = task.getNextRun();
      const paris = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false,
      }).format(next);
      expect(paris).toBe('Mon 09:15');
    } finally {
      task.stop();
      task.destroy?.();
    }
  });
});
