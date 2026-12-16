const fs = require('node:fs');
const path = require('node:path');

/**
 * Listening statistics per server, stored in data/stats.json:
 * { [guildId]: { [userId]: { ms, requested, artists: { [key]: { name, ms } }, songs: { [key]: { title, artist, url, ms } } } } }
 * `ms` is time spent in the call while a song was playing (not deafened).
 */
const FILE = path.join(__dirname, '..', 'data', 'stats.json');
let cache = null;
let dirty = false;

function load() {
  if (cache) return cache;
  try {
    cache = JSON.parse(fs.readFileSync(FILE, 'utf8'));
  } catch (err) {
    if (err.code !== 'ENOENT') console.error('[stats] arquivo ilegível, começando vazio:', err.message);
    cache = {};
  }
  return cache;
}

function flush() {
  if (!dirty || !cache) return;
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  const tmp = `${FILE}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(cache));
  fs.renameSync(tmp, FILE);
  dirty = false;
}

// Save at most once a minute, and on shutdown.
setInterval(flush, 60_000).unref();
process.on('exit', flush);

const NOISE = /\s*[([](?:[^)\]]*\b(?:official|oficial|video|vídeo|clipe|clip|audio|áudio|lyrics?|letra|visuali[sz]er|hd|4k|remaster(?:ed)?|live|ao vivo|mv)\b[^)\]]*)[)\]]/gi;

function cleanText(s) {
  return (s || '').replace(NOISE, '').replace(/\s+/g, ' ').trim();
}

/** First artist name, without YouTube channel suffixes. */
function cleanArtist(s) {
  return cleanText(s)
    .replace(/\s*-\s*Topic$/i, '')
    .replace(/VEVO$/i, '')
    .replace(/\s*\b(official|oficial)\b.*$/i, '')
    .split(/\s*(?:,|&|\bfeat\.?|\bft\.?|\bx\b|\/)\s*/i)[0]
    .trim();
}

/**
 * Work out artist and song name. Spotify/Deezer/Apple give the artist in
 * `author`; YouTube videos usually have "Artist - Song" in the title and the
 * channel name in `author`.
 */
function identify(track) {
  const title = cleanText(track.cleanTitle || track.title);
  let artist = cleanArtist(track.author);
  let song = title;
  const dash = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
  if (track.source === 'youtube' && dash) {
    // Usually "Artist - Song"; when the channel's artist is on the right side
    // ("Song - Artist"), swap.
    const channel = keyOf(artist);
    const [left, right] = [dash[1], dash[2]];
    const songFirst = channel && keyOf(right).includes(channel) && !keyOf(left).includes(channel);
    artist = cleanArtist(songFirst ? right : left) || artist;
    song = (songFirst ? left : right).trim();
  }
  song = song.replace(/\s*[([](?:feat|ft)\.?[^)\]]*[)\]]/i, '').trim() || title;
  return { artist: artist || 'Desconhecido', song };
}

const keyOf = (s) => s.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function userEntry(guildId, userId) {
  const data = load();
  data[guildId] ??= {};
  data[guildId][userId] ??= { ms: 0, requested: 0, artists: {}, songs: {} };
  return data[guildId][userId];
}

/** Add listening time for one person on the current track. */
function addListening(guildId, userId, track, ms) {
  const { artist, song } = identify(track);
  const u = userEntry(guildId, userId);
  u.ms += ms;

  const ak = keyOf(artist);
  u.artists[ak] ??= { name: artist, ms: 0 };
  u.artists[ak].ms += ms;

  const sk = `${ak}|${keyOf(song)}`;
  u.songs[sk] ??= { title: song, artist, url: track.url, ms: 0 };
  u.songs[sk].ms += ms;
  dirty = true;
}

function addRequest(guildId, userId) {
  userEntry(guildId, userId).requested += 1;
  dirty = true;
}

const topOf = (obj, n) => Object.values(obj).sort((a, b) => b.ms - a.ms).slice(0, n);

function summary(userId, u) {
  return {
    userId,
    ms: u.ms,
    requested: u.requested,
    topArtists: topOf(u.artists, 5),
    topSongs: topOf(u.songs, 5),
  };
}

/** Everyone in the server who listened, most minutes first. */
function ranking(guildId) {
  const users = load()[guildId] ?? {};
  return Object.entries(users)
    .filter(([, u]) => u.ms > 0 || u.requested > 0)
    .map(([id, u]) => summary(id, u))
    .sort((a, b) => b.ms - a.ms || b.requested - a.requested);
}

module.exports = { addListening, addRequest, ranking, identify, flush };
