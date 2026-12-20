const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const { QueueRepeatMode } = require('discord-player');

const COLOR = 0x5865f2;

const REPEAT_LABELS = {
  [QueueRepeatMode.OFF]: 'desligado',
  [QueueRepeatMode.TRACK]: 'música',
  [QueueRepeatMode.QUEUE]: 'fila',
  [QueueRepeatMode.AUTOPLAY]: 'autoplay',
};

const SOURCE_LABELS = {
  youtube: 'YouTube',
  spotify: 'Spotify',
  soundcloud: 'SoundCloud',
  apple_music: 'Apple Music',
  arbitrary: 'Outro',
};

function sourceName(track) {
  if (track.url?.includes('deezer.com')) return 'Deezer';
  return SOURCE_LABELS[track.source] ?? track.source ?? '—';
}

function controlRow(queue) {
  const paused = queue.node.isPaused();
  return new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('music:back').setEmoji('⏮️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('music:toggle')
      .setEmoji(paused ? '▶️' : '⏸️')
      .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('music:skip').setEmoji('⏭️').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('music:shuffle').setEmoji('🔀').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('music:stop').setEmoji('⏹️').setStyle(ButtonStyle.Danger),
  );
}

// Elapsed time, progress bar and a Discord timestamp counting down to the end of the song.
// The timestamp (<t:...:R>) is updated live by every Discord client, second by second;
// the bar and the elapsed time are refreshed by editing the panel (see startNowPlayingTicker).
function liveTime(queue, now = Date.now()) {
  const ts = queue.node.getTimestamp();
  if (!ts) return null;
  const bar = queue.node.createProgressBar({ length: 18, timecodes: false });
  const total = ts.total.value;
  if (!total || total === Infinity) return `🔴 Ao vivo • ${ts.current.label}`;
  const lines = [`\`${ts.current.label}\` ${bar ?? ''} \`${ts.total.label}\``];
  if (queue.node.isPaused()) lines.push('⏸️ Pausado');
  else lines.push(`termina <t:${Math.round((now + Math.max(0, total - ts.current.value)) / 1000)}:R>`);
  return lines.join('\n');
}

function buildNowPlaying(queue, track = queue.currentTrack) {
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: queue.node.isPaused() ? '⏸️ Pausado' : '🎶 Tocando agora' })
    .setTitle(track.title.slice(0, 256))
    .setURL(track.url)
    .setDescription(`por **${track.author || 'desconhecido'}**`)
    .addFields(
      { name: 'Duração', value: track.duration || '—', inline: true },
      { name: 'Fonte', value: sourceName(track), inline: true },
      { name: 'Pedida por', value: track.requestedBy ? `<@${track.requestedBy.id}>` : '—', inline: true },
      { name: 'Na fila', value: `${queue.tracks.size} música(s)`, inline: true },
      { name: 'Volume', value: `${queue.node.volume}%`, inline: true },
      { name: 'Repetir', value: REPEAT_LABELS[queue.repeatMode], inline: true },
    );

  if (track.thumbnail) embed.setThumbnail(track.thumbnail);

  if (track === queue.currentTrack) {
    const time = liveTime(queue);
    if (time) embed.addFields({ name: '⏱️ Tempo', value: time });
  }

  return { embeds: [embed], components: [controlRow(queue)] };
}

const PAGE_SIZE = 10;

function buildQueuePage(queue, page = 1) {
  const tracks = queue.tracks.toArray();
  const pages = Math.max(1, Math.ceil(tracks.length / PAGE_SIZE));
  page = Math.min(Math.max(1, page), pages);

  const start = (page - 1) * PAGE_SIZE;
  const lines = tracks
    .slice(start, start + PAGE_SIZE)
    .map((t, i) => `\`${start + i + 1}.\` [${t.title.slice(0, 60)}](${t.url}) — ${t.duration}`);

  const current = queue.currentTrack;
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle('📜 Fila')
    .setDescription(
      [
        current ? `**Tocando agora:** [${current.title}](${current.url}) — ${current.duration}` : '*Nada tocando.*',
        '',
        lines.length ? lines.join('\n') : '*A fila está vazia.*',
      ].join('\n').slice(0, 4096),
    )
    .setFooter({
      text: `Página ${page}/${pages} • ${tracks.length} música(s) • duração total ${queue.durationFormatted} • repetir: ${REPEAT_LABELS[queue.repeatMode]}`,
    });

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`queue:${page - 1}`)
      .setLabel('◀ Anterior')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page <= 1),
    new ButtonBuilder()
      .setCustomId(`queue:${page + 1}`)
      .setLabel('Próxima ▶')
      .setStyle(ButtonStyle.Secondary)
      .setDisabled(page >= pages),
  );

  return { embeds: [embed], components: pages > 1 ? [row] : [] };
}

function formatTotal(ms) {
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${String(m).padStart(2, '0')}min` : `${m}min ${String(s % 60).padStart(2, '0')}s`;
}

const PREVIEW_LINES = 15;

/**
 * Preview card for a playlist or album link: cover, name, owner, size, total
 * time and the first tracks. `action` is the headline, e.g. "Adicionada à fila".
 */
function buildPlaylistPreview(playlist, tracks, { action, user } = {}) {
  const lines = tracks
    .slice(0, PREVIEW_LINES)
    .map((t, i) => {
      // YouTube playlists often come without artist/duration: show only what exists
      const author = t.author && t.author !== '?' ? ` — *${t.author.slice(0, 30)}*` : '';
      const dur = t.duration && t.duration !== '0:00' && t.duration !== '00:00' ? ` \`${t.duration}\`` : '';
      return `\`${String(i + 1).padStart(2, ' ')}.\` ${t.title.slice(0, 55)}${author}${dur}`;
    });
  if (tracks.length > PREVIEW_LINES) lines.push(`*…e mais ${tracks.length - PREVIEW_LINES} música(s)*`);

  const totalMs = tracks.reduce((sum, t) => sum + (t.durationMS || 0), 0);
  const kind = playlist.type === 'album' ? 'Álbum' : 'Playlist';
  const source = sourceName({ url: playlist.url, source: playlist.source ?? tracks[0]?.source });

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: `📚 ${kind} • ${source}${action ? ` • ${action}` : ''}` })
    .setTitle((playlist.title || kind).slice(0, 256))
    .setDescription(lines.join('\n').slice(0, 4096) || '*Sem músicas.*')
    .addFields(
      { name: 'Músicas', value: String(tracks.length), inline: true },
      { name: 'Duração total', value: totalMs ? formatTotal(totalMs) : '—', inline: true },
      { name: 'Criada por', value: (playlist.author?.name || '—').slice(0, 100), inline: true },
    );
  if (/^https?:\/\//.test(playlist.url ?? '')) embed.setURL(playlist.url);
  const cover = playlist.thumbnail || tracks[0]?.thumbnail;
  if (/^https?:\/\//.test(cover ?? '')) embed.setThumbnail(cover);
  if (user) embed.setFooter({ text: `Pedida por ${user.displayName ?? user.username}`, iconURL: user.displayAvatarURL() });
  return embed;
}

module.exports = { liveTime, buildNowPlaying, buildQueuePage, buildPlaylistPreview, REPEAT_LABELS, COLOR };
