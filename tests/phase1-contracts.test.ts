import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHealthPayload } from '../src/server/health';
import { buildApiUrl, resolveApiBaseUrl } from '../src/services/apiClient';
import { isConfiguredAdminEmail } from '../src/db/users';
import * as schema from '../src/db/schema';

test('resolveApiBaseUrl strips trailing slashes and supports same-origin default', () => {
  assert.equal(resolveApiBaseUrl(''), '');
  assert.equal(resolveApiBaseUrl('https://api.agriguide.example///'), 'https://api.agriguide.example');
  assert.equal(buildApiUrl('/api/health', ''), '/api/health');
  assert.equal(
    buildApiUrl('api/chat', 'https://api.agriguide.example/'),
    'https://api.agriguide.example/api/chat',
  );
});

test('buildHealthPayload reflects environment configuration safely without leaking secrets', () => {
  const payload = buildHealthPayload({
    SQL_HOST: '/cloudsql/test',
    SQL_USER: 'app_user',
    SQL_DB_NAME: 'agriguide',
    GEMINI_API_KEY: 'secret-value-must-not-appear',
  });

  assert.equal(payload.status, 'ok');
  assert.equal(payload.capabilities.database_configured, true);
  assert.equal(payload.capabilities.gemini_configured, true);
  assert.equal(payload.capabilities.vachana_configured, false);
  assert.deepEqual(payload.rag_domains, ['agriculture', 'schemes', 'livestock']);
  assert.equal(JSON.stringify(payload).includes('secret-value-must-not-appear'), false);
});

test('isConfiguredAdminEmail checks bootstrap and env allowlist case-insensitively', () => {
  const prev = process.env['ADMIN_EMAILS'];
  process.env['ADMIN_EMAILS'] = 'reviewer@college.edu, guide@college.edu';
  try {
    assert.equal(isConfiguredAdminEmail('REVIEWER@COLLEGE.EDU'), true);
    assert.equal(isConfiguredAdminEmail('farmer@example.com'), false);
  } finally {
    process.env['ADMIN_EMAILS'] = prev;
  }
});

test('PostgreSQL schema exports all 11 required relational tables', () => {
  const requiredTables = [
    'users',
    'conversations',
    'messages',
    'documents',
    'documentChunksMetadata',
    'schemes',
    'schemeEligibilityRules',
    'eligibilityAssessments',
    'queryLogs',
    'feedback',
    'ingestionJobs',
  ] as const;

  for (const tableKey of requiredTables) {
    assert.ok(tableKey in schema, `Missing schema table export: ${tableKey}`);
  }
});
