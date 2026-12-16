const fs = require('node:fs');
const path = require('node:path');

/**
 * Saved playlists, stored per server in data/playlists.json:
 * { [guildId]: { [lowercaseName]: { name, ownerId, createdAt, tracks: [{ title, author, url, duration }] } } }
 */
const FILE = path.join(__dirname, '..', 'data', 'playlists.json');
const MAX_TRACKS = 500;
const MAX_PER_GUILD = 100;

let cache = null;

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[playlists] arquivo ilegível, começando vazio:', err.message);
    cache = {};
  }
  return cache;
}

function save() {
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache, null, 2));
  fs.renameSync(tmp, FILE); // atomic replace: a crash never leaves a half-written file
}

const key = (name) => name.trim().toLowerCase();

function guildLists(guildId) {
  const data = load();
  data[guildId] ??= {};
  return data[guildId];
}

function list(guildId) {
  return Object.values(guildLists(guildId));
}

function get(guildId, name) {
  return guildLists(guildId)[key(name)] ?? null;
}

function create(guildId, name, ownerId) {
  const lists = guildLists(guildId);
  if (lists[key(name)]) throw new Error(`Já existe uma playlist chamada **${name}**.`);
  if (Object.keys(lists).length >= MAX_PER_GUILD) throw new Error(`Este servidor já tem ${MAX_PER_GUILD} playlists.`);
  lists[key(name)] = { name: name.trim(), ownerId, createdAt: new Date().toISOString(), tracks: [] };
  save();
  return lists[key(name)];
}

function remove(guildId, name) {
  delete guildLists(guildId)[key(name)];
  save();
}

function toStored(track) {
  return { title: track.title, author: track.author, url: track.url, duration: track.duration };
}

function addTracks(guildId, name, tracks) {
  const pl = get(guildId, name);
  if (!pl) throw new Error(`Playlist **${name}** não encontrada.`);
  const room = MAX_TRACKS - pl.tracks.length;
  if (room <= 0) throw new Error(`A playlist já tem o máximo de ${MAX_TRACKS} músicas.`);
  const added = tracks.slice(0, room).map(toStored);
  pl.tracks.push(...added);
  save();
  return { added: added.length, skipped: tracks.length - added.length };
}

function removeTrack(guildId, name, position) {
  const pl = get(guildId, name);
  if (!pl) throw new Error(`Playlist **${name}** não encontrada.`);
  if (position < 1 || position > pl.tracks.length) throw new Error(`Posição inválida (1 a ${pl.tracks.length}).`);
  const [removed] = pl.tracks.splice(position - 1, 1);
  save();
  return removed;
}

module.exports = { list, get, create, remove, addTracks, removeTrack, MAX_TRACKS };
