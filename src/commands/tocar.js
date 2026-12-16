const { SlashCommandBuilder } = require('discord.js');
const { voiceError, ephemeral, enqueue } = require('../util');
const { buildPlaylistPreview } = require('../ui');
const { searchWithFallback } = require('../player');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tocar')
    .setDescription('Toca música ou playlist (YouTube, Spotify, SoundCloud, Deezer...) ou pesquisa pelo nome')
    .addStringOption((o) =>
      o.setName('busca').setDescription('Link da música/playlist ou nome para pesquisar').setRequired(true),
    )
    .addBooleanOption((o) =>
      o.setName('proxima').setDescription('Colocar no começo da fila em vez do final'),
    ),

  async execute(interaction, player) {
    const err = voiceError(interaction, player);
    if (err) return interaction.reply(ephemeral(err));

    const query = interaction.options.getString('busca', true);
    const next = interaction.options.getBoolean('proxima') ?? false;
    await interaction.deferReply();

    const result = await searchWithFallback(player, query, { requestedBy: interaction.user });
    if (!result.hasTracks()) {
      return interaction.editReply(`🔎 Não encontrei nada para \`${query.slice(0, 100)}\`.`);
    }

    // A link to a playlist/album brings every track; a search keeps only the best match.
    const tracks = result.playlist ? result.tracks : [result.tracks[0]];
    const queue = await enqueue(interaction, player, tracks, { next });

    if (result.playlist) {
      const preview = buildPlaylistPreview(result.playlist, tracks, {
        action: next ? 'no começo da fila' : 'adicionada à fila',
        user: interaction.user,
      });
      return interaction.editReply({ content: '', embeds: [preview] });
    }

    const track = tracks[0];
    const nowPlaying = queue.currentTrack === track;
    return interaction.editReply(
      nowPlaying
        ? `▶️ Tocando **${track.title}** (${track.duration})`
        : `➕ **${track.title}** (${track.duration}) ${next ? 'é a próxima da fila' : `entrou na fila na posição ${queue.tracks.size}`}.`,
    );
  },
};
