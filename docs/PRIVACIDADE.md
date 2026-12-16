# Política de Privacidade do Clancy

Última atualização: 16 de dezembro de 2026

Esta política explica quais dados o Clancy, um bot de música para Discord, trata, por quê, por quanto tempo e como você pode pedir a exclusão, conforme a Lei Geral de Proteção de Dados (LGPD, Lei nº 13.709/2018) e a política para desenvolvedores do Discord.

## Resumo

- **O que o Clancy guarda:** seu ID do Discord ligado às estatísticas de escuta (tempo ouvido por música e artista, músicas pedidas) e às playlists que você cria.
- **O que ele não coleta:** conteúdo das suas mensagens, áudio da call, mensagens diretas, e-mail, telefone ou dados de pagamento.
- **Como apagar:** peça ao desenvolvedor (veja Contato). A exclusão acontece em até 30 dias.

## Dados que o Clancy guarda

| Dado | De quem | Para quê | Por quanto tempo |
|---|---|---|---|
| ID do Discord e tempo ouvido por música e por artista | Pessoas na call enquanto o bot toca, sem o áudio desativado | Montar o `/ranking` e o perfil musical | Até você pedir a exclusão ou o bot ser desativado |
| Quantidade de músicas pedidas | Quem usa `/tocar` | Mostrar no perfil do `/ranking` | Até você pedir a exclusão ou o bot ser desativado |
| Nome da playlist, ID de quem criou, títulos, artistas e links das músicas | Quem usa `/playlist` | Salvar e tocar playlists do servidor | Até a playlist ser apagada |
| Nome de usuário e comando usado | Quem usa comandos ou botões | Registro técnico para corrigir erros | Só enquanto o bot está ligado, sem arquivo permanente |

## O que o Clancy não coleta

O bot não tem acesso ao conteúdo das mensagens do servidor, não grava nem escuta o áudio da call (ele entra com o som desativado), não lê mensagens diretas e não pede e-mail, telefone, senha ou dados de pagamento.

## Onde os dados ficam e com quem são compartilhados

Os dados ficam em arquivos no computador onde o bot roda. Eles não são vendidos, alugados nem compartilhados para publicidade. Para tocar uma música, o bot envia o link ou o texto da pesquisa para a plataforma correspondente (YouTube, Spotify, SoundCloud, Apple Music, Deezer ou Vimeo), que tem a própria política de privacidade. Seu ID do Discord não é enviado a essas plataformas.

## Base legal

As estatísticas e playlists são tratadas com base no legítimo interesse de oferecer as funções que você usa no bot (art. 7º, IX, da LGPD), com o mínimo de dados necessário.

## Seus direitos e como apagar seus dados

Você pode pedir para ver, corrigir ou apagar os dados ligados ao seu ID do Discord, conforme o art. 18 da LGPD (veja Contato). A exclusão acontece em até 30 dias. Se você só não quiser entrar no ranking, desative o seu áudio (ensurdecer) enquanto o bot toca: nesse estado o tempo não é contado.

## Crianças e adolescentes

O Clancy segue a idade mínima do Discord e não coleta de propósito dados de quem está abaixo dela. Se isso acontecer, os dados serão apagados assim que o desenvolvedor souber.

## Segurança

O token de acesso do bot e os arquivos de dados ficam apenas no computador do desenvolvedor e não são publicados. Nenhum sistema é totalmente seguro, mas o bot guarda o mínimo de dados justamente para reduzir riscos.

## Mudanças nesta política

Esta política pode mudar quando o bot ganhar novas funções. A data no topo mostra a última atualização.

## Contato

Fale com o desenvolvedor do Clancy pelo servidor do Discord onde o bot está instalado, ou abra uma issue em <https://github.com/joao-marcosdev/clancy-discord-bot/issues>.

Veja também os [Termos de Serviço](TERMOS.md).
