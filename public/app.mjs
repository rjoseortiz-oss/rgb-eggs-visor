import { animalTheme, effectsFor, isDivine, mutationStyle, rarityRank } from './card-effects.mjs';
import { setupRandomJoin } from './random-join.mjs';

const $ = id => document.getElementById(id);
const resultRoot = $('results');
const refreshButton = $('refresh');
const demo = new URLSearchParams(location.search).get('demo') === '1';
const joinPattern = /^roblox:\/\/experiences\/start\?placeId=[0-9]{1,20}&gameInstanceId=[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const modes = {
  scale: (a, b) => Number(isDivine(b.best.rarity)) - Number(isDivine(a.best.rarity)) || b.income - a.income,
  recent: (a, b) => b.stamp - a.stamp,
  rare: (a, b) => rarityRank(a.best.rarity) - rarityRank(b.best.rarity) || b.income - a.income,
  income: (a, b) => b.income - a.income,
};
const decimal = new Intl.NumberFormat('es', { maximumFractionDigits: 2 });
const quantity = new Intl.NumberFormat('es');
const time = new Intl.DateTimeFormat('es', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
let snapshot;
let serverOffset = 0;
let error;
let mode = 'scale';
let rendered;
let refreshing = false;
let connected = false;
let poll;
let lastRenderCycle;
const openGroups = new Set();

function node(tag, className, value) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (value != null) el.textContent = value;
  return el;
}

function money(value) {
  if (value == null) return '—';
  const units = [[1e15, 'Q'], [1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  const unit = units.find(([limit]) => Math.abs(value) >= limit);
  return `$${decimal.format(unit ? value / unit[0] : value)}${unit ? unit[1] : ''}/s`;
}

function cycleAt(now) {
  const anchor = snapshot?.anchor;
  return typeof anchor === 'number' ? anchor + Math.floor((now - anchor) / 300) * 300 : null;
}

function appNow() { return Date.now() / 1000 + serverOffset; }

function updateClock() {
  const now = appNow();
  const cycle = cycleAt(now);
  if (cycle == null) {
    $('timer').textContent = '--:--';
    $('progress').style.transform = 'scaleX(0)';
  } else {
    const remain = Math.max(0, Math.min(300, Math.ceil(cycle + 300 - now)));
    $('timer').textContent = `${String(Math.floor(remain / 60)).padStart(2, '0')}:${String(remain % 60).padStart(2, '0')}`;
    $('progress').style.transform = `scaleX(${Math.max(0, Math.min(1, (now - cycle) / 300))})`;
  }
  if (lastRenderCycle !== cycle) {
    lastRenderCycle = cycle;
    rendered = null;
    openGroups.clear();
    render();
  }
}

function mutationBadge(label) {
  const badge = node('span', 'mutation', label?.trim() || 'Base');
  badge.dataset.mutation = mutationStyle(label);
  return badge;
}

function joinButton(row, enabled, gold = false) {
  const join = node(enabled && joinPattern.test(row.join ?? '') ? 'a' : 'span', gold ? 'join join-gold' : 'join', 'JOIN');
  if (join.tagName === 'A') {
    join.href = row.join;
    join.setAttribute('aria-label', `Abrir Roblox para ${row.animal}`);
  } else {
    join.setAttribute('aria-disabled', 'true');
    join.title = demo ? 'Vista de prueba' : 'Reconecta al radar para unirte';
  }
  return join;
}

function sighting(row, enabled) {
  const line = node('div', effectsFor(row).luminous ? 'sighting high-income' : 'sighting');
  const info = node('div');
  const numbers = node('div', 'numbers');
  numbers.append(node('span', 'scale', `×${decimal.format(row.scale)}`), node('span', 'income', money(row.income)));
  const age = Math.max(0, Math.floor(appNow() - row.stamp));
  const label = age < 60 ? `Hace ${age} s` : `Hace ${Math.floor(age / 60)} min`;
  const detail = node('span', 'detail');
  detail.append(mutationBadge(row.mutation), node('span', 'age', label));
  info.append(numbers, detail);
  line.append(info, joinButton(row, enabled));
  return line;
}

function animalArt(row, prominent = false) {
  const art = node('div', prominent ? 'animal-art animal-art-large' : 'animal-art', '◇');
  art.setAttribute('aria-hidden', 'true');
  const slug = row.animal.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (slug) {
    const img = node('img');
    img.alt = '';
    img.loading = 'lazy';
    img.addEventListener('load', () => { if (art.firstChild?.nodeType === Node.TEXT_NODE) art.firstChild.remove(); });
    img.addEventListener('error', () => img.remove());
    img.src = `/assets/animals/${slug}.png`;
    art.append(img);
  }
  return art;
}

function cardTitle(row, crowned, large) {
  const title = node('div', 'card-info');
  title.append(node('h2', '', row.animal));
  if (large) {
    const chips = node('div', 'chips');
    chips.append(crowned ? node('span', 'divine-seal', '♛ DIVINO') : node('span', 'rarity', row.rarity));
    if (row.mutation?.trim() && row.mutation.toLowerCase() !== 'base') chips.append(mutationBadge(row.mutation));
    title.append(chips);
  }
  title.append(node('p', 'zone', row.zone));
  return title;
}

function hero(row, enabled, lead, luminous) {
  const { crowned } = effectsFor(row);
  const element = node('section', luminous ? 'hero hero-rainbow' : 'hero');
  if (lead) element.append(node('p', 'hero-label', '✧  MEJOR RESULTADO'));
  const header = node('div', 'card-header');
  header.append(animalArt(row, true), cardTitle(row, crowned, true));
  const stats = node('div', 'hero-stats');
  const scale = node('div', 'hero-stat');
  scale.append(node('span', 'stat-label', 'Multiplicador'), node('strong', 'scale', `×${decimal.format(row.scale)}`));
  const income = node('div', 'hero-stat');
  income.append(node('span', 'stat-label', 'Valor / seg'), node('strong', 'income', money(row.income)));
  stats.append(scale, income, joinButton(row, enabled, luminous));
  element.append(header, stats);
  return element;
}

function card(key, rows, enabled, lead) {
  const best = rows[0];
  const { crowned } = effectsFor(best);
  const luminous = rows.some(row => effectsFor(row).luminous);
  const theme = animalTheme(best.animal);
  const article = node('article', 'card');
  article.style.setProperty('--animal', theme.color);
  article.style.setProperty('--animal-rgb', theme.rgb);
  if (lead) {
    article.append(hero(best, enabled, lead, luminous));
    if (rows.length > 1) {
      const details = node('details', 'more');
      details.open = openGroups.has(key);
      details.append(node('summary', '', `${rows.length - 1} ${rows.length === 2 ? 'hallazgo más' : 'hallazgos más'}`));
      details.addEventListener('toggle', () => details.open ? openGroups.add(key) : openGroups.delete(key));
      for (const row of rows.slice(1)) details.append(sighting(row, enabled));
      article.append(details);
    }
    return article;
  }
  const summary = node('div', 'card-summary');
  const header = node('div', 'card-header');
  header.append(animalArt(best), cardTitle(best, crowned, false));
  header.append(crowned ? node('span', 'divine-seal compact-seal', '♛ DIVINO') : node('span', 'rarity', best.rarity));
  const compact = node('div', 'compact-result');
  compact.append(node('span', 'scale', `×${decimal.format(best.scale)}`), node('span', 'income', money(best.income)));
  summary.append(header, compact);
  const control = node('button', 'more-button', 'Detalles +');
  control.type = 'button';
  control.setAttribute('aria-label', `Detalles de ${best.animal}`);
  const detailPanel = node('div', 'expanded-card');
  let populated = false;
  function toggle(expanded) {
    article.classList.toggle('hero-rainbow', luminous && !expanded);
    summary.hidden = expanded;
    detailPanel.hidden = !expanded;
    control.setAttribute('aria-expanded', String(expanded));
    control.textContent = expanded ? 'Detalles −' : 'Detalles +';
    if (expanded) {
      openGroups.add(key);
      if (!populated) {
        populated = true;
        detailPanel.append(hero(best, enabled, lead, luminous));
        for (const row of rows.slice(1)) detailPanel.append(sighting(row, enabled));
      }
    } else { openGroups.delete(key); }
  }
  control.addEventListener('click', () => toggle(detailPanel.hidden));
  article.append(summary, detailPanel, control);
  toggle(openGroups.has(key));
  return article;
}

function render() {
  const now = appNow();
  const cycle = cycleAt(now);
  const live = snapshot?.mode === 'live' && connected;
  const rows = (snapshot?.rows ?? []).filter(row => row.stamp >= (cycle ?? now - 300));
  const status = !$('status').textContent ? '' : $('status').textContent;
  $('dot').dataset.state = demo ? 'demo' : live ? 'live' : error ? 'offline' : 'waiting';
  $('status').textContent = demo ? 'Vista de prueba' : live
    ? snapshot.responding === snapshot.expected ? 'Radar conectado' : `${snapshot.responding} de ${snapshot.expected} emisores activos`
    : error ?? 'Conectando al radar…';
  $('updated').textContent = snapshot?.generatedAt ? time.format(new Date(snapshot.generatedAt * 1000)) : '';
  $('total').textContent = snapshot ? quantity.format(rows.length === snapshot.rows.length ? snapshot.total : rows.length) : '—';
  const signature = [mode, live, Boolean(error), cycle, JSON.stringify(rows)].join('|');
  if (signature === rendered && status === $('status').textContent) return;
  rendered = signature;
  if (!rows.length) {
    const empty = $('empty-template').content.cloneNode(true);
    if (error && !demo) {
      empty.querySelector('h2').textContent = 'Radar sin conexión';
      empty.querySelector('p').textContent = 'Reintentaremos en unos segundos. También puedes pulsar Actualizar.';
    }
    resultRoot.replaceChildren(empty);
    return;
  }
  const groups = new Map();
  for (const row of rows) {
    const key = JSON.stringify([row.zone, row.animal, row.rarity]);
    if (groups.has(key)) groups.get(key).push(row);
    else groups.set(key, [row]);
  }
  const ranked = [...groups].map(([key, entries]) => {
    entries.sort((a, b) => b.scale - a.scale || (b.income ?? -1) - (a.income ?? -1) || b.stamp - a.stamp);
    return { key, entries, best: entries[0], income: Math.max(...entries.map(row => row.income ?? -1)), stamp: Math.max(...entries.map(row => row.stamp)) };
  }).sort((a, b) => modes[mode](a, b) || b.best.scale - a.best.scale || a.best.animal.localeCompare(b.best.animal, 'es'));
  resultRoot.replaceChildren(...ranked.map((item, index) => card(item.key, item.entries, live, index === 0)));
}

function schedule() {
  clearTimeout(poll);
  if (!document.hidden) poll = setTimeout(refresh, 8000);
}

async function refresh() {
  if (refreshing) return;
  refreshing = true;
  refreshButton.setAttribute('aria-busy', 'true');
  try {
    const response = await fetch(`/api/radar${demo ? '?demo=1' : ''}`, {
      cache: 'no-store', signal: AbortSignal.timeout(13000),
    });
    const data = await response.json();
    if (!response.ok || !Array.isArray(data.rows) || !Number.isFinite(data.generatedAt)) {
      throw new Error(data.error || 'El radar no respondió');
    }
    snapshot = data;
    serverOffset = data.generatedAt - Date.now() / 1000;
    connected = true;
    error = null;
  } catch (cause) {
    connected = false;
    error = cause?.name === 'TimeoutError' || cause instanceof TypeError ? 'Sin conexión con el radar' : cause.message;
  } finally {
    refreshing = false;
    refreshButton.removeAttribute('aria-busy');
    updateClock();
    render();
    schedule();
  }
}

document.querySelector('.filters').addEventListener('click', event => {
  const button = event.target.closest('button[data-mode]');
  if (!button) return;
  mode = button.dataset.mode;
  for (const item of document.querySelectorAll('.filters button')) item.setAttribute('aria-pressed', String(item === button));
  render();
});
refreshButton.addEventListener('click', refresh);
document.addEventListener('visibilitychange', () => { if (document.hidden) clearTimeout(poll); else refresh(); });
if (!demo) {
  setupRandomJoin($('random-join'), $('random-join-button'), $('random-join-status'));
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
}
setInterval(updateClock, 1000);
render();
refresh();
