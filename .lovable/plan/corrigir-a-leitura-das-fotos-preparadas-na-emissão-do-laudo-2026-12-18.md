# Corrigir a leitura das fotos preparadas na emissão do laudo de vistoria

## O que foi conferido agora (somente leitura)

- Vistoria `318e6454-224b-4a4a-aede-0627bbf233d5`: tipo saída, "em andamento", versão 0, nenhum documento emitido, 188 fotos e 188 cópias preparadas (186 `regular-1`, 2 `detail-1`), preparadas hoje entre 20:31 e 20:36 UTC.
- Nenhuma vistoria de saída foi emitida até hoje no sistema; todas as emitidas são de entrada.
- `preparedImageLoader` (`term-preparation.server.ts`, linhas 151–179) lê "o próximo grupo de 6" por um cursor e só soma ao cursor depois da consulta.
- O laudo padrão (`pdf.ts`, linha 400) pede as duas fotos de cada linha ao mesmo tempo; o termo de entrada (`term-pdf.ts`, linha 272) pede uma por vez.
- A mensagem que aparece na tela é o texto do erro lançado pelo carregador, repassado por `pdf.ts`/`term-pdf.ts` até o bloco "Fotos que não carregaram".
- As cópias preparadas são apagadas por uma rotina horária depois de 3 dias; quando isso acontece, a emissão já prepara de novo a partir dos originais, sem reenvio de fotos.

A causa descrita no pedido está confirmada: dois pedidos simultâneos leem o mesmo grupo e avançam o cursor em dobro, pulando um grupo de 6 a cada dois.

## O que muda

### 1. Carregador das fotos preparadas (`src/lib/vistoria/term-preparation.server.ts`)

Reescrita de `preparedImageLoader`, sem cursor:

- Cada foto pedida é localizada pelo próprio caminho no plano de fotos; o grupo lido é o de até 6 fotos que contém essa foto.
- Pedidos simultâneos do mesmo grupo compartilham a mesma leitura (uma única consulta por grupo).
- Se a foto não vier no grupo, ou for pedida de novo depois de já entregue, é feita uma consulta direta só dela (foto, perfil e versão do original).
- Os bytes continuam sendo liberados após a entrega. Com pedidos fora de ordem, a memória fica limitada a poucos grupos; o que sair da memória é relido individualmente se for pedido.
- Consultas com falha transitória são repetidas com `retryRead` (`src/lib/net/retry-read.ts`).
- Cópia realmente ausente (por exemplo, apagada pela rotina de 3 dias durante a montagem): a foto é preparada de novo a partir do original, reaproveitando a mesma rotina da preparação em lotes (extraída para uma função de uma foto só, sem mudar o lote de 3). Limite de 3 fotos refeitas por montagem; acima disso a montagem é interrompida e a tela continua em "Preparando fotos", como já faz hoje, sem erro.

### 2. Mensagens

- Cópia não obtida depois das tentativas: "Não foi possível carregar a foto preparada. Tente emitir novamente."
- Original não encontrado: "Arquivo original da foto não encontrado. Envie a foto novamente."
- Original ilegível: mantém "Não foi possível ler ou preparar o arquivo original."
- A emissão continua bloqueada em todos esses casos.

### 3. O que não muda

Layout do laudo e do termo, preparação em lotes de 3, limites de tamanho do PDF, tela de Revisão, banco de dados e dados das vistorias. Sem migração.

## Testes

Automatizados (em `src/lib/vistoria/` e `tests/vistoria/`, rodam em `test:vistoria`):

1. Laudo padrão de saída com 188 fotos na distribuição da vistoria afetada (Hall 10, Sala 35, Cozinha 30, Lavanderia 32, Corredor 4, Quarto 01 27, Quarto 02 18, Banheiro 30, Medidor de água 2): PDF com 188 imagens e nenhuma falha.
2. Carregador isolado: pedidos em pares simultâneos, fora de ordem e repetidos da mesma foto entregam todas as fotos, com uma consulta por grupo.
3. Termo de entrada com mais de 100 fotos (o teste atual de 125 permanece) e laudo padrão com mais de 100.
4. Falha transitória na consulta das cópias: repetida e concluída.
5. Cópia ausente com original presente: refeita e incluída; original ausente: emissão bloqueada com a mensagem correta.
6. Memória: o carregador nunca mantém mais que poucos grupos ao mesmo tempo.

O cliente simulado `tests/vistoria/pdf-storage-fixture.ts` ganha suporte a falha injetada, consulta de uma foto e contagem de consultas.

Também: verificação de tipos, build, `test:vistoria` e `test:vistoria-ui`.

Na tela (ambiente de teste, mesmo banco da produção):

7. Criar uma vistoria de saída avulsa identificada como "TESTE INTERNO - NAO E VISTORIA REAL", com 110 fotos geradas, sem vínculo com contrato real; preparar as fotos, usar "Verificar PDF para emissão", baixar a prévia, emitir o laudo final e conferir o download com as 110 fotos.
8. Limpeza: remover a vistoria de teste, suas fotos, cópias preparadas, o PDF emitido e qualquer cadastro de apoio criado para o teste, informando os identificadores removidos. Se a tela não permitir excluir uma vistoria já emitida, a remoção será feita diretamente pelo identificador da vistoria de teste, e somente dela.

A vistoria `318e6454…` não será emitida, alterada nem excluída. Depois da correção publicada, ela pode ser emitida pela própria tela com as fotos já salvas.

## Pontos a saber

- A correção só vale no sistema em uso depois que o aplicativo for publicado; não publico sem pedido.
- As cópias preparadas da vistoria afetada expiram em 3 dias (por volta de 21/12). Se a emissão for depois disso, a tela prepara as 188 fotos de novo sozinha, sem reenvio.
- Na prévia em rascunho do laudo padrão, uma foto que falha hoje não bloqueia: fica um espaço vazio. Com o carregador corrigido as fotos passam a vir; não altero essa regra da prévia, que está fora do escopo.
- O teste na tela cria e remove dados de teste no banco real; a aprovação deste plano autoriza essa criação e a remoção descrita no item 8.

## Detalhes técnicos

- `preparedImageLoader(photos, sb, admin)`: `Map<path, índice>`, grupo = `floor(índice / 6)`, `Map<grupo, Promise>` para leituras em andamento, `Set` de grupos já lidos, buffer com teto de 12 entradas.
- Extração de `prepareOne(photo, sb, admin)` de `preparePrintBatch`, devolvendo os bytes e gravando a cópia (mesmo `upsert`).
- Interrupção por excesso de cópias ausentes: erro interno capturado em `buildPreparedInspection`, que devolve `progress` (mesmo contrato já usado pela tela).
- `retryRead` só nas leituras; a gravação da cópia continua sem repetição automática.
- Função do carregador exportada para o teste isolado.
- Regra registrada em `src/lib/vistoria/AGENTS.md`: o carregador de fotos do PDF não pode depender da ordem dos pedidos.
