import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRadar, mergeFeeds } from './worker.mjs';
import { animalTheme, effectsFor, mutationStyle } from './public/card-effects.mjs';

const ACTIVE_ID = 'a'.repeat(32);
const OTHER_ID = 'b'.repeat(32);
const activeToken = 'A'.repeat(43);
const otherToken = 'B'.repeat(43);
const now = 1_800_000_044;
const join = 'roblox://experiences/start?placeId=1234&gameInstanceId=10000000-0000-4000-8000-000000000001';
const row = [3, 1234, 'Base', 'nido', now - 10, join];
const feed = rows => ({ v: 1, anchor: now - 44, groups: [[['Tundra', 'Frostbite', 'Eternal'], rows]] });

test('deduplicates across sources, ignores last-cycle results, and rejects unsafe links', () => {
  const output = mergeFeeds([
    feed([row, [3, 1234, 'Base', 'old', now - 60, join], [3, 1, 'Base', 'bad', now, 'https://example.com/']]),
    feed([[3, 1234, 'Base', 'nido', now - 4, join]]),
  ], now);
  assert.equal(output.responding, 2);
  assert.equal(output.total, 1);
  assert.equal(output.rows[0].stamp, now - 4);
});

test('resolves only the configured emitter, recovers from GitHub API limits, and keeps invitations server-side', async () => {
  let queried = 0;
  const mock = async (request, init) => {
    const url = new URL(request);
    if (url.hostname === 'api.github.com') return new Response(null, { status: 403 });
    if (url.hostname === 'raw.githubusercontent.com') return Response.json({ channels: {
      [ACTIVE_ID]: { updated: now - 1, channel: `https://own.trycloudflare.com/#${activeToken}` },
      [OTHER_ID]: { updated: now - 1, channel: `https://other.trycloudflare.com/#${otherToken}` },
    } });
    assert.equal(url.href, 'https://own.trycloudflare.com/resultados');
    assert.equal(init.headers.Authorization, `Bearer ${activeToken}`);
    assert.equal(init.redirect, 'manual');
    queried++;
    return Response.json(feed([row]));
  };
  const handle = createRadar(mock, () => now * 1000);
  const request = new Request('http://localhost/api/radar');
  const response = await handle(request, { EMITTER_IDS: ACTIVE_ID });
  assert.equal(response.status, 200);
  const body = await response.text();
  assert.equal(JSON.parse(body).total, 1);
  assert.equal(JSON.parse(body).expected, 1);
  assert.ok(!body.includes(activeToken) && !body.includes(otherToken) && !body.includes('trycloudflare.com'));
  await handle(request, { EMITTER_IDS: ACTIVE_ID });
  assert.equal(queried, 1);
});

test('the demo does not connect to any upstream or create live JOIN buttons', async () => {
  const handle = createRadar(() => { throw new Error('unexpected network request'); }, () => now * 1000);
  const response = await handle(new Request('http://localhost/api/radar?demo=1'), {});
  const body = await response.json();
  assert.equal(body.mode, 'demo');
  assert.ok(body.rows.every(result => result.join === null));
});

test('rejects a redirected emitter response without forwarding its authorization', async () => {
  let emitterRequests = 0;
  const handle = createRadar(async (request, options) => {
    const url = new URL(request);
    if (url.hostname === 'api.github.com') return new Response(null, { status: 403 });
    if (url.hostname === 'raw.githubusercontent.com') return Response.json({ channels: {
      [ACTIVE_ID]: { updated: now, channel: `https://own.trycloudflare.com/#${activeToken}` },
    } });
    assert.equal(url.hostname, 'own.trycloudflare.com');
    assert.equal(options.redirect, 'manual');
    emitterRequests++;
    return Response.redirect('https://example.com/');
  }, () => now * 1000);
  const response = await handle(new Request('http://localhost/api/radar'), { EMITTER_IDS: ACTIVE_ID });
  assert.equal(response.status, 503);
  const body = await response.json();
  assert.equal(body.detail, 'emitter:http-302');
  assert.equal(emitterRequests, 1);
});

test('the production fetch adapter supplies the Worker global as the receiver', async t => {
  const fetchMock = t.mock.method(globalThis, 'fetch', async function (request) {
    assert.equal(this, globalThis);
    const url = new URL(request);
    if (url.hostname === 'api.github.com') return new Response(null, { status: 403 });
    if (url.hostname === 'raw.githubusercontent.com') return Response.json({ channels: {
      [ACTIVE_ID]: { updated: now, channel: `https://own.trycloudflare.com/#${activeToken}` },
    } });
    return Response.json(feed([row]));
  });
  const handle = createRadar(undefined, () => now * 1000);
  const response = await handle(new Request('http://localhost/api/radar'), { EMITTER_IDS: ACTIVE_ID });
  assert.equal(response.status, 200);
  assert.equal(fetchMock.mock.callCount(), 4);
});

test('random JOIN keeps only public servers with one player and a Roblox ping from 1 to 100 ms', async () => {
  const id = index => `10000000-0000-4000-8000-${String(index).padStart(12, '0')}`;
  const fixture = (index, playing, ping, maxPlayers = 7) => ({ id: id(index), playing, maxPlayers, ping, playerTokens: ['omit'] });
  let calls = 0;
  const handle = createRadar(async (input, options) => {
    const url = new URL(input);
    assert.equal(url.host, 'games.roblox.com');
    assert.equal(url.pathname, '/v1/games/107778070777162/servers/Public');
    assert.equal(options.headers.Authorization, undefined);
    calls++;
    return Response.json({ data: [
      fixture(1, 1, 100), fixture(2, 1, 38), fixture(2, 1, 42), fixture(3, 1, 101),
      fixture(4, 2, 20), fixture(5, 0, 20), fixture(6, 1, 0), fixture(7, 1, 20, 1), { ...fixture(8, 1, 20), id: 'invalid' },
    ] });
  }, () => now * 1000);
  const request = new Request('http://localhost/api/random-servers');
  const response = await handle(request, {});
  assert.equal(response.status, 200);
  assert.deepEqual((await response.json()).servers, [{ id: id(2), ping: 38 }, { id: id(1), ping: 100 }]);
  await handle(request, {});
  assert.equal(calls, 1);
});

test('matches the desktop Divino and rainbow thresholds, including exact boundaries', () => {
  assert.deepEqual(effectsFor({ rarity: 'Divino', income: 50e9 }), { crowned: false, luminous: false });
  assert.deepEqual(effectsFor({ rarity: 'Divine', income: 55e9 }), { crowned: true, luminous: false });
  assert.deepEqual(effectsFor({ rarity: 'Eternal', income: 60e9 }), { crowned: false, luminous: false });
  assert.deepEqual(effectsFor({ rarity: 'Eternal', income: 61e9 }), { crowned: false, luminous: true });
  assert.deepEqual(effectsFor({ rarity: 'Divine', income: 140e9 }), { crowned: true, luminous: true });
  assert.equal(animalTheme('Fractal Frost').color, '#92d9ff');
  assert.equal(mutationStyle('Rainbow'), 'rainbow');
});
