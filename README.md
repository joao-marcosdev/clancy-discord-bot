# Clancy — bot de música para Discord

O Clancy entra na sua call e toca músicas e playlists de:

| Plataforma | Música | Playlist / álbum |
|---|---|---|
| YouTube e YouTube Music | ✅ | ✅ |
| Spotify | ✅ | ✅ |
| SoundCloud | ✅ | ✅ |
| Apple Music | ✅ | ✅ |
| Deezer | ✅ | ✅ |
| Vimeo, links diretos de áudio (.mp3 etc.) | ✅ | — |
| Pesquisa por nome | ✅ | — |

> Spotify, Apple Music e Deezer não liberam o áudio para bots. O Clancy lê o nome da música nesses links e toca a mesma música pelo YouTube. Isso é automático.

## Comandos

| Comando | O que faz |
|---|---|
| `/tocar busca:` | Toca um link (música ou playlist) ou pesquisa pelo nome. A opção `proxima` coloca no começo da fila |
| `/pausar` · `/continuar` | Pausa e continua |
| `/pular [quantidade]` | Pula a música atual (ou várias) |
| `/voltar` | Volta para a música anterior |
| `/parar` | Para tudo, limpa a fila e sai da call |
| `/tocando` | Mostra a música atual com botões ⏮️ ⏯️ ⏭️ 🔀 ⏹️ |
| `/volume [0-200]` | Mostra ou muda o volume |
| `/fila [pagina]` | Mostra a fila (com páginas) |
| `/embaralhar` | Embaralha a fila |
| `/repetir modo:` | Desligado, música atual, fila inteira ou autoplay |
| `/remover posicao:` · `/mover de: para:` · `/pularpara posicao:` · `/limpar` | Mexem na fila |
| `/playlist criar / adicionar / salvar-fila / tocar / ver / listar / remover / apagar` | Playlists salvas do servidor |
| `/ajuda` | Lista os comandos |

Para usar os controles você precisa estar na mesma call que o Clancy.

### Playlists salvas

- As playlists são do servidor: qualquer pessoa pode **tocar** e **ver**, mas só quem criou (ou quem tem a permissão *Gerenciar servidor*) pode **mudar ou apagar**.
- `/playlist adicionar` aceita uma música ou o link de uma playlist inteira (do Spotify, YouTube, etc.).
- `/playlist salvar-fila` salva a música atual e a fila numa playlist, criando a playlist se ela não existir.
- Elas ficam em `data/playlists.json`. Faça backup desse arquivo se quiser guardar as playlists.

## Instalação (Windows)

Você precisa de:
- **Node.js 22.12 ou mais novo** (este PC tem o 26)
- **FFmpeg** no PATH. Este PC já tem. Em outro PC: `winget install Gyan.FFmpeg`

### 1. Criar o bot no Discord

1. Acesse <https://discord.com/developers/applications>, clique em **New Application** e dê o nome **Clancy**.
2. Em **General Information**, copie o **Application ID**. Ele vai no `CLIENT_ID`.
3. Em **Bot**, clique em **Reset Token** e copie o token. Ele vai no `DISCORD_TOKEN`. **Não mostre esse token para ninguém.**
4. Em **OAuth2 → URL Generator**, marque os escopos `bot` e `applications.commands` e as permissões **View Channels, Send Messages, Embed Links, Connect, Speak**. Abra a URL gerada e adicione o bot ao seu servidor.

### 2. Configurar

```powershell
cd "C:\Claude skills-plugins\discord-music-bot"
npm install
copy .env.example .env
notepad .env
```

Preencha `DISCORD_TOKEN` e `CLIENT_ID`. Se quiser, preencha também o `GUILD_ID` (o ID do seu servidor: botão direito no servidor → *Copiar ID do servidor*, com o modo desenvolvedor ativado). Com ele os comandos aparecem na hora.

### 3. Nome e avatar

Salve a imagem do avatar como `assets\avatar.png` e rode:

```powershell
npm run perfil
```

O script muda o nome do bot para **Clancy** e envia o avatar. Outra opção é fazer isso à mão no Developer Portal, em **Bot → Icon / Username**. O Discord limita trocas de nome a cerca de 2 por hora.

### 4. Registrar os comandos e ligar

```powershell
npm run deploy
```

```powershell
npm start
```

Rode `npm run deploy` de novo só quando mudar algum comando. O bot fica online enquanto essa janela estiver aberta.

## Problemas comuns

- **Testar sem abrir o Discord:** `npm run check -- --online` valida os comandos e as dependências de áudio e testa links reais de cada plataforma.
- **YouTube dá erro 403/429 ou "Sign in to confirm you're not a bot":** preencha `YOUTUBE_COOKIE` no `.env` com o cookie de uma conta do YouTube (de preferência uma conta secundária).
- **Playlist grande do Spotify vem incompleta:** crie um app em <https://developer.spotify.com/dashboard> e preencha `SPOTIFY_CLIENT_ID` e `SPOTIFY_CLIENT_SECRET`.
- **O aviso `Decryption Key missing!` no terminal:** é esperado. Ele vem da biblioteca do Deezer, e o Clancy toca o Deezer pelo YouTube, então essa chave não é necessária.
- **O bot entra na call e não toca:** confira se o FFmpeg está instalado (`ffmpeg -version`) e se o bot tem a permissão **Speak** no canal.

## Estrutura

```
src/
  index.js            liga o bot, recebe comandos e botões
  player.js           player de áudio, plataformas e eventos (anuncia a música atual etc.)
  ui.js               painel "Tocando agora" e páginas da fila
  util.js             nome do bot, opções da fila, checagem de call
  playlists.js        playlists salvas (data/playlists.json)
  commands/           um arquivo por grupo de comandos
  deploy-commands.js  registra os comandos no Discord
  set-profile.js      aplica nome e avatar
scripts/check.js      verificação sem precisar de token
```

Feito com [discord.js](https://discord.js.org) e [discord-player](https://discord-player.js.org).
