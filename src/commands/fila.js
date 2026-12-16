const { SlashCommandBuilder } = require('discord.js');
const { QueueRepeatMode } = require('discord-player');
const { ephemeral } = require('../util');
const { buildQueuePage, REPEAT_LABELS } = require('../ui');
const { withQueue } = require('./controles');

function checkPosition(queue, position) {
  if (position < 1 || position > queue.tracks.size) {
    return queue.tracks.size
      ? `❌ Posição inválida. A fila vai de 1 a ${queue.tracks.size}.`
      : '❌ A fila está vazia.';
  }
  return null;
}

module.exports = [
  {
    data: new SlashCommandBuilder()
      .setName('fila')
      .setDescription('Mostra a fila de músicas')
      .addIntegerOption((o) => o.setName('pagina').setDescription('Página da fila').setMinValue(1)),
    async execute(interaction, player) {
      const queue = player.nodes.get(interaction.guildId);
      if (!queue || (!queue.currentTrack && queue.tracks.size === 0)) {
        return interaction.reply(ephemeral('📭 A fila está vazia. Use `/tocar` para começar.'));
      }
      return interaction.reply(buildQueuePage(queue, interaction.options.getInteger('pagina') ?? 1));
    },
  },
  {
    data: new SlashCommandBuilder().setName('embaralhar').setDescription('Embaralha as músicas da fila'),
    execute: withQueue(async (interaction, queue) => {
      if (queue.tracks.size < 2) return interaction.reply(ephemeral('🔀 Precisa de pelo menos 2 músicas na fila.'));
      queue.tracks.shuffle();
      return interaction.reply(`🔀 Embaralhei **${queue.tracks.size}** músicas.`);
    }),
  },
  {
    data: new SlashCommandBuilder()
      .setName('repetir')
      .setDescription('Define o modo de repetição')
      .addStringOption((o) =>
        o
          .setName('modo')
          .setDescription('O que repetir')
          .setRequired(true)
          .addChoices(
            { name: 'Desligado', value: 'OFF' },
            { name: 'Música atual', value: 'TRACK' },
            { name: 'Fila inteira', value: 'QUEUE' },
            { name: 'Autoplay (músicas parecidas quando a fila acabar)', value: 'AUTOPLAY' },
          ),
      ),
    execute: withQueue(async (interaction, queue) => {
      const mode = QueueRepeatMode[interaction.options.getString('modo', true)];
      queue.setRepeatMode(mode);
      return interaction.reply(`🔁 Repetição: **${REPEAT_LABELS[mode]}**.`);
    }),
  },
  {
    data: new SlashCommandBuilder()
      .setName('remover')
      .setDescription('Remove uma música da fila')
      .addIntegerOption((o) =>
        o.setName('posicao').setDescription('Posição na fila (veja em /fila)').setRequired(true).setMinValue(1),
      ),
    execute: withQueue(async (interaction, queue) => {
      const pos = interaction.options.getInteger('posicao', true);
      const err = checkPosition(queue, pos);
      if (err) return interaction.reply(ephemeral(err));
      const removed = queue.removeTrack(pos - 1);
      return interaction.reply(`🗑️ Removi **${removed.title}** da fila.`);
    }),
  },
  {
    data: new SlashCommandBuilder()
      .setName('mover')
      .setDescription('Muda a posição de uma música na fila')
      .addIntegerOption((o) => o.setName('de').setDescription('Posição atual').setRequired(true).setMinValue(1))
      .addIntegerOption((o) => o.setName('para').setDescription('Nova posição').setRequired(true).setMinValue(1)),
    execute: withQueue(async (interaction, queue) => {
      const from = interaction.options.getInteger('de', true);
      const to = interaction.options.getInteger('para', true);
      const err = checkPosition(queue, from) ?? checkPosition(queue, to);
      if (err) return interaction.reply(ephemeral(err));
      const track = queue.tracks.at(from - 1);
      queue.moveTrack(track, to - 1);
      return interaction.reply(`↕️ **${track.title}** agora está na posição **${to}**.`);
    }),
  },
  {
    data: new SlashCommandBuilder()
      .setName('pularpara')
      .setDescription('Pula direto para uma música da fila')
      .addIntegerOption((o) =>
        o.setName('posicao').setDescription('Posição na fila (veja em /fila)').setRequired(true).setMinValue(1),
      ),
    execute: withQueue(async (interaction, queue) => {
      const pos = interaction.options.getInteger('posicao', true);
      const err = checkPosition(queue, pos);
      if (err) return interaction.reply(ephemeral(err));
      const track = queue.tracks.at(pos - 1);
      queue.node.skipTo(track);
      return interaction.reply(`⏩ Pulando para **${track.title}**.`);
    }),
  },
  {
    data: new SlashCommandBuilder().setName('limpar').setDescription('Limpa a fila (a música atual continua)'),
    execute: withQueue(async (interaction, queue) => {
      const count = queue.tracks.size;
      queue.tracks.clear();
      return interaction.reply(`🧹 Removi **${count}** músicas da fila.`);
    }),
  },
];
