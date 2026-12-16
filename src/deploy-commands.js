// Registers the slash commands with Discord. Run it once, and again whenever a command changes:
//   npm run deploy
// With GUILD_ID set the commands appear on that server instantly; without it they
// are registered globally (every server the bot is in), which can take a while.
require('dotenv').config({ quiet: true });
const { REST, Routes } = require('discord.js');
const commands = require('./commands');

const { DISCORD_TOKEN, CLIENT_ID, GUILD_ID } = process.env;
if (!DISCORD_TOKEN || !CLIENT_ID) {
  console.error('Preencha DISCORD_TOKEN e CLIENT_ID no arquivo .env.');
  process.exit(1);
}

const body = commands.map((c) => c.data.toJSON());
const rest = new REST().setToken(DISCORD_TOKEN);

(async () => {
  const route = GUILD_ID
    ? Routes.applicationGuildCommands(CLIENT_ID, GUILD_ID)
    : Routes.applicationCommands(CLIENT_ID);
  const data = await rest.put(route, { body });
  console.log(`✅ ${data.length} comandos registrados ${GUILD_ID ? `no servidor ${GUILD_ID}` : 'globalmente'}.`);
})().catch((err) => {
  console.error('❌ Falha ao registrar comandos:', err.message);
  process.exit(1);
});
