const { SlashCommandBuilder } = require('discord.js');
const { voiceError, ephemeral } = require('../util');
const { buildNowPlaying } = require('../ui');

/** Small helper for commands that need an active queue and the user in the same call. */
function withQueue(handler) {
  return async (interaction, player) => {
    const err = voiceError(interaction, player, { needQueue: true });
    if (err) return interaction.reply(ephemeral(err));
    return handler(interaction, player.nodes.get(interaction.guildId), player);
  };
}

module.exports = [
  {
    data: new SlashCommandBuilder().setName('pausar').setDescription('Pausa a música atual'),
    execute: withQueue(async (interaction, queue) => {
      if (queue.node.isPaused()) return interaction.reply(ephemeral('⏸️ Já está pausado. Use `/continuar`.'));
      queue.node.setPaused(true);
      return interaction.reply('⏸️ Música pausada.');
    }),
  },
  {
    data: new SlashCommandBuilder().setName('continuar').setDescription('Continua a música pausada'),
    execute: withQueue(async (interaction, queue) => {
      if (!queue.node.isPaused()) return interaction.reply(ephemeral('▶️ A música já está tocando.'));
      queue.node.setPaused(false);
      return interaction.reply('▶️ Música continuando.');
    }),
  },
  {
    data: new SlashCommandBuilder()
      .setName('pular')
      .setDescription('Pula a música atual')
      .addIntegerOption((o) =>
        o.setName('quantidade').setDescription('Quantas músicas pular (padrão 1)').setMinValue(1),
      ),
    execute: withQueue(async (interaction, queue) => {
      const amount = interaction.options.getInteger('quantidade') ?? 1;
      const current = queue.currentTrack;
      if (amount > 1) {
        // drop the next (amount - 1) tracks, then skip the current one
        const toDrop = Math.min(amount - 1, queue.tracks.size);
        for (let i = 0; i < toDrop; i++) queue.removeTrack(0);
      }
      queue.node.skip();
      return interaction.reply(
        amount > 1 ? `⏭️ Pulei **${amount}** músicas.` : `⏭️ Pulei **${current.title}**.`,
      );
    }),
  },
  {
    data: new SlashCommandBuilder().setName('voltar').setDescription('Volta para a música anterior'),
    execute: withQueue(async (interaction, queue) => {
      if (queue.history.isEmpty()) return interaction.reply(ephemeral('⏮️ Não há música anterior.'));
      await queue.history.back();
      return interaction.reply('⏮️ Voltando para a música anterior.');
    }),
  },
  {
    data: new SlashCommandBuilder().setName('parar').setDescription('Para a música, limpa a fila e sai da call'),
    execute: withQueue(async (interaction, queue) => {
      queue.delete();
      return interaction.reply('⏹️ Parei tudo e saí da call. Até mais!');
    }),
  },
  {
    data: new SlashCommandBuilder().setName('tocando').setDescription('Mostra a música atual com os controles'),
    execute: withQueue(async (interaction, queue) => interaction.reply(buildNowPlaying(queue))),
  },
  {
    data: new SlashCommandBuilder()
      .setName('volume')
      .setDescription('Mostra ou muda o volume')
      .addIntegerOption((o) =>
        o.setName('valor').setDescription('Volume de 0 a 200').setMinValue(0).setMaxValue(200),
      ),
    execute: withQueue(async (interaction, queue) => {
      const value = interaction.options.getInteger('valor');
      if (value === null) return interaction.reply(`🔊 Volume atual: **${queue.node.volume}%**`);
      queue.node.setVolume(value);
      return interaction.reply(`🔊 Volume ajustado para **${value}%**.`);
    }),
  },
];

module.exports.withQueue = withQueue;
