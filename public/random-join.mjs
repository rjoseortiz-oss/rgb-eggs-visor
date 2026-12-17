const placeId = '107778070777162';
const serverID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const refreshMs = 15_000;
const historyMs = 15 * 60_000;
const historyKey = 'rgb-eggs-recent-random-joins';

function getHistory() {
  try {
    const value = JSON.parse(localStorage.getItem(historyKey) || '[]');
    return Array.isArray(value) ? value.slice(0, 20).filter(row => serverID.test(row?.id ?? '') && Number.isFinite(row.at)) : [];
  } catch { return []; }
}

export function setupRandomJoin(panel, button, status) {
  const recent = getHistory();
  let servers = [];
  let freshUntil = 0;
  let loading = false;
  let timer;
  panel.hidden = false;

  function candidates() {
    const cutoff = Date.now() - historyMs;
    return servers.filter(server => !recent.some(row => row.id === server.id && row.at > cutoff));
  }

  async function refresh() {
    if (loading || document.hidden) return;
    clearTimeout(timer);
    loading = true;
    button.setAttribute('aria-busy', 'true');
    try {
      const response = await fetch('/api/random-servers', { cache: 'no-store', signal: AbortSignal.timeout(9000) });
      if (!response.ok) throw new Error('Server list unavailable');
      const data = await response.json();
      if (!Array.isArray(data.servers)) throw new Error('Invalid server list');
      servers = data.servers.filter(row => serverID.test(row?.id ?? '') && Number.isInteger(row.ping) && row.ping > 0 && row.ping <= 100);
      freshUntil = Date.now() + refreshMs;
      status.textContent = candidates().length ? '1 jugador · Hasta 100 ms' : servers.length
        ? 'Esperando servidores nuevos' : 'Sin servidores de 1 jugador y hasta 100 ms';
    } catch {
      freshUntil = 0;
      status.textContent = 'No se pudo consultar Roblox. Toca para reintentar.';
    } finally {
      loading = false;
      button.removeAttribute('aria-busy');
      if (!document.hidden) timer = setTimeout(refresh, refreshMs);
    }
  }

  button.addEventListener('click', () => {
    const available = candidates();
    if (Date.now() >= freshUntil || !available.length) {
      if (!loading) status.textContent = 'Buscando servidores…';
      refresh();
      return;
    }
    const server = available[Math.floor(Math.random() * available.length)];
    recent.unshift({ id: server.id, at: Date.now() });
    recent.length = Math.min(recent.length, 20);
    try { localStorage.setItem(historyKey, JSON.stringify(recent)); } catch { /* Keep the history in memory. */ }
    status.textContent = `1 jugador · ${server.ping} ms según Roblox`;
    // Launch synchronously from the tap so Safari retains the user gesture.
    location.href = `roblox://experiences/start?placeId=${placeId}&gameInstanceId=${server.id}`;
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearTimeout(timer);
    else refresh();
  });
  status.textContent = 'Buscando servidores…';
  refresh();
}
