const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { BOT_NAME } = require('../util');
const { COLOR } = require('../ui');

module.exports = {
  data: new SlashCommandBuilder().setName('ajuda').setDescription(`Mostra os comandos do ${BOT_NAME}`),
  async execute(interaction) {
    const me = interaction.client.user;
    const embed = new EmbedBuilder()
      .setColor(COLOR)
      .setAuthor({ name: `${BOT_NAME} — comandos`, iconURL: me.displayAvatarURL() })
      .setDescription('Aceito links e playlists de **YouTube, YouTube Music, Spotify, SoundCloud, Apple Music, Deezer, Vimeo** e links diretos de áudio. Também dá para pesquisar só pelo nome.')
      .addFields(
        {
          name: '🎵 Tocar',
          value: '`/tocar busca:` link ou nome • opção `proxima` coloca no começo da fila',
        },
        {
          name: '⏯️ Controles',
          value: '`/pausar` • `/continuar` • `/pular [quantidade]` • `/voltar` • `/parar` • `/tocando` • `/volume [0-200]`',
        },
        {
          name: '📜 Fila',
          value: '`/fila` • `/embaralhar` • `/repetir` • `/remover` • `/mover` • `/pularpara` • `/limpar`',
        },
        {
          name: '📁 Playlists salvas',
          value: '`/playlist criar` • `adicionar` • `salvar-fila` • `tocar` • `ver` • `listar` • `remover` • `apagar`',
        },
        {
          name: '🏆 Ranking',
          value: '`/ranking` mostra quem mais ouviu (minutos, artista e música favoritos) • `/ranking usuario:` mostra o perfil de alguém',
        },
      )
      .setFooter({ text: 'O painel "Tocando agora" também tem botões: ⏮️ ⏯️ ⏭️ 🔀 ⏹️' });
    return interaction.reply({ embeds: [embed] });
  },
};
