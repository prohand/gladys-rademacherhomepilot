import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validateWidgetContent } from '@gladysassistant/integration-sdk';
import { OVERVIEW_WIDGET, WIDGET_ACTIONS } from '../src/capabilities/widget.js';
import { LANGUAGES } from '../src/i18n.js';
import { FakeHomePilot } from './helpers/fakeHomePilot.js';
import { discovered, startSync } from './helpers/setup.js';

function assertAllLanguages(message) {
  for (const language of LANGUAGES) {
    assert.equal(typeof message[language], 'string', `missing ${language}`);
    assert.ok(message[language].length > 0, `empty ${language}`);
  }
}

test('the widget content renders exactly as sent', async () => {
  const { gladys } = await startSync();
  const { success, data: ack } = await gladys.fake.widgetGet(OVERVIEW_WIDGET);
  assert.equal(success, true);
  const data = ack.content;
  assert.deepEqual(validateWidgetContent(data), []);
  const status = data.components.find((c) => c.type === 'status');
  const values = Object.fromEntries(status.items.map((i) => [i.label.en, i.value]));
  assert.deepEqual(values.HomePilot, {
    en: 'Connected',
    fr: 'Connecté',
    de: 'Verbunden',
    es: 'Conectado',
  });
  assert.equal(values['Open shutters'], '1 / 1');
  assert.equal(values.Firmware, '5.4.10');
  const buttons = data.components.filter((c) => c.type === 'button').map((c) => c.action.key);
  assert.deepEqual(buttons, [
    WIDGET_ACTIONS.OPEN_ALL,
    WIDGET_ACTIONS.CLOSE_ALL,
    WIDGET_ACTIONS.RUN_SCENE,
  ]);
});

test('the widget is valid while the hub is unreachable too', async () => {
  const hub = new FakeHomePilot();
  hub.reachable = false;
  const { gladys } = await startSync({ hub });
  const { data } = await gladys.fake.widgetGet(OVERVIEW_WIDGET);
  assert.deepEqual(validateWidgetContent(data.content), []);
});

test('widget buttons: close all, run a scene, unknown action', async () => {
  const { gladys, hub } = await startSync();
  const closed = await gladys.fake.widgetAction(OVERVIEW_WIDGET, WIDGET_ACTIONS.CLOSE_ALL, {});
  assert.equal(closed.success, true);
  assertAllLanguages(closed.data.message);
  assert.deepEqual(hub.commands, [{ did: '1', name: 'POS_DOWN_CMD' }]);

  const run = await gladys.fake.widgetAction(
    OVERVIEW_WIDGET,
    WIDGET_ACTIONS.RUN_SCENE,
    {},
    { values: { scene: 'Good night' } },
  );
  assert.equal(run.success, true);
  assert.deepEqual(
    hub.sceneActions.map((a) => a.sid),
    ['1'],
  );

  const unknown = await gladys.fake.widgetAction(OVERVIEW_WIDGET, 'dance', {});
  assert.equal(unknown.success, false);
});

test('scene actions resolve their declared outputs', async () => {
  const { gladys, hub } = await startSync();
  const outputs = async (key, fields) => {
    const ack = await gladys.fake.sceneAction(key, fields);
    assert.equal(ack.success, true);
    return ack.data.outputs;
  };
  assert.deepEqual(await outputs('run_homepilot_scene', { scene: '1' }), {
    executed: true,
    scene_name: 'Good night',
  });
  assert.deepEqual(await outputs('run_homepilot_scene', { scene: 'Nope' }), {
    executed: false,
    scene_name: '',
  });
  assert.deepEqual(
    await outputs('set_homepilot_scene_enabled', { scene: 'Sunrise', enabled: false }),
    { applied: true },
  );
  assert.deepEqual(hub.sceneActions.at(-1).value, false);
  assert.deepEqual(
    await outputs('set_automatic_mode', {
      device: discovered(gladys, 'Living room shutter').external_id,
      enabled: true,
    }),
    { applied: true },
  );
  assert.deepEqual(await outputs('move_all_covers', { direction: 'up' }), {
    moved: 1,
    failed: 0,
  });
});

test('configuration actions answer in every language', async () => {
  const { gladys } = await startSync();
  const tested = await gladys.fake.action('test_connection', {});
  assert.equal(tested.success, true);
  assertAllLanguages(tested.data.message);
  assert.match(tested.data.message.en, /9 device\(s\), 2 scene\(s\)/);
  const listed = (await gladys.fake.action('list_scenes', {})).data.message;
  assertAllLanguages(listed);
  assert.match(listed.fr, /1: Good night/);
  assert.doesNotMatch(listed.fr, /Sunrise/, 'automatic scenes are not offered');
});

test('test_connection explains a wrong address', async () => {
  const hub = new FakeHomePilot();
  hub.reachable = false;
  const { gladys } = await startSync({ hub });
  const { message } = (await gladys.fake.action('test_connection', {})).data;
  assertAllLanguages(message);
  assert.match(message.en, /cannot be reached/);
});

test('the configuration saved by the user restarts the link', async () => {
  const { gladys, sync } = await startSync({ config: { host: '' } });
  assert.equal(sync.connected, false);
  await gladys.fake.configUpdated({ host: '192.168.1.20' });
  assert.equal(sync.connected, true);
  assert.ok(gladys.fake.widgetRefreshes.length > 0, 'the widget is nudged');
});

test('a scan from Gladys reads the device list again', async () => {
  const { gladys, hub } = await startSync();
  const before = hub.calls.filter((c) => c === 'GET /devices').length;
  await gladys.fake.scanRequest();
  assert.equal(hub.calls.filter((c) => c === 'GET /devices').length, before + 1);
});
