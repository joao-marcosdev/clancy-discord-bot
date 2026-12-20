const { Player } = require('discord-player');
const { FFmpeg } = require('@discord-player/ffmpeg');

/**
 * Node 26 fix: FFmpeg is a Duplex that forwards writes to the ffmpeg process's
 * stdin by swapping in stdin's `write` method and write state. Newer Node
 * versions pipe chunks straight into `_write`, which FFmpeg never defined, so
 * every song failed with "The _write() method is not implemented". Sending
 * `_write` to stdin's own `_write` matches the shared write state.
 */
if (!Object.prototype.hasOwnProperty.call(FFmpeg.prototype, '_write')) {
  FFmpeg.prototype._write = function (chunk, encoding, callback) {
    return this._writer._write(chunk, encoding, callback);
  };
}
const { DefaultExtractors } = require('@discord-player/extractor');
const { YoutubeExtractor } = require('discord-player-youtubei');
const { DeezerExtractor } = require('discord-player-deezer');
const { buildNowPlaying } = require('./ui');
const { IDLE_LEAVE_MS } = require('./util');
const stats = require('./stats');

/**
 * Deezer only gives us metadata (its audio is encrypted). To play a Deezer
 * track we "bridge" it: the player looks the same song up on YouTube and
 * streams that instead — the same thing Spotify and Apple Music links do.
 */
class DeezerMetadataExtractor extends DeezerExtractor {
  async stream(info) {
    const result = await this.context.requestBridge(info, this);
    if (!result?.result) throw new Error('Não consegui encontrar esta música do Deezer no YouTube.');
    return result.result;
  }

  // Never act as a bridge target: we can't stream Deezer audio ourselves.
  async bridge() {
    return null;
  }
}

/**
 * The YouTube extractor only accepts `watch?v=` and `youtu.be` links, so a
 * plain playlist link (`youtube.com/playlist?list=...`) was rejected before
 * reaching its playlist loader. Accept those too.
 */
const YT_PLAYLIST = /^https?:\/\/(www\.|m\.)?youtube\.com\/(playlist|watch)\?(.*&)?list=/;
class YoutubeAnyLinkExtractor extends YoutubeExtractor {
  async validate(query, type) {
    if (typeof query === 'string' && YT_PLAYLIST.test(query)) return true;
    return super.validate(query, type);
  }
}

/**
 * Rewrites links so every extractor recognises them: YouTube Music, mobile and
 * Shorts links become regular youtube.com links (same video/playlist ids).
 */
function normalizeQuery(query) {
  const q = query.trim();
  if (!/^https?:\/\//i.test(q)) return q;
  try {
    const url = new URL(q);
    if (['music.youtube.com', 'm.youtube.com', 'youtube.com'].includes(url.hostname)) url.hostname = 'www.youtube.com';
    if (url.hostname === 'www.youtube.com' && url.pathname.startsWith('/shorts/')) {
      return `https://www.youtube.com/watch?v=${url.pathname.split('/')[2]}`;
    }
    if (url.hostname === 'www.youtube.com') {
      url.protocol = 'https:';
      // keep only the ids: extra params (si, feature...) make the resolver rewrite the link
      const list = url.searchParams.get('list');
      const v = url.searchParams.get('v');
      if (url.pathname === '/playlist' && list) return `https://www.youtube.com/playlist?list=${list}`;
      // A "Mix" (list=RD...) is an auto-generated radio the extractor returns
      // empty: play the video itself instead.
      if (url.pathname === '/watch' && v && list?.startsWith('RD')) return `https://www.youtube.com/watch?v=${v}`;
      if (url.pathname === '/watch' && v) return `https://www.youtube.com/watch?v=${v}${list ? `&list=${list}` : ''}`;
    }
    return url.toString();
  } catch {
    return q;
  }
}

/** The video id in a YouTube watch or youtu.be link, or null. */
function youtubeVideoId(query) {
  try {
    const url = new URL(query);
    if (url.hostname === 'youtu.be') return url.pathname.slice(1, 12) || null;
    if (/(^|\.)youtube\.com$/.test(url.hostname)) return url.searchParams.get('v');
  } catch {}
  return null;
}

/**
 * player.search with a fallback: when a YouTube link to a video inside a
 * playlist/mix comes back empty (private, unavailable or unsupported list),
 * search the video on its own.
 */
async function searchWithFallback(player, query, options) {
  const q = normalizeQuery(query);
  const result = await player.search(q, options);
  if (result.hasTracks()) return result;
  const id = youtubeVideoId(q);
  if (!id) return result;
  const single = `https://www.youtube.com/watch?v=${id}`;
  if (single === q) return result;
  return player.search(single, options);
}

async function createPlayer(client) {
  const player = new Player(client);

  // YouTube first: it is the source every metadata-only platform bridges to.
  await player.extractors.register(YoutubeAnyLinkExtractor, {
    cookie: process.env.YOUTUBE_COOKIE || undefined,
  });

  await player.extractors.loadMulti(DefaultExtractors, {
    'com.discord-player.spotifyextractor': {
      clientId: process.env.SPOTIFY_CLIENT_ID || null,
      clientSecret: process.env.SPOTIFY_CLIENT_SECRET || null,
    },
  });

  await player.extractors.register(DeezerMetadataExtractor, {});

  registerEvents(player);
  trackListening(player);
  require('./diagnostics').attach(player);
  return player;
}

function send(queue, payload) {
  const channel = queue.metadata?.channel;
  if (!channel) return;
  channel.send(payload).catch(() => {});
}

/**
 * Listening time for the /ranking: every 15 s, each person in the call while a
 * song is actually playing (not paused, not deafened) gets 15 s on that song
 * and its artist. Sampling handles skips, pauses and people joining/leaving
 * without tracking each event.
 */
const SAMPLE_MS = 15_000;
function trackListening(player) {
  setInterval(() => {
    for (const queue of player.nodes.cache.values()) {
      const track = queue.currentTrack;
      if (!track || !queue.isPlaying() || queue.node.isPaused() || !queue.channel) continue;
      for (const member of queue.channel.members.values()) {
        if (member.user.bot || member.voice.deaf) continue;
        stats.addListening(queue.guild.id, member.id, track, SAMPLE_MS);
      }
    }
  }, SAMPLE_MS).unref();

  player.events.on('playerStart', (queue, track) => {
    if (track.requestedBy) stats.addRequest(queue.guild.id, track.requestedBy.id);
  });
}

// Keeps the "now playing" panel's timer moving: every few seconds the panel of each playing
// queue is edited with the current position.
const TICK_MS = 5_000;
function startNowPlayingTicker(player) {
  setInterval(() => {
    for (const queue of player.nodes.cache.values()) {
      const msg = queue.metadata?.nowPlayingMessage;
      // Paused for IDLE_LEAVE_MS: leave the call, like when the queue ends.
      if (!queue.metadata) continue;
      if (queue.node.isPaused()) {
        queue.metadata.pausedSince ??= Date.now();
        if (Date.now() - queue.metadata.pausedSince >= IDLE_LEAVE_MS) {
          send(queue, `💤 Fiquei ${IDLE_LEAVE_MS / 60_000} minutos pausado, então saí da call. Use \`/tocar\` para me chamar de novo.`);
          queue.delete();
          continue;
        }
      } else {
        queue.metadata.pausedSince = null;
      }
      if (!msg || !queue.currentTrack) continue;
      // A paused panel is edited once (to show "Pausado", e.g. after /pausar) and then left alone.
      const paused = queue.node.isPaused();
      if (paused && queue.metadata.nowPlayingShownPaused) continue;
      if (queue.metadata.nowPlayingEditing) continue; // previous edit still in flight
      queue.metadata.nowPlayingShownPaused = paused;
      queue.metadata.nowPlayingEditing = true;
      msg.edit(buildNowPlaying(queue))
        .catch(() => { if (queue.metadata.nowPlayingMessage === msg) queue.metadata.nowPlayingMessage = null; })
        .finally(() => { queue.metadata.nowPlayingEditing = false; });
    }
  }, TICK_MS).unref();
}

function registerEvents(player) {
  startNowPlayingTicker(player);

  player.events.on('playerStart', async (queue, track) => {
    // Remove the previous "now playing" panel so the chat doesn't fill up.
    const old = queue.metadata?.nowPlayingMessage;
    if (old) old.delete().catch(() => {});

    const channel = queue.metadata?.channel;
    if (!channel) return;
    const msg = await channel.send(buildNowPlaying(queue, track)).catch(() => null);
    if (queue.metadata) queue.metadata.nowPlayingMessage = msg;
  });

  player.events.on('emptyQueue', (queue) => {
    send(queue, `✅ A fila acabou. Use \`/tocar\` para adicionar mais músicas; se nada tocar em ${IDLE_LEAVE_MS / 60_000} minutos, eu saio da call.`);
  });

  player.events.on('emptyChannel', (queue) => {
    send(queue, '👋 Todo mundo saiu da call, então eu saí também.');
  });

  player.events.on('disconnect', (queue) => {
    const old = queue.metadata?.nowPlayingMessage;
    if (old) old.delete().catch(() => {});
  });

  player.events.on('playerError', (queue, error, track) => {
    console.error(`[playerError] ${track?.title}:`, error);
    send(queue, `⚠️ Não consegui tocar **${track?.title ?? 'esta música'}**, pulando para a próxima.`);
  });

  player.events.on('error', (queue, error) => {
    console.error('[queueError]', error);
    send(queue, `⚠️ Erro no player: ${error.message}`);
  });
}

module.exports = { createPlayer, normalizeQuery, searchWithFallback, _startNowPlayingTicker: startNowPlayingTicker };
