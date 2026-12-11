import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AGRICULTURE_TOPICS,
  LIVESTOCK_TOPICS,
  SCHEME_CATALOG,
  filterAgricultureTopics,
  filterLivestockTopics,
  filterSchemes,
} from '../src/data/referenceCatalog';
import { formatDurationSeconds } from '../src/hooks/useVoiceRecorder';

test('filterAgricultureTopics filters by crop and case-insensitive search', () => {
  const paddyOnly = filterAgricultureTopics(AGRICULTURE_TOPICS, 'Paddy', '');
  assert.ok(paddyOnly.length >= 2);
  assert.ok(paddyOnly.every((item) => item.crop === 'Paddy'));

  const gypsum = filterAgricultureTopics(AGRICULTURE_TOPICS, 'All', 'gypsum');
  assert.equal(gypsum.length, 1);
  assert.equal(gypsum[0].crop, 'Groundnut');
});

test('filterSchemes filters by Central vs Andhra Pradesh level and search query', () => {
  const apOnly = filterSchemes(SCHEME_CATALOG, 'Andhra Pradesh', '');
  assert.equal(apOnly.length, 1);
  assert.equal(apOnly[0].verificationStatus, 'requires_verification');

  const pmfby = filterSchemes(SCHEME_CATALOG, 'Central', 'insurance');
  assert.equal(pmfby.length, 1);
  assert.equal(pmfby[0].shortName, 'PMFBY');
});

test('filterLivestockTopics filters by category and search term', () => {
  const feed = filterLivestockTopics(LIVESTOCK_TOPICS, 'Feed & Nutrition', '');
  assert.equal(feed.length, 1);
  assert.equal(feed[0].animalGroup, 'Dairy Cattle');

  const buffalo = filterLivestockTopics(LIVESTOCK_TOPICS, 'All', 'murrah');
  assert.equal(buffalo.length, 1);
});

test('formatDurationSeconds formats recording timers accurately', () => {
  assert.equal(formatDurationSeconds(0), '00:00');
  assert.equal(formatDurationSeconds(9), '00:09');
  assert.equal(formatDurationSeconds(65), '01:05');
  assert.equal(formatDurationSeconds(-3), '00:00');
});
