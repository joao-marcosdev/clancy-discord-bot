require('dotenv').config({ quiet: true });
const { Client, GatewayIntentBits, Events, ActivityType } = require('discord.js');
const { createPlayer } = require('./player');
const commands = require('./commands');
const { BOT_NAME, voiceError, ephemeral } = require('./util');
const { buildNowPlaying, buildQueuePage } = require('./ui');

if (!process.env.DISCORD_TOKEN) {
  console.error('Falta o DISCORD_TOKEN. Copie .env.example para .env e preencha.');
  process.exit(1);
}

// Only one copy of the bot may run: two copies both answer every command
// ("Unknown interaction") and fight over the voice connection, so nothing plays.
const fs = require('node:fs');
const path = require('node:path');
const PID_FILE = path.join(__dirname, '..', 'data', 'bot.pid');
// After a reboot the old pid can belong to an unrelated program, so the
// process must also be a node process to count as a running copy.
function isNodeProcess(pid) {
  process.kill(pid, 0); // throws if that process no longer exists
  if (process.platform !== 'win32') {
    try { return /node/i.test(fs.readFileSync(`/proc/${pid}/comm`, 'utf8')); } catch { return true; }
  }
  const out = require('node:child_process').execFileSync(
    'tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8', windowsHide: true });
  return /^"node(\.exe)?"/i.test(out.trim());
}
try {
  const other = Number(fs.readFileSync(PID_FILE, 'utf8'));
  if (other && other !== process.pid && isNodeProcess(other)) {
    console.error(`O bot já está rodando (processo ${other}). Feche essa cópia antes de abrir outra.`);
    process.exit(1);
  }
} catch {
  // no pid file, or the process in it is gone: we are the only copy
}
fs.mkdirSync(path.dirname(PID_FILE), { recursive: true });
fs.writeFileSync(PID_FILE, String(process.pid));
const releaseLock = () => {
  try {
    if (fs.readFileSync(PID_FILE, 'utf8') === String(process.pid)) fs.unlinkSync(PID_FILE);
  } catch {}
};
process.on('exit', releaseLock);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(sig, () => process.exit(0));

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates],
});

const byName = new Map(commands.map((c) => [c.data.name, c]));
let player;

client.once(Events.ClientReady, (c) => {
  console.log(`🎶 ${BOT_NAME} online como ${c.user.tag} em ${c.guilds.cache.size} servidor(es).`);
  c.user.setActivity('/tocar • /ajuda', { type: ActivityType.Listening });
});

async function handleButton(interaction) {
  const [scope, action] = interaction.customId.split(':');

  if (scope === 'queue') {
    const queue = player.nodes.get(interaction.guildId);
    if (!queue) return interaction.reply(ephemeral('📭 A fila não existe mais.'));
    return interaction.update(buildQueuePage(queue, Number(action)));
  }

  if (scope !== 'music') return;
  const err = voiceError(interaction, player, { needQueue: true });
  if (err) return interaction.reply(ephemeral(err));
  const queue = player.nodes.get(interaction.guildId);

  switch (action) {
    case 'toggle':
      queue.node.setPaused(!queue.node.isPaused());
      return interaction.update(buildNowPlaying(queue));
    case 'skip':
      queue.node.skip();
      return interaction.reply(`⏭️ <@${interaction.user.id}> pulou a música.`);
    case 'back':
      if (queue.history.isEmpty()) return interaction.reply(ephemeral('⏮️ Não há música anterior.'));
      await queue.history.back();
      return interaction.deferUpdate();
    case 'shuffle':
      if (queue.tracks.size < 2) return interaction.reply(ephemeral('🔀 Precisa de pelo menos 2 músicas na fila.'));
      queue.tracks.shuffle();
      return interaction.update(buildNowPlaying(queue));
    case 'stop':
      queue.delete();
      return interaction.reply(`⏹️ <@${interaction.user.id}> parou a música.`);
  }
}

client.on(Events.InteractionCreate, async (interaction) => {
  if (!interaction.inGuild()) {
    if (interaction.isRepliable()) interaction.reply(ephemeral('Só funciono dentro de servidores.')).catch(() => {});
    return;
  }

  try {
    if (interaction.isAutocomplete()) {
      return await byName.get(interaction.commandName)?.autocomplete?.(interaction, player);
    }
    if (interaction.isButton()) return await handleButton(interaction);
    if (interaction.isChatInputCommand()) {
      const command = byName.get(interaction.commandName);
      if (command) await command.execute(interaction, player);
    }
  } catch (err) {
    console.error(`[${interaction.commandName ?? interaction.customId}]`, err);
    if (!interaction.isRepliable()) return;
    const msg = `❌ Deu algo errado: ${err.message ?? err}`.slice(0, 1900);
    if (interaction.deferred || interaction.replied) interaction.editReply(msg).catch(() => {});
    else interaction.reply(ephemeral(msg)).catch(() => {});
  }
});

process.on('unhandledRejection', (err) => console.error('[unhandledRejection]', err));

(async () => {
  player = await createPlayer(client);
  if (process.env.DEBUG_PLAYER) {
    // Verbose logs to diagnose playback: voice connection, stream creation, extractor choice.
    console.log(player.scanDeps());
    player.on('debug', (msg) => console.log(`[player] ${msg}`));
    player.events.on('debug', (queue, msg) => console.log(`[queue ${queue.guild.id}] ${msg}`));
  }
  // One line per command or button, so the terminal shows what people asked for.
  client.on(Events.InteractionCreate, (i) => {
    if (i.isChatInputCommand()) console.log(`[comando] ${i.user.tag}: /${i.commandName} ${i.options.data.map((o) => `${o.name}:${o.value ?? o.options?.map((s) => s.value).join(' ') ?? ''}`).join(' ')}`);
    else if (i.isButton()) console.log(`[botão] ${i.user.tag}: ${i.customId}`);
  });
  player.events.on('playerStart', (queue, track) => console.log(`[tocando] ${track.title} (${track.duration})`));
  await client.login(process.env.DISCORD_TOKEN);
})();
