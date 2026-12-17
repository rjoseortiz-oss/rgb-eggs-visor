const colors = {
  unicorn: '#efb6ff', kitsune: '#dfac78', nightflame: '#979dc8', archangel: '#f5c14f',
  'world burner': '#e05b4c', pegasus: '#ffdd97', 'skeleton horse': '#ff9738',
  'royal skywhale': '#ad80d2', 'celestial sunlion': '#9e78ff', 'starry fox': '#689df9',
  'obsidian rex': '#bda7ba', prismare: '#e3acfa', 'viridian prowler': '#76df58',
  abyssjaw: '#67c6b8', 'aurora stag': '#61dcf1', tideler: '#a985ff',
  'the abominable': '#75c6eb', frostbite: '#819eff', 'glacierhorn rhino': '#cdbd99',
  'pinecrest turtle': '#72b575', 'fractal frost': '#92d9ff',
};
const palette = ['#46d7a1', '#62b9ff', '#c07aff', '#ff8d69', '#ff5fa2', '#d6c55b', '#7b8cff', '#5dd6dd'];
const rarities = ['divine', 'eternal', 'secret', 'cosmic', 'mythic', 'legendary', 'epic', 'rare', 'uncommon', 'common'];

function normalized(value) {
  return String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();
}

export function isDivine(rarity) {
  return ['divine', 'divino'].includes(normalized(rarity));
}

export function effectsFor(row) {
  return { crowned: isDivine(row.rarity) && row.income > 50e9, luminous: row.income > 60e9 };
}

export function animalTheme(animal) {
  const key = normalized(animal);
  let hash = 0;
  for (const letter of key) hash = ((hash << 5) - hash + letter.codePointAt(0)) | 0;
  const color = Object.hasOwn(colors, key) ? colors[key] : palette[Math.abs(hash) % palette.length];
  const rgb = color.slice(1).match(/../g).map(part => Number.parseInt(part, 16));
  return { color, rgb: rgb.join(' ') };
}

export function mutationStyle(mutation) {
  const name = normalized(mutation);
  if (name.includes('rainbow') || name.includes('arcoiris')) return 'rainbow';
  if (name.includes('gold') || name.includes('oro') || name.includes('dorad')) return 'gold';
  if (name.includes('silver') || name.includes('plata')) return 'silver';
  return 'normal';
}

export function rarityRank(rarity) {
  const key = normalized(rarity);
  const rank = rarities.indexOf(isDivine(key) ? 'divine' : key === 'mythical' ? 'mythic' : key);
  return rank < 0 ? rarities.length : rank;
}
