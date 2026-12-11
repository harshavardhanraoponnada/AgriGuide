import test from 'node:test';
import assert from 'node:assert/strict';
import { SlidingWindowRateLimiter } from '../src/server/middleware/rateLimit.ts';
import { parsePagination, sanitizePathForLog } from '../src/server/middleware/requestLogger.ts';
import {
  createConversationSchema,
  feedbackPayloadSchema,
} from '../src/server/routes/conversationsRouter.ts';
import { INITIAL_VERIFIED_SCHEMES } from '../src/db/seedSchemes.ts';

test('SlidingWindowRateLimiter enforces request limit and resets after window expires', () => {
  const limiter = new SlidingWindowRateLimiter(3, 10_000);
  const t0 = 1_000_000;

  const r1 = limiter.check('127.0.0.1:/api', t0);
  const r2 = limiter.check('127.0.0.1:/api', t0 + 500);
  const r3 = limiter.check('127.0.0.1:/api', t0 + 1000);
  const r4 = limiter.check('127.0.0.1:/api', t0 + 1500);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 2);
  assert.equal(r2.allowed, true);
  assert.equal(r3.allowed, true);
  assert.equal(r3.remaining, 0);
  assert.equal(r4.allowed, false);
  assert.equal(r4.remaining, 0);

  // Separate client key is unaffected
  const otherClient = limiter.check('10.0.0.2:/api', t0 + 1500);
  assert.equal(otherClient.allowed, true);

  // After window elapses, original client is allowed again
  const rAfterReset = limiter.check('127.0.0.1:/api', t0 + 10_001);
  assert.equal(rAfterReset.allowed, true);
  assert.equal(rAfterReset.remaining, 2);
});

test('parsePagination applies defaults, bounds, and handles malformed values', () => {
  assert.deepEqual(parsePagination(undefined, undefined, 20, 50), { limit: 20, offset: 0 });
  assert.deepEqual(parsePagination('10', '30', 20, 50), { limit: 10, offset: 30 });
  assert.deepEqual(parsePagination('999', '-5', 20, 50), { limit: 50, offset: 0 });
  assert.deepEqual(parsePagination('not-a-number', 'NaN', 15, 50), { limit: 15, offset: 0 });
  assert.deepEqual(parsePagination('0', '4.9', 15, 50), { limit: 15, offset: 4 });
});

test('sanitizePathForLog strips query parameters so secrets/session tokens are never logged', () => {
  assert.equal(
    sanitizePathForLog('/api/conversations?session_token=secret_12345&limit=10'),
    '/api/conversations',
  );
  assert.equal(sanitizePathForLog('/api/schemes/pm-kisan'), '/api/schemes/pm-kisan');
  assert.equal(sanitizePathForLog(''), '/');
});

test('createConversationSchema validates session_token and language enum strictly', () => {
  const valid = createConversationSchema.safeParse({
    session_token: 'sess_abcdef123456',
    title: 'Kharif paddy question',
    language: 'te',
  });
  assert.equal(valid.success, true);

  const shortToken = createConversationSchema.safeParse({
    session_token: 'short',
  });
  assert.equal(shortToken.success, false);

  const badLang = createConversationSchema.safeParse({
    session_token: 'sess_abcdef123456',
    language: 'fr',
  });
  assert.equal(badLang.success, false);
});

test('feedbackPayloadSchema rejects negative message IDs and out-of-range ratings', () => {
  const valid = feedbackPayloadSchema.safeParse({
    message_id: 42,
    helpful: true,
    rating: 5,
    comment: 'Clear Telugu explanation',
  });
  assert.equal(valid.success, true);

  const invalidId = feedbackPayloadSchema.safeParse({
    message_id: 0,
    helpful: false,
  });
  assert.equal(invalidId.success, false);

  const invalidRating = feedbackPayloadSchema.safeParse({
    message_id: 10,
    helpful: true,
    rating: 7,
  });
  assert.equal(invalidRating.success, false);
});

test('INITIAL_VERIFIED_SCHEMES maintains structured rules, official URLs, and honest AP verification status', () => {
  assert.equal(INITIAL_VERIFIED_SCHEMES.length, 4);
  const slugs = INITIAL_VERIFIED_SCHEMES.map((s) => s.slug);
  assert.deepEqual(slugs, ['pm-kisan', 'pmfby', 'aif', 'ap-annadata-sukhibhava']);

  for (const scheme of INITIAL_VERIFIED_SCHEMES) {
    assert.ok(scheme.officialUrl.startsWith('https://'), `${scheme.slug} must use https officialUrl`);
    assert.ok(scheme.requiredFields.length >= 3, `${scheme.slug} must define required eligibility fields`);
    assert.ok(scheme.inclusionRules.length >= 1, `${scheme.slug} must define deterministic inclusion rules`);
  }

  const apScheme = INITIAL_VERIFIED_SCHEMES.find((s) => s.slug === 'ap-annadata-sukhibhava');
  assert.equal(apScheme?.verificationStatus, 'requires_verification');
});
