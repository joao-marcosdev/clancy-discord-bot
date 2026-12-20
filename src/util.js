const { MessageFlags } = require('discord.js');

const BOT_NAME = 'Clancy';

/** How long the bot stays in the call with nothing playing (queue ended or paused) before leaving. */
const IDLE_LEAVE_MS = 15 * 60_000;

/** Options for every new guild queue. */
function nodeOptions(interaction) {
  return {
    metadata: { channel: interaction.channel, nowPlayingMessage: null },
    volume: Number(process.env.DEFAULT_VOLUME) || 80,
    selfDeaf: true,
    leaveOnEmpty: true,
    leaveOnEmptyCooldown: 60_000,
    leaveOnEnd: true,
    leaveOnEndCooldown: IDLE_LEAVE_MS,
    leaveOnStop: true,
    bufferingTimeout: 15_000,
    maxSize: 1000,
  };
}

/**
 * Check that the member is in a voice channel and, if the bot is already
 * connected in this server, that they are in the same one.
 * Returns an error message, or null when everything is fine.
 */
function voiceError(interaction, player, { needQueue = false } = {}) {
  const memberChannel = interaction.member?.voice?.channel;
  const queue = player.nodes.get(interaction.guildId);
  const botChannel = queue?.channel ?? interaction.guild.members.me?.voice?.channel;

  if (!memberChannel) return '🔇 Entre em um canal de voz primeiro.';
  if (botChannel && botChannel.id !== memberChannel.id) {
    return `🎧 Eu já estou tocando em <#${botChannel.id}>. Entre lá para controlar a música.`;
  }
  if (needQueue && (!queue || !queue.currentTrack)) return '🤷 Não tem nada tocando agora.';
  return null;
}

function ephemeral(content) {
  return { content, flags: MessageFlags.Ephemeral };
}

/**
 * Put tracks in the guild's queue (creating it and joining the call if
 * needed) and start playback if nothing is playing.
 */
async function enqueue(interaction, player, tracks, { next = false } = {}) {
  const queue = player.nodes.create(interaction.guild, nodeOptions(interaction));

  try {
    if (!queue.connection) await queue.connect(interaction.member.voice.channel, { deaf: true });
  } catch (err) {
    queue.delete();
    throw new Error(`Não consegui entrar no canal de voz: ${err.message}`);
  }

  if (next) {
    // insert in reverse so the first track ends up first in the queue
    for (const t of [...tracks].reverse()) queue.insertTrack(t, 0);
  } else {
    queue.addTrack(tracks);
  }

  if (!queue.isPlaying()) await queue.node.play();
  return queue;
}

/** Run async fn over items with at most `limit` running at once, keeping order. */
async function mapLimit(items, limit, fn) {
  const results = new Array(items.length);
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (i < items.length) {
      const idx = i++;
      results[idx] = await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

module.exports = {
  IDLE_LEAVE_MS, BOT_NAME, nodeOptions, voiceError, ephemeral, enqueue, mapLimit };
