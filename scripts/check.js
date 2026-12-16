// Sanity check without a Discord token:  npm run check   (add --online to test real links)
// 1. every slash command builds valid JSON
// 2. the discord-player APIs the bot calls exist in the installed version
// 3. the optional dependencies for voice (opus, encryption, DAVE, ffmpeg) are found
// 4. --online: resolves real links from each platform and opens a YouTube stream
const assert = require('node:assert');
const { Client, GatewayIntentBits } = require('discord.js');
const { GuildQueue, GuildQueueHistory, GuildQueuePlayerNode } = require('discord-player');
const { Queue } = require('@discord-player/utils');
const commands = require('../src/commands');
const { createPlayer } = require('../src/player');

const online = process.argv.includes('--online');
let failures = 0;
const ok = (msg) => console.log(`  ✅ ${msg}`);
const fail = (msg) => {
  failures++;
  console.log(`  ❌ ${msg}`);
};

(async () => {
  console.log('Comandos:');
  const names = new Set();
  for (const c of commands) {
    const json = c.data.toJSON();
    assert(!names.has(json.name), `comando duplicado: ${json.name}`);
    names.add(json.name);
  }
  ok(`${names.size} comandos válidos: ${[...names].join(', ')}`);

  console.log('APIs do discord-player:');
  const needs = [
    [GuildQueue.prototype, ['addTrack', 'insertTrack', 'removeTrack', 'moveTrack', 'setRepeatMode', 'connect', 'delete', 'isPlaying']],
    [GuildQueueHistory.prototype, ['isEmpty', 'back']],
    [GuildQueuePlayerNode.prototype, ['skip', 'skipTo', 'setPaused', 'isPaused', 'setVolume', 'play', 'createProgressBar']],
    [Queue.prototype, ['shuffle', 'at', 'clear', 'toArray']],
  ];
  for (const [proto, methods] of needs) {
    for (const m of methods) if (typeof proto[m] !== 'function') fail(`método ausente: ${m}`);
  }
  if (!Object.getOwnPropertyDescriptor(GuildQueue.prototype, 'durationFormatted')) fail('getter ausente: durationFormatted');
  if (!failures) ok('todos os métodos usados existem');

  const client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  const player = await createPlayer(client);
  console.log('Extractors registrados:');
  ok([...player.extractors.store.values()].map((e) => e.constructor.name).join(', '));

  console.log('Dependências de áudio:');
  console.log(player.scanDeps().split('\n').map((l) => `  ${l}`).join('\n'));

  if (online) {
    console.log('Links reais:');
    const samples = [
      ['YouTube', 'https://www.youtube.com/watch?v=dQw4w9WgXcQ'],
      ['Pesquisa por nome', 'never gonna give you up'],
      ['Spotify', 'https://open.spotify.com/track/4PTG3Z6ehGkBFwjybzWkR8'],
      ['SoundCloud', 'https://soundcloud.com/forss/flickermood'],
      ['Deezer', 'https://www.deezer.com/track/3135556'],
    ];
    let first;
    for (const [label, q] of samples) {
      try {
        const r = await player.search(q);
        if (!r.hasTracks()) fail(`${label}: nada encontrado`);
        else {
          ok(`${label}: ${r.tracks[0].title} — ${r.tracks[0].author} (${r.tracks[0].duration}) via ${r.extractor?.constructor.name}`);
          first ??= r.tracks[0];
        }
      } catch (e) {
        fail(`${label}: ${e.message}`);
      }
    }
    try {
      const yt = player.extractors.get('com.retrouser955.discord-player.discord-player-youtubei') ?? first.extractor;
      const stream = await yt.stream(first);
      ok(`stream do YouTube aberto (${typeof stream === 'string' ? 'url' : stream.constructor.name})`);
      if (stream?.destroy) stream.destroy();
    } catch (e) {
      fail(`stream do YouTube: ${e.message}`);
    }
  }

  await player.destroy();
  client.destroy();
  console.log(failures ? `\n${failures} problema(s).` : '\nTudo certo.');
  process.exit(failures ? 1 : 0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
