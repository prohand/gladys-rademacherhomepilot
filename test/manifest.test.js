// -----------------------------------------------------------------------------
// Consistency checks between `gladys-assistant-integration.json` and the code.
// The store indexer validates the manifest, but nothing there can know which
// handlers the code registers: these tests keep both sides in sync.
// -----------------------------------------------------------------------------

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { ACTIONS } from '../src/capabilities/actions.js';
import { SCENE_ACTIONS } from '../src/capabilities/scenes.js';
import { SCENE_TRIGGERS } from '../src/capabilities/triggers.js';
import { WIDGETS } from '../src/capabilities/widget.js';
import { DEFAULT_CONFIG, REFRESH_INTERVAL_BOUNDS } from '../src/config.js';
import { LANGUAGES } from '../src/i18n.js';

const read = async (path) => readFile(new URL(path, import.meta.url), 'utf8');
const manifest = JSON.parse(await read('../gladys-assistant-integration.json'));
const pkg = JSON.parse(await read('../package.json'));
const sources = (await read('../src/homepilot/sync.js')) + (await read('../src/app.js'));

const FIELD_TYPES = ['string', 'number', 'boolean', 'select', 'multi_select', 'secret', 'section'];

function allFields() {
  return [
    ...manifest.config_schema,
    ...(manifest.actions ?? []).flatMap((a) => a.fields ?? []),
    ...(manifest.widgets ?? []).flatMap((w) => w.settings ?? []),
    ...(manifest.scene_triggers ?? []).flatMap((t) => t.fields ?? []),
    ...(manifest.scene_actions ?? []).flatMap((a) => a.fields ?? []),
  ];
}

/** Every multi-language object of the manifest, with where it is. */
function texts(node, path = '') {
  if (Array.isArray(node)) {
    return node.flatMap((item, index) => texts(item, `${path}[${index}]`));
  }
  if (node === null || typeof node !== 'object') {
    return [];
  }
  if (typeof node.en === 'string') {
    return [{ path, text: node }];
  }
  return Object.entries(node).flatMap(([key, value]) => texts(value, `${path}.${key}`));
}

test('the catalog description holds 10 to 100 characters per language', () => {
  for (const language of LANGUAGES) {
    const length = manifest.description[language].length;
    assert.ok(length >= 10 && length <= 100, `${language}: ${length} characters`);
  }
});

test('every text of the manifest exists in English, French, German and Spanish', () => {
  for (const { path, text } of texts(manifest)) {
    for (const language of LANGUAGES) {
      assert.equal(typeof text[language], 'string', `${path}: no ${language}`);
      assert.ok(text[language].trim().length > 0, `${path}: empty ${language}`);
    }
  }
});

test('version, package.json and docker image agree', () => {
  assert.equal(manifest.version, pkg.version);
  assert.match(manifest.docker_image, new RegExp(`:${pkg.version.replaceAll('.', '\\.')}$`));
  assert.match(manifest.docker_image, /^ghcr\.io\/prohand\/gladys-rademacherhomepilot:/);
});

test('gladys_version covers every field declared (keywords, countries: 5.3.0)', () => {
  assert.equal(manifest.gladys_version, '>=5.3.0');
});

test('transports: HomePilot is reached on the LAN only', () => {
  // No public Rademacher cloud API: declaring "cloud" would show a "prefer
  // local" toggle that changes nothing.
  assert.deepEqual(manifest.transports, ['local']);
  assert.match(sources, /DEVICE_TRANSPORTS\.LOCAL/);
});

test('countries are unique ISO 3166-1 alpha-2 codes (1 to 20)', () => {
  const { countries } = manifest;
  assert.ok(countries.length >= 1 && countries.length <= 20);
  assert.equal(new Set(countries).size, countries.length);
  for (const country of countries) {
    assert.match(country, /^[A-Z]{2}$/);
  }
  assert.ok(countries.includes('DE'), 'Rademacher is a German brand');
});

test('keywords: 1 to 10 unique terms of 2 to 30 characters', () => {
  const keywords = manifest.keywords.map((k) => k.trim().toLowerCase());
  assert.ok(keywords.length >= 1 && keywords.length <= 10);
  assert.equal(new Set(keywords).size, keywords.length);
  for (const keyword of keywords) {
    assert.ok(keyword.length >= 2 && keyword.length <= 30, keyword);
  }
});

test('categories come from the store vocabulary', () => {
  const vocabulary = [
    'climate',
    'lighting',
    'energy',
    'security',
    'multimedia',
    'appliances',
    'environment',
    'protocols',
    'network',
    'notifications',
    'assistants',
    'services',
  ];
  assert.ok(manifest.categories.length >= 1 && manifest.categories.length <= 3);
  for (const category of manifest.categories) {
    assert.ok(vocabulary.includes(category), category);
  }
});

test('every field uses a type and a key the store accepts', () => {
  for (const field of allFields()) {
    assert.ok(FIELD_TYPES.includes(field.type), `${field.key}: type ${field.type}`);
    assert.match(field.key, /^[a-z0-9_]+$/);
    if (field.placeholder !== undefined) {
      assert.equal(typeof field.placeholder, 'object', `${field.key}: placeholder object`);
      assert.ok(['string', 'number', 'secret'].includes(field.type));
    }
    if (field.min !== undefined || field.max !== undefined) {
      assert.equal(field.type, 'number', `${field.key}: min/max are number-only`);
    }
  }
});

test('config_schema defaults mirror DEFAULT_CONFIG', () => {
  const fields = Object.fromEntries(manifest.config_schema.map((f) => [f.key, f]));
  for (const [key, value] of Object.entries(DEFAULT_CONFIG)) {
    assert.ok(fields[key], `${key} is not in config_schema`);
    if (fields[key].default !== undefined) {
      assert.equal(fields[key].default, value, `${key}: default`);
    }
  }
  assert.equal(fields.refresh_interval.min, REFRESH_INTERVAL_BOUNDS.min);
  assert.equal(fields.refresh_interval.max, REFRESH_INTERVAL_BOUNDS.max);
  assert.equal(fields.password.type, 'secret', 'the password is never shown back');
  assert.equal(fields.host.required, true);
});

test('every manifest action has a handler, and the other way round', () => {
  assert.deepEqual(manifest.actions.map((a) => a.key).sort(), Object.keys(ACTIONS).sort());
});

test('every scene action has a handler, and the other way round', () => {
  assert.deepEqual(
    manifest.scene_actions.map((a) => a.key).sort(),
    Object.keys(SCENE_ACTIONS).sort(),
  );
});

test('every widget has a handler, and the other way round', () => {
  assert.deepEqual(manifest.widgets.map((w) => w.key).sort(), Object.keys(WIDGETS).sort());
});

test('every trigger the code fires is declared, and the other way round', () => {
  assert.deepEqual(
    manifest.scene_triggers.map((t) => t.key).sort(),
    Object.values(SCENE_TRIGGERS).sort(),
  );
  for (const key of Object.keys(SCENE_TRIGGERS)) {
    assert.match(sources, new RegExp(`SCENE_TRIGGERS\\.${key}`), `${key} is never fired`);
  }
});

test('the event data keys a trigger sends are declared as fields or variables', () => {
  const sent = {
    remote_button_pressed: ['device', 'device_name', 'channel'],
    cover_obstruction: ['device', 'device_name', 'kind'],
    connection_changed: ['state'],
  };
  for (const trigger of manifest.scene_triggers) {
    const declared = new Set([
      ...(trigger.fields ?? []).map((f) => f.key),
      ...(trigger.variables ?? []).map((v) => v.key),
    ]);
    for (const key of sent[trigger.key]) {
      assert.ok(declared.has(key), `${trigger.key}: "${key}" is dropped by the core`);
    }
  }
});

test('the user documentation exists in the four languages', async () => {
  for (const language of LANGUAGES) {
    const text = await read(`../docs/${language}.md`);
    assert.ok(text.length >= 300, `docs/${language}.md is too short`);
  }
});
