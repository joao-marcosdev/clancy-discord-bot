const { SlashCommandBuilder, EmbedBuilder, MessageFlags } = require('discord.js');
const stats = require('../stats');
const { COLOR } = require('../ui');

const MEDALS = ['🥇', '🥈', '🥉'];

function minutes(ms) {
  const total = Math.floor(ms / 60_000);
  const h = Math.floor(total / 60);
  return h ? `${h}h ${String(total % 60).padStart(2, '0')}min` : `${total} min`;
}

const short = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

function serverRanking(interaction) {
  const list = stats.ranking(interaction.guildId);
  if (!list.length) {
    return {
      content: '📊 Ainda não há estatísticas. O ranking começa a contar a partir de agora: é só ouvir música na call com o bot!',
      flags: MessageFlags.Ephemeral,
    };
  }
  const lines = list.slice(0, 10).map((u, i) => {
    const pos = MEDALS[i] ?? `\`${i + 1}.\``;
    const artist = u.topArtists[0] ? `🎤 ${short(u.topArtists[0].name, 30)}` : '🎤 —';
    const song = u.topSongs[0] ? `🎵 ${short(u.topSongs[0].title, 40)}` : '🎵 —';
    return `${pos} <@${u.userId}> — **${minutes(u.ms)}** ouvidos\n　${artist} • ${song}`;
  });

  const totalMs = list.reduce((sum, u) => sum + u.ms, 0);
  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setTitle(`🏆 Ranking de ouvintes — ${interaction.guild.name}`)
    .setDescription(lines.join('\n\n'))
    .setFooter({ text: `${list.length} ouvinte(s) • ${minutes(totalMs)} de música no total • /ranking usuario: para ver o perfil de alguém` });
  if (interaction.guild.iconURL()) embed.setThumbnail(interaction.guild.iconURL());
  return { embeds: [embed] };
}

function userCard(interaction, user) {
  const list = stats.ranking(interaction.guildId);
  const pos = list.findIndex((u) => u.userId === user.id);
  const u = list[pos];
  if (!u) {
    return {
      content: `📊 <@${user.id}> ainda não ouviu nada com o bot neste servidor.`,
      flags: MessageFlags.Ephemeral,
      allowedMentions: { parse: [] },
    };
  }
  const artists = u.topArtists.map((a, i) => `\`${i + 1}.\` ${short(a.name, 40)} — ${minutes(a.ms)}`).join('\n') || '—';
  const songs = u.topSongs
    .map((s, i) => `\`${i + 1}.\` ${s.url ? `[${short(s.title, 40)}](${s.url})` : short(s.title, 40)} — *${short(s.artist, 25)}* • ${minutes(s.ms)}`)
    .join('\n') || '—';

  const embed = new EmbedBuilder()
    .setColor(COLOR)
    .setAuthor({ name: `Perfil musical de ${user.displayName ?? user.username}`, iconURL: user.displayAvatarURL() })
    .setThumbnail(user.displayAvatarURL({ size: 256 }))
    .addFields(
      { name: 'Posição', value: `${MEDALS[pos] ?? ''} ${pos + 1}º de ${list.length}`, inline: true },
      { name: 'Tempo ouvido', value: minutes(u.ms), inline: true },
      { name: 'Músicas pedidas', value: String(u.requested), inline: true },
      { name: '🎤 Artistas mais ouvidos', value: artists },
      { name: '🎵 Músicas mais ouvidas', value: songs },
    );
  return { embeds: [embed] };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('ranking')
    .setDescription('Ranking de quem mais ouviu música com o bot (minutos, artista e música favoritos)')
    .addUserOption((o) => o.setName('usuario').setDescription('Ver o perfil musical de uma pessoa')),

  async execute(interaction) {
    const user = interaction.options.getUser('usuario');
    return interaction.reply(user ? userCard(interaction, user) : serverRanking(interaction));
  },
};
