# Fotos do imóvel 1444 (Cordial) / 3441 (Morar) não aparecem nos sites

## O que encontrei

- O imóvel está publicado nas duas marcas e as 14 fotos estão prontas, com marca d'água e aprovadas para os dois sites.
- A foto de capa foi enviada com o nome de arquivo `full...jpg` (três pontos seguidos).
- A regra de segurança que libera as fotos para os sites recusa qualquer arquivo cujo caminho contenha dois pontos seguidos (`..`), porque isso costuma indicar tentativa de acessar outra pasta. Aqui é só o nome do arquivo, mas a regra não distingue os dois casos.
- Quando uma foto do imóvel é recusada, a galeria inteira deixa de ser entregue ao site. Por isso os dois sites mostram "Fotos ainda não disponíveis", enquanto a Gestão, que não passa por essa regra, mostra tudo.
- Conferi a base inteira: é a única foto nessa situação, e só este imóvel está afetado.
- O envio de fotos na Gestão mantém os pontos do nome original, então o problema pode se repetir com qualquer arquivo chamado, por exemplo, `foto..jpg`.

## O que vou fazer

1. Corrigir a regra de liberação das fotos nas duas marcas para recusar apenas o que é de fato perigoso: endereço externo (`http...`) ou `..` usado como pasta. Nomes de arquivo com pontos seguidos passam a ser aceitos. As demais exigências (foto pronta, marca d'água da marca, aprovação vigente) ficam como estão.
2. Aplicar a mesma regra nos outros pontos que repetem a verificação antiga (reaproveitamento de fotos já aprovadas, preparo de fotos de publicação e preparo de vídeo da Cordial), para não sobrar um caminho com o comportamento antigo.
3. No envio de fotos da Gestão, reduzir sequências de pontos do nome do arquivo a um ponto só, para que novos envios nunca gerem esse tipo de caminho.
4. Conferir nos dois sites que o imóvel passa a mostrar as 14 fotos, com a capa correta, sem republicar o imóvel e sem mexer nas fotos, na ordem ou em qualquer outro dado dele.

Nada muda em proprietário, corretor, códigos, fotos, agenda ou integrações.

## Detalhes técnicos

- Migração nova (próximo número livre do diário, hoje 0158), aplicada pelo migrador oficial:
  - `CREATE OR REPLACE VIEW` de `cordial_site_legacy_photo_media` e `morar_site_legacy_photo_media`, trocando as duas ocorrências de `storage_path ~ '(^https?:|\.\.)'` por `'(^https?:|(^|/)\.\.(/|$))'`, sem alterar colunas, `security_invoker` nem grants.
  - `CREATE OR REPLACE FUNCTION` de `owned_photo_capture` e `cordial_site_prepare_video` com a mesma troca, preservando assinatura, dono e permissões.
  - Bloco final de asserção no catálogo (as duas views e as duas funções sem o padrão antigo).
- `src/lib/imoveis/owned-photo-worker.server.ts`: usar `isUnsafeStoragePath` de `media-path-rule.ts` (já existe e já tem teste cobrindo `full...jpg`), mantendo o bloqueio de caminho iniciado por `/`.
- `src/lib/imoveis/media.functions.ts` (linha 272): colapsar `\.{2,}` em `.` no nome sanitizado.
- Corrigir o comentário de `media-path-rule.ts`, que cita uma migração inexistente.
- Não renomear o arquivo já armazenado nem alterar a linha de `property_images`: mudar o caminho invalidaria a assinatura de aprovação.

## Testes

- Teste de banco em `tests/cordial-site` lendo o arquivo da migração: galeria com uma foto `full...jpg` é entregue nas duas marcas; caminho com `../` ou `http://` continua bloqueando.
- Teste unitário da sanitização do nome no envio.
- Após aplicar: consulta pública da galeria do imóvel nas duas marcas (esperado: 14 fotos) e abertura das duas páginas no navegador.
- Typecheck e build.

## Depois

A correção do banco vale na hora para os sites. A alteração do envio de fotos só chega à Gestão depois de publicar o aplicativo.
