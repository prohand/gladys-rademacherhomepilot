import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_CONFIG, normalizeConfig } from '../src/config.js';
import { localize, pick } from '../src/i18n.js';

test('normalizeConfig fills the defaults', () => {
  assert.deepEqual(normalizeConfig(), DEFAULT_CONFIG);
  assert.deepEqual(normalizeConfig(null), DEFAULT_CONFIG);
});

test('normalizeConfig trims the address and types the numbers', () => {
  const config = normalizeConfig({ host: ' 192.168.1.20 ', refresh_interval: '12' });
  assert.equal(config.host, '192.168.1.20');
  assert.equal(config.refresh_interval, 12);
});

test('the refresh interval stays within its bounds', () => {
  assert.equal(normalizeConfig({ refresh_interval: 1 }).refresh_interval, 5);
  assert.equal(normalizeConfig({ refresh_interval: 99999 }).refresh_interval, 3600);
  assert.equal(normalizeConfig({ refresh_interval: 'abc' }).refresh_interval, 30);
});

test('only an explicit true allows the automatic scenes', () => {
  assert.equal(
    normalizeConfig({ include_automatic_scenes: 'yes' }).include_automatic_scenes,
    false,
  );
  assert.equal(normalizeConfig({ include_automatic_scenes: true }).include_automatic_scenes, true);
});

test('pick falls back to English, localize builds every language', () => {
  assert.equal(pick('it', { en: 'Hello', fr: 'Bonjour' }), 'Hello');
  assert.deepEqual(
    localize((l) => l.toUpperCase()),
    { en: 'EN', fr: 'FR', de: 'DE', es: 'ES' },
  );
});
