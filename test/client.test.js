import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HomePilotAuthError,
  HomePilotClient,
  HomePilotError,
  normalizeBaseUrl,
  saltPassword,
} from '../src/homepilot/client.js';
import { createHash } from 'node:crypto';
import { FakeHomePilot } from './helpers/fakeHomePilot.js';

const sha256Hex = (text) => createHash('sha256').update(text).digest('hex');

const client = (hub, password = '') =>
  new HomePilotClient({ host: '192.168.1.20', password, fetch: hub.fetch });

test('the address accepts an IP, a host name, a scheme and a port', () => {
  assert.equal(normalizeBaseUrl('192.168.1.20'), 'http://192.168.1.20');
  assert.equal(normalizeBaseUrl(' homepilot.local:8080 '), 'http://homepilot.local:8080');
  assert.equal(normalizeBaseUrl('http://192.168.1.20/devices'), 'http://192.168.1.20');
  assert.equal(normalizeBaseUrl('https://hp.example'), 'https://hp.example');
});

test('the address refuses empty values, other schemes and credentials', () => {
  assert.throws(() => normalizeBaseUrl(''), { code: 'NO_HOST' });
  assert.throws(() => normalizeBaseUrl('ftp://192.168.1.20'), { code: 'BAD_HOST' });
  assert.throws(() => normalizeBaseUrl('http://user:pwd@192.168.1.20'), { code: 'BAD_HOST' });
});

test('the password is salted like the HomePilot web interface does', () => {
  // sha256(salt + sha256(password)), hex: the reference value is computed
  // independently with `printf secret | sha256sum`, then salted.
  const inner = '2bb80d537b1da3e38bd30361aa855686bde0eacd7162fef6a25fe97bf527a25b';
  assert.equal(saltPassword('secret', ''), sha256Hex(inner));
  assert.match(saltPassword('secret', 'abc'), /^[0-9a-f]{64}$/);
  assert.notEqual(saltPassword('secret', 'abc'), saltPassword('secret', 'abd'));
});

test('a hub without password is used without login', async () => {
  const hub = new FakeHomePilot();
  const devices = await client(hub).getDevices();
  assert.equal(devices.length, hub.house.devices.length);
  assert.deepEqual(hub.calls, ['POST /authentication/password_salt', 'GET /devices']);
});

test('the newer firmware is detected by its /hp prefix', async () => {
  const hub = new FakeHomePilot({ prefix: '/hp' });
  const api = client(hub);
  await api.getDevices();
  assert.equal(api.prefix, '/hp');
  assert.deepEqual(hub.calls, [
    'POST /authentication/password_salt',
    'POST /hp/authentication/password_salt',
    'GET /hp/devices',
  ]);
});

test('a password-protected hub gets a salted login, then the cookie', async () => {
  const hub = new FakeHomePilot({ password: 'secret' });
  const api = client(hub, 'secret');
  await api.getDevices();
  await api.getStates();
  const logins = hub.requests.filter((r) => r.path === '/authentication/login');
  assert.equal(logins.length, 1, 'one login for the whole session');
  assert.equal(logins[0].body.password, saltPassword('secret', hub.salt));
  assert.equal(logins[0].body.password_salt, hub.salt);
  const read = hub.requests.find((r) => r.path === '/devices');
  assert.match(read.headers.Cookie, /^HPSESSION=s1$/);
  // The clear-text password never leaves the client.
  assert.ok(!JSON.stringify(hub.requests).includes('"secret"'));
});

test('an expired session logs in again and retries once', async () => {
  const hub = new FakeHomePilot({ password: 'secret' });
  const api = client(hub, 'secret');
  await api.getDevices();
  hub.sessions.clear(); // the hub rebooted
  await api.getDevices();
  assert.equal(hub.requests.filter((r) => r.path === '/authentication/login').length, 2);
});

test('a wrong or missing password is an authentication error', async () => {
  const hub = new FakeHomePilot({ password: 'secret' });
  await assert.rejects(client(hub, 'wrong').getDevices(), (err) => {
    assert.ok(err instanceof HomePilotAuthError);
    assert.equal(err.code, 'BAD_PASSWORD');
    return true;
  });
  await assert.rejects(client(hub, '').getDevices(), { code: 'PASSWORD_REQUIRED' });
});

test('an unreachable hub and a foreign device are told apart', async () => {
  const hub = new FakeHomePilot();
  hub.reachable = false;
  await assert.rejects(client(hub).getDevices(), (err) => {
    assert.ok(err instanceof HomePilotError);
    assert.equal(err.code, 'UNREACHABLE');
    return true;
  });
  const foreign = new HomePilotClient({
    host: '192.168.1.30',
    fetch: async () => new Response('<html></html>', { status: 404 }),
  });
  await assert.rejects(foreign.getDevices(), { code: 'NOT_HOMEPILOT' });
});

test('getStates merges actuators, sensors and transmitters by did', async () => {
  const hub = new FakeHomePilot();
  const states = await client(hub).getStates();
  assert.equal(states.size, 9);
  assert.equal(states.get('1').statusesMap.Position, 0);
  assert.equal(states.get('7').readings.temperature_primary, 2.5);
  assert.equal(states.get('9').batteryLow, false);
});

test('commands and scenes are sent as the HomePilot app sends them', async () => {
  const hub = new FakeHomePilot();
  const api = client(hub);
  await api.sendCommand('1', 'GOTO_POS_CMD', 40);
  await api.sendCommand('1', 'STOP_CMD');
  await api.executeScene('2');
  await api.setSceneEnabled('2', false);
  assert.deepEqual(hub.commands, [
    { did: '1', name: 'GOTO_POS_CMD', value: 40 },
    { did: '1', name: 'STOP_CMD' },
  ]);
  assert.deepEqual(hub.sceneActions, [
    { sid: '2', request_type: 'EXECUTESCENE', trigger_event: 'TRIGGER_SCENE_MANUALLY_EVT' },
    { sid: '2', request_type: 'SWITCHSCENE', trigger_event: 'SCENE_MODE_CMD', value: false },
  ]);
  const scenes = await api.getScenes();
  assert.deepEqual(
    scenes.map((s) => s.id),
    ['1', '2'],
  );
});

test('a refused command is an error', async () => {
  const api = new HomePilotClient({
    host: '192.168.1.20',
    fetch: async (url) =>
      url.endsWith('/password_salt')
        ? new Response('{"error_code":5007}', { status: 500 })
        : new Response('{"error_code":12}', { status: 200 }),
  });
  await assert.rejects(api.sendCommand('1', 'TURN_ON_CMD'), /refused TURN_ON_CMD/);
});
