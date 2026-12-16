import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ageDays,
  freshnessScore,
  freshnessVerdict,
  cutoffDate,
  stripHtml,
  extractIssueKeys,
  pageUrl,
} from '../src/freshness.js';

test('ageDays counts whole days', () => {
  assert.equal(ageDays('2026-12-01T00:00:00.000Z', new Date('2026-12-13T00:00:00.000Z')), 12);
  assert.equal(ageDays('not-a-date'), null);
});

test('freshnessScore: recent page scores high, ancient page scores low', () => {
  assert.ok(freshnessScore({ ageDays: 5, versionCount: 2 }) >= 85);
  assert.ok(freshnessScore({ ageDays: 200, versionCount: 1 }) < 40);
  assert.equal(freshnessVerdict(85), 'fresh');
  assert.equal(freshnessVerdict(55), 'review');
  assert.equal(freshnessVerdict(20), 'stale');
  assert.equal(freshnessVerdict(null), 'unknown');
});

test('cutoffDate formats CQL dates', () => {
  assert.equal(cutoffDate(180, new Date('2026-12-13T00:00:00.000Z')), '2026/06/16');
});

test('stripHtml + extractIssueKeys', () => {
  assert.equal(stripHtml('<p>Hello <strong>world</strong></p>'), 'Hello world');
  assert.deepEqual(extractIssueKeys('See PROJ-123 and PROJ-123, also ABC-9.'), ['PROJ-123', 'ABC-9']);
});

test('pageUrl joins base + webui without doubling /wiki', () => {
  assert.equal(
    pageUrl('https://one-atlas-nzrw.atlassian.net/wiki', '/spaces/SUPPORT/pages/123/Title'),
    'https://one-atlas-nzrw.atlassian.net/wiki/spaces/SUPPORT/pages/123/Title'
  );
  assert.equal(
    pageUrl('https://one-atlas-nzrw.atlassian.net/wiki', '/wiki/spaces/SUPPORT/pages/123/Title'),
    'https://one-atlas-nzrw.atlassian.net/wiki/spaces/SUPPORT/pages/123/Title'
  );
  assert.equal(pageUrl(undefined, '/spaces/X/pages/1/T'), undefined);
  assert.equal(pageUrl('https://site.atlassian.net/wiki', undefined), undefined);
});
