// Sets the bot's username and avatar, and the application icon in the
// Developer Portal (same image):  npm run perfil
// Uses assets/avatar.png (or .jpg / .gif / .webp). Discord rate-limits name
// changes (about 2 per hour), so run it only when something changed.
require('dotenv').config({ quiet: true });
const fs = require('node:fs');
const path = require('node:path');
const { REST, Routes } = require('discord.js');
const { BOT_NAME } = require('./util');

const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp' };
const assets = path.join(__dirname, '..', 'assets');

if (!process.env.DISCORD_TOKEN) {
  console.error('Preencha DISCORD_TOKEN no arquivo .env.');
  process.exit(1);
}

const file = Object.keys(MIME)
  .map((ext) => path.join(assets, `avatar${ext}`))
  .find((p) => fs.existsSync(p));

const body = { username: BOT_NAME };
if (file) {
  const data = fs.readFileSync(file).toString('base64');
  body.avatar = `data:${MIME[path.extname(file).toLowerCase()]};base64,${data}`;
} else {
  console.warn(`⚠️ Nenhum assets/avatar.png encontrado: vou mudar só o nome.`);
}

const rest = new REST().setToken(process.env.DISCORD_TOKEN);

(async () => {
  const u = await rest.patch(Routes.user('@me'), { body });
  console.log(`✅ Perfil atualizado: ${u.username}${file ? ` com o avatar ${path.basename(file)}` : ''}.`);
  if (body.avatar) {
    const app = await rest.patch(Routes.currentApplication(), { body: { icon: body.avatar } });
    console.log(`✅ Ícone do aplicativo ${app.name} atualizado.`);
  }
})().catch((err) => {
  console.error('❌ Não consegui atualizar o perfil:', err.message);
  process.exit(1);
});
