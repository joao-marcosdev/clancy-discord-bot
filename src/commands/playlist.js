const { SlashCommandBuilder, EmbedBuilder, PermissionFlagsBits } = require('discord.js');
const { Track } = require('discord-player');
const store = require('../playlists');
const { voiceError, ephemeral, enqueue, mapLimit } = require('../util');
const { COLOR, buildPlaylistPreview } = require('../ui');
const { searchWithFallback } = require('../player');

const nameOption = (o) =>
  o.setName('nome').setDescription('Nome da playlist').setRequired(true).setMaxLength(50).setAutocomplete(true);

/** Only the creator, or someone with "Gerenciar servidor", may change a playlist. */
function canEdit(interaction, pl) {
  return pl.ownerId === interaction.user.id || interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild);
}

function requireEditable(interaction, name) {
  const pl = store.get(interaction.guildId, name);
  if (!pl) return { error: `📂 Playlist **${name}** não encontrada. Veja as existentes com \`/playlist listar\`.` };
  if (!canEdit(interaction, pl)) return { error: `🔒 Só <@${pl.ownerId}> (quem criou) pode mexer em **${pl.name}**.` };
  return { pl };
}

async function handlers(sub, interaction, player) {
  const gid = interaction.guildId;
  const name = interaction.options.getString('nome');

  switch (sub) {
    case 'criar': {
      const pl = store.create(gid, name, interaction.user.id);
      return interaction.reply(`📁 Playlist **${pl.name}** criada! Adicione músicas com \`/playlist adicionar\`.`);
    }

    case 'apagar': {
      const { pl, error } = requireEditable(interaction, name);
      if (error) return interaction.reply(ephemeral(error));
      store.remove(gid, name);
      return interaction.reply(`🗑️ Playlist **${pl.name}** apagada.`);
    }

    case 'adicionar': {
      const { pl, error } = requireEditable(interaction, name);
      if (error) return interaction.reply(ephemeral(error));
      const query = interaction.options.getString('busca', true);
      await interaction.deferReply();
      const result = await searchWithFallback(player, query, { requestedBy: interaction.user });
      if (!result.hasTracks()) return interaction.editReply(`🔎 Não encontrei nada para \`${query.slice(0, 100)}\`.`);
      const tracks = result.playlist ? result.tracks : [result.tracks[0]];
      const { added, skipped } = store.addTracks(gid, name, tracks);
      if (result.playlist) {
        const preview = buildPlaylistPreview(result.playlist, tracks.slice(0, added), {
          action: `salva em "${pl.name}"`,
          user: interaction.user,
        });
        const note = skipped ? `⚠️ ${skipped} música(s) ficaram de fora: limite de ${store.MAX_TRACKS} por playlist.` : '';
        return interaction.editReply({ content: note, embeds: [preview] });
      }
      const what = added === 1 ? `**${tracks[0].title}**` : `**${added}** músicas`;
      return interaction.editReply(
        `➕ ${what} adicionada(s) à playlist **${pl.name}**.` +
          (skipped ? ` (${skipped} ficaram de fora: limite de ${store.MAX_TRACKS})` : ''),
      );
    }

    case 'salvar-fila': {
      const queue = player.nodes.get(gid);
      const tracks = queue ? [queue.currentTrack, ...queue.tracks.toArray()].filter(Boolean) : [];
      if (!tracks.length) return interaction.reply(ephemeral('📭 Não tem nada tocando nem na fila para salvar.'));
      let pl = store.get(gid, name);
      if (pl) {
        const check = requireEditable(interaction, name);
        if (check.error) return interaction.reply(ephemeral(check.error));
      } else {
        pl = store.create(gid, name, interaction.user.id);
      }
      const { added, skipped } = store.addTracks(gid, name, tracks);
      return interaction.reply(
        `💾 Salvei **${added}** músicas da fila na playlist **${pl.name}**.` +
          (skipped ? ` (${skipped} ficaram de fora: limite de ${store.MAX_TRACKS})` : ''),
      );
    }

    case 'remover': {
      const { pl, error } = requireEditable(interaction, name);
      if (error) return interaction.reply(ephemeral(error));
      const removed = store.removeTrack(gid, name, interaction.options.getInteger('posicao', true));
      return interaction.reply(`🗑️ Removi **${removed.title}** da playlist **${pl.name}**.`);
    }

    case 'ver': {
      const pl = store.get(gid, name);
      if (!pl) return interaction.reply(ephemeral(`📂 Playlist **${name}** não encontrada.`));
      const lines = pl.tracks.map((t, i) => `\`${i + 1}.\` ${t.title.slice(0, 60)} — ${t.duration}`);
      let desc = lines.join('\n') || '*Playlist vazia.*';
      if (desc.length > 4000) desc = `${desc.slice(0, 3990).replace(/\n[^\n]*$/, '')}\n…`;
      const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle(`📁 ${pl.name}`)
        .setDescription(desc)
        .setFooter({ text: `${pl.tracks.length} música(s)` })
        .addFields({ name: 'Criada por', value: `<@${pl.ownerId}>` });
      return interaction.reply({ embeds: [embed] });
    }

    case 'listar': {
      const all = store.list(gid);
      if (!all.length) return interaction.reply(ephemeral('📂 Nenhuma playlist ainda. Crie com `/playlist criar`.'));
      const embed = new EmbedBuilder()
        .setColor(COLOR)
        .setTitle('📚 Playlists do servidor')
        .setDescription(
          all.map((p) => `• **${p.name}** — ${p.tracks.length} música(s) — <@${p.ownerId}>`).join('\n').slice(0, 4096),
        );
      return interaction.reply({ embeds: [embed] });
    }

    case 'tocar': {
      const pl = store.get(gid, name);
      if (!pl) return interaction.reply(ephemeral(`📂 Playlist **${name}** não encontrada.`));
      if (!pl.tracks.length) return interaction.reply(ephemeral(`📂 A playlist **${pl.name}** está vazia.`));
      const err = voiceError(interaction, player);
      if (err) return interaction.reply(ephemeral(err));

      await interaction.deferReply();
      let saved = [...pl.tracks];
      if (interaction.options.getBoolean('embaralhar')) saved = saved.sort(() => Math.random() - 0.5);

      // Re-resolve each saved link so the stream is fresh (YouTube links expire).
      const resolved = await mapLimit(saved, 5, async (t) => {
        try {
          const r = await player.search(t.url, { requestedBy: interaction.user });
          return r.tracks[0] ?? null;
        } catch {
          return null;
        }
      });
      const tracks = resolved.filter((t) => t instanceof Track);
      if (!tracks.length) return interaction.editReply('⚠️ Não consegui carregar nenhuma música dessa playlist.');

      await enqueue(interaction, player, tracks);
      const failed = saved.length - tracks.length;
      return interaction.editReply(
        `📁 Tocando a playlist **${pl.name}** — **${tracks.length}** músicas na fila.` +
          (failed ? ` (${failed} não carregaram)` : ''),
      );
    }
  }
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Playlists salvas do servidor')
    .addSubcommand((s) => s.setName('criar').setDescription('Cria uma playlist vazia').addStringOption((o) => nameOption(o).setAutocomplete(false)))
    .addSubcommand((s) =>
      s
        .setName('adicionar')
        .setDescription('Adiciona uma música (ou uma playlist inteira por link) a uma playlist')
        .addStringOption(nameOption)
        .addStringOption((o) => o.setName('busca').setDescription('Link ou nome da música').setRequired(true)),
    )
    .addSubcommand((s) =>
      s.setName('salvar-fila').setDescription('Salva a música atual e a fila em uma playlist (cria se não existir)').addStringOption(nameOption),
    )
    .addSubcommand((s) =>
      s
        .setName('tocar')
        .setDescription('Coloca uma playlist salva na fila')
        .addStringOption(nameOption)
        .addBooleanOption((o) => o.setName('embaralhar').setDescription('Tocar em ordem aleatória')),
    )
    .addSubcommand((s) => s.setName('ver').setDescription('Mostra as músicas de uma playlist').addStringOption(nameOption))
    .addSubcommand((s) => s.setName('listar').setDescription('Lista as playlists do servidor'))
    .addSubcommand((s) =>
      s
        .setName('remover')
        .setDescription('Remove uma música de uma playlist')
        .addStringOption(nameOption)
        .addIntegerOption((o) => o.setName('posicao').setDescription('Posição (veja em /playlist ver)').setRequired(true).setMinValue(1)),
    )
    .addSubcommand((s) => s.setName('apagar').setDescription('Apaga uma playlist').addStringOption(nameOption)),

  async execute(interaction, player) {
    try {
      return await handlers(interaction.options.getSubcommand(), interaction, player);
    } catch (err) {
      // store errors carry a user-facing message
      const msg = `❌ ${err.message}`;
      if (interaction.deferred || interaction.replied) return interaction.editReply(msg);
      return interaction.reply(ephemeral(msg));
    }
  },

  async autocomplete(interaction) {
    const typed = interaction.options.getFocused().toLowerCase();
    const choices = store
      .list(interaction.guildId)
      .filter((p) => p.name.toLowerCase().includes(typed))
      .slice(0, 25)
      .map((p) => ({ name: `${p.name} (${p.tracks.length})`, value: p.name }));
    return interaction.respond(choices);
  },
};
