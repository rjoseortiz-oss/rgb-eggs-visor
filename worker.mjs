const directoryRoot = 'https://raw.githubusercontent.com/rjoseortiz-oss/rgb-eggs-visor/canal/canal.json';
const directoryAPI = 'https://api.github.com/repos/rjoseortiz-oss/rgb-eggs-visor/contents/canal.json?ref=canal';
const emitterID = /^[a-f0-9]{32}$/;
const invitationPattern = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com\/#([A-Za-z0-9_-]{43})$/;
const joinPattern = /^roblox:\/\/experiences\/start\?placeId=[0-9]{1,20}&gameInstanceId=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const randomJoinPlace = '107778070777162';
const publicServersURL = `https://games.roblox.com/v1/games/${randomJoinPlace}/servers/Public?sortOrder=Asc&excludeFullGames=true&limit=100`;
const period = 300;
const maxRows = 350;

function json(value, status = 200) {
  return Response.json(value, {
    status,
    headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' },
  });
}

async function readJSON(fetcher, url, limit, headers = {}) {
  let response;
  try {
    response = await fetcher(url, {
      redirect: 'manual',
      headers: { Accept: 'application/json', 'Cache-Control': 'no-cache', ...headers },
      signal: AbortSignal.timeout(7000),
    });
  } catch (error) {
    throw new Error(error?.name === 'TimeoutError' ? 'timeout' : 'transport');
  }
  if (!response.ok) throw new Error(`http-${response.status}`);
  if (Number(response.headers.get('Content-Length')) > limit) throw new Error('body-limit');
  if (!response.body) throw new Error('no-body');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  let text = '';
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) throw new Error('body-limit');
      text += decoder.decode(value, { stream: true });
    }
    return JSON.parse(text + decoder.decode());
  } finally {
    await reader.cancel().catch(() => {});
  }
}

function parseDirectory(body, allowed, now) {
  const entries = new Map();
  for (const id of allowed) {
    if (!Object.hasOwn(body?.channels ?? {}, id)) continue;
    const row = body.channels[id];
    if (!Number.isFinite(row?.updated) || row.updated > now + 120 || row.updated < now - 7200) continue;
    const invitation = typeof row.channel === 'string' && invitationPattern.exec(row.channel);
    if (invitation) entries.set(id, { channel: row.channel, updated: row.updated });
  }
  return entries;
}

async function discover(fetcher, allowed, now) {
  const bucket = Math.floor(now / 30);
  const candidates = [[`${directoryRoot}?t=${bucket}`, false], [`${directoryAPI}&t=${bucket}`, true], [directoryRoot, false]];
  const parsed = await Promise.allSettled(candidates.map(async ([url, api]) => {
    let value = await readJSON(fetcher, url, api ? 20_000 : 8192);
    if (api) {
      if (typeof value.content !== 'string') throw new Error('Manifiesto inválido');
      const bytes = Uint8Array.from(atob(value.content.replace(/\s+/g, '')), (char) => char.charCodeAt(0));
      if (bytes.length > 8192) throw new Error('Manifiesto demasiado grande');
      value = JSON.parse(new TextDecoder().decode(bytes));
    }
    return parseDirectory(value, allowed, now);
  }));
  const newest = new Map();
  const available = parsed.filter(result => result.status === 'fulfilled');
  if (!available.length) throw new Error(`directory:${parsed.map(x => upstreamCode(x.reason)).join(',')}`);
  for (const { value } of available) {
    for (const [id, entry] of value) {
      if (!newest.has(id) || newest.get(id).updated < entry.updated) newest.set(id, entry);
    }
  }
  return newest;
}

function upstreamCode(error) {
  const code = error?.message;
  return /^(?:timeout|transport|http-\d{3}|body-limit|no-body)$/.test(code) ? code : 'invalid-response';
}

async function readEmitter(fetcher, invitation) {
  const match = invitationPattern.exec(invitation);
  if (!match) throw new Error('Invitación no válida');
  const endpoint = new URL('/resultados', invitation);
  return readJSON(fetcher, endpoint, 2_000_000, { Authorization: `Bearer ${match[1]}` });
}

export function mergeFeeds(feeds, now) {
  const valid = feeds.filter(feed => feed?.v === 1 && Array.isArray(feed.groups));
  const anchors = valid.map(feed => feed.anchor).filter(value => Number.isFinite(value) && value > 0 && value <= now + 120);
  const anchor = anchors.length ? Math.max(...anchors) : null;
  const cutoff = anchor == null ? now - period : anchor + Math.floor((now - anchor) / period) * period;
  const sightings = new Map();
  for (const feed of valid) {
    for (const item of feed.groups) {
      if (!Array.isArray(item) || item.length !== 2) continue;
      const [group, rows] = item;
      if (!Array.isArray(group) || group.length !== 3 || !group.every(s => typeof s === 'string' && s.length > 0 && s.length <= 160) || !Array.isArray(rows)) continue;
      const [zone, animal, rarity] = group;
      for (const row of rows) {
        if (!Array.isArray(row) || row.length !== 6) continue;
        const [scale, income, mutation, nest, stamp, join] = row;
        if (!Number.isFinite(scale) || scale <= 0 || scale > 100_000 || (income != null && !Number.isFinite(income)) ||
            typeof mutation !== 'string' || mutation.length > 180 || typeof nest !== 'string' || nest.length > 120 ||
            !Number.isFinite(stamp) || stamp < cutoff || stamp > now + 30 || typeof join !== 'string' || !joinPattern.test(join)) continue;
        const key = JSON.stringify([group, nest, join, scale, mutation]);
        if ((sightings.get(key)?.stamp ?? 0) >= stamp) continue;
        sightings.set(key, { zone, animal, rarity, scale, income: income ?? null, mutation, nest, stamp, join });
      }
    }
  }
  const rows = [...sightings.values()].sort((a, b) => b.stamp - a.stamp);
  return { anchor, total: rows.length, rows: rows.slice(0, maxRows), responding: valid.length };
}

function demo(now) {
  const anchor = now - now % period;
  return {
    anchor, total: 6, responding: 0, expected: 0, generatedAt: now, mode: 'demo',
    rows: [
      ['Sky Sanctuary', 'Celestial Sunlion', 'Divine', 4.25, 140e9, 'Silver', 4],
      ['Deep Ocean', 'Abyssjaw', 'Eternal', 3.55, 83e9, 'Rainbow', 7],
      ['Tundra', 'Fractal Frost', 'Divine', 3.12, 55e9, 'Gold', 12],
      ['Volcanic Core', 'Nightflame', 'Divine', 2.87, 50e9, 'Base', 17],
      ['Tundra', 'Frostbite', 'Eternal', 3.04, 60e9, 'Base', 21],
      ['Sky Sanctuary', 'Celestial Sunlion', 'Divine', 2.54, 31.2e9, 'Base', 25],
    ].map(([zone, animal, rarity, scale, income, mutation, age]) => ({
      zone, animal, rarity, scale, income, mutation, nest: '', stamp: Math.max(anchor, now - age), join: null,
    })),
  };
}

export function createRadar(fetcher = (url, options) => globalThis.fetch(url, options), clock = () => Date.now()) {
  const cache = new Map();
  let publicServers;

  async function loadPublicServers(now) {
    if (publicServers && now < publicServers.expires) return publicServers;
    let value;
    let status = 200;
    try {
      const upstream = await readJSON(fetcher, publicServersURL, 300_000);
      if (!Array.isArray(upstream?.data)) throw new Error('Invalid server listing');
      const servers = new Map();
      for (const row of upstream.data) {
        const id = typeof row?.id === 'string' ? row.id.toLowerCase() : '';
        if (row?.playing !== 1 || !Number.isInteger(row.maxPlayers) || row.maxPlayers < 2 ||
            !Number.isInteger(row.ping) || row.ping < 1 || row.ping > 100 ||
            !joinPattern.test(`roblox://experiences/start?placeId=${randomJoinPlace}&gameInstanceId=${id}`)) continue;
        if (!servers.has(id) || row.ping < servers.get(id).ping) servers.set(id, { id, ping: row.ping });
      }
      value = { servers: [...servers.values()].sort((a, b) => a.ping - b.ping), generatedAt: now };
    } catch {
      value = { error: 'La lista de servidores de Roblox no está disponible' };
      status = 503;
    }
    publicServers = { value, status, expires: now + 12 };
    return publicServers;
  }

  async function load(allowed, now, previous) {
    let feeds = previous?.directory;
    if (!feeds || now - previous.discoveredAt >= 30) {
      try {
        feeds = await discover(fetcher, allowed, now);
        previous.directory = feeds;
        previous.discoveredAt = now;
      } catch (error) {
        if (!feeds?.size || now - previous.discoveredAt >= 90) throw error;
      }
    }
    if (!feeds.size) throw new Error('No hay un emisor activo para este visor');
    const settled = await Promise.allSettled([...feeds.values()].map(({ channel }) => readEmitter(fetcher, channel)));
    const merged = mergeFeeds(settled.filter(x => x.status === 'fulfilled').map(x => x.value), now);
    if (!merged.responding) {
      previous.discoveredAt = Math.min(previous.discoveredAt, now - 25);
      throw new Error(`emitter:${settled.map(x => upstreamCode(x.reason)).join(',')}`);
    }
    return { ...merged, expected: feeds.size, generatedAt: now, mode: 'live' };
  }

  return async (request, env) => {
    const { pathname, searchParams } = new URL(request.url);
    if (pathname !== '/api/radar' && pathname !== '/api/random-servers') {
      return pathname.startsWith('/api/') || !env.ASSETS ? json({ error: 'Página no disponible' }, 404) : env.ASSETS.fetch(request);
    }
    if (request.method !== 'GET') return json({ error: 'Método no disponible' }, 405);
    const now = Math.floor(clock() / 1000);
    if (pathname === '/api/random-servers') {
      const { value, status } = await loadPublicServers(now);
      return json(value, status);
    }
    if (searchParams.get('demo') === '1') return json(demo(now));
    const allowed = [...new Set((env.EMITTER_IDS ?? '').split(',').map(s => s.trim()).filter(id => emitterID.test(id)))].sort().slice(0, 8);
    if (!allowed.length) return json({ error: 'Este visor todavía no tiene un emisor configurado' }, 503);
    const key = allowed.join(',');
    if (!cache.has(key)) cache.set(key, { discoveredAt: 0, expires: 0 });
    const entry = cache.get(key);
    if (entry.value && now < entry.expires) return json(entry.value);
    try {
      // Share completed data only. Workers cannot share pending network I/O between requests.
      const value = await load(allowed, now, entry);
      entry.value = value;
      entry.expires = now + 5;
      return json(value);
    } catch (error) {
      if (error.message.startsWith('No hay un emisor')) return json({ error: error.message }, 503);
      const detail = /^(?:directory|emitter):[a-z0-9,-]+$/.test(error.message) ? error.message : 'unavailable';
      return json({ error: 'Sin conexión con el radar', detail }, 503);
    }
  };
}

export default { fetch: createRadar() };
