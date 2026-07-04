import { describe, it } from 'node:test';
import assert from 'node:assert';
import { parseCronField, cronMatchesTime } from './cron';

describe('Cron Utilities', () => {
  describe('parseCronField', () => {
    it('should parse * as all values', () => {
      const result = parseCronField('*', 5);
      assert.deepStrictEqual(result, [0, 1, 2, 3, 4]);
    });

    it('should parse steps like */2', () => {
      const result = parseCronField('*/2', 10);
      assert.deepStrictEqual(result, [0, 2, 4, 6, 8]);
    });

    it('should parse explicit lists like 1,3,5', () => {
      const result = parseCronField('1,3,5', 60);
      assert.deepStrictEqual(result, [1, 3, 5]);
    });
  });

  describe('cronMatchesTime', () => {
    it('should match * * * * * for any time', () => {
      const time = new Date('2024-01-01T12:30:00Z');
      assert.strictEqual(cronMatchesTime('* * * * *', time), true);
    });

    it('should match specific minute 30 * * * *', () => {
      const timeMatches = new Date('2024-01-01T12:30:00Z');
      assert.strictEqual(cronMatchesTime('30 * * * *', timeMatches), true);

      const timeFails = new Date('2024-01-01T12:31:00Z');
      assert.strictEqual(cronMatchesTime('30 * * * *', timeFails), false);
    });

    it('should match stepped expressions */15 * * * *', () => {
      assert.strictEqual(cronMatchesTime('*/15 * * * *', new Date('2024-01-01T12:00:00Z')), true);
      assert.strictEqual(cronMatchesTime('*/15 * * * *', new Date('2024-01-01T12:15:00Z')), true);
      assert.strictEqual(cronMatchesTime('*/15 * * * *', new Date('2024-01-01T12:30:00Z')), true);
      assert.strictEqual(cronMatchesTime('*/15 * * * *', new Date('2024-01-01T12:45:00Z')), true);
      assert.strictEqual(cronMatchesTime('*/15 * * * *', new Date('2024-01-01T12:10:00Z')), false);
    });
  });
});
