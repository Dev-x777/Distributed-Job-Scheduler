import test from 'node:test';
import assert from 'node:assert';

function calculateNextRetry(retryPolicy: any, retryCount: number): number {
  let delay = 0;
  if (!retryPolicy) return 1000;

  switch (retryPolicy.type) {
    case 'FIXED':
      delay = retryPolicy.backoffBase;
      break;
    case 'LINEAR':
      delay = retryPolicy.backoffBase * (retryCount + 1);
      break;
    case 'EXPONENTIAL':
      delay = retryPolicy.backoffBase * Math.pow(2, retryCount);
      break;
    default:
      delay = 1000;
  }
  return delay;
}

test('Fixed delay backoff', (t) => {
  const policy = { type: 'FIXED', backoffBase: 5000 };
  assert.strictEqual(calculateNextRetry(policy, 0), 5000);
  assert.strictEqual(calculateNextRetry(policy, 5), 5000);
});

test('Linear delay backoff', (t) => {
  const policy = { type: 'LINEAR', backoffBase: 1000 };
  assert.strictEqual(calculateNextRetry(policy, 0), 1000); // 1000 * 1
  assert.strictEqual(calculateNextRetry(policy, 1), 2000); // 1000 * 2
  assert.strictEqual(calculateNextRetry(policy, 2), 3000); // 1000 * 3
});

test('Exponential delay backoff', (t) => {
  const policy = { type: 'EXPONENTIAL', backoffBase: 1000 };
  assert.strictEqual(calculateNextRetry(policy, 0), 1000); // 1000 * 2^0
  assert.strictEqual(calculateNextRetry(policy, 1), 2000); // 1000 * 2^1
  assert.strictEqual(calculateNextRetry(policy, 2), 4000); // 1000 * 2^2
  assert.strictEqual(calculateNextRetry(policy, 3), 8000); // 1000 * 2^3
});
