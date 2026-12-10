# Bonificações de agenciamento: vínculo com os imóveis, códigos e troca

## Objetivo
Cada bonificação passa a ter a lista explícita dos agenciamentos que a compõem. A tela mostra os códigos Cordial e Morar de cada imóvel, e o corretor dono ou o admin troca um imóvel de uma bonificação pendente por outro elegível. Metas (8 + 4 placas na Venda, 10 no Aluguel), regra do checklist, gatilhos de códigos e notificações ficam como estão.

## Estado atual conferido
- `agenciamento_bonuses` não tem tabela de itens; `agenciamento_bonus_items` não existe.
- `agenciamento_bonus_recalc` só conta, insere com `ON CONFLICT DO NOTHING` e cancela as pendentes acima do nível calculado; nunca reabre.
- Hoje há 14 bonificações: 13 pagas e 1 cancelada. Não há nenhuma pendente nem aprovada.
- Todas as 13 pagas têm, hoje, agenciamentos válidos suficientes no ciclo para o backfill completo (Venda: 8 por nível com 4 placas ou mais; Aluguel: 65 válidos para 6 níveis).
- A bonificação `d2743d9f` (Venda nº 1, 10/2026) está cancelada, e o corretor tem hoje 8 válidos com 5 placas nesse mês.
- Políticas atuais: `bonuses_select_scope` (dono, admin, secretaria), `bonuses_update_admin`, mais as duas restritivas `meta_reviewer_block` e `atendimentos_viewer_block`.
- Última migração no banco: 0150. A nova será a 0151, criada e aplicada pelo migrador oficial.

## Etapa 1 — Banco (migração 0151)

Tabelas novas
- `agenciamento_bonus_items`: `bonus_id` (FK, `ON DELETE CASCADE`), `agenciamento_id` (FK, `ON DELETE SET NULL`), `origem` (`automatico`, `troca_manual`, `backfill`), `vinculado_por_id`, `vinculado_em`, `ativo`, mais uma cópia dos códigos Cordial/Morar e do endereço curto no momento do vínculo.
- Índice único parcial em `agenciamento_id WHERE ativo`.
- `agenciamento_bonus_item_changes`: `bonus_id`, `agenciamento_removido_id`, `agenciamento_incluido_id`, `motivo`, `origem`, `feito_por_id`, `feito_por_nome`, `feito_em`.
- RLS nas duas: leitura com a mesma regra de `bonuses_select_scope`; nenhuma escrita direta; as duas políticas restritivas de `meta_reviewer` e `atendimentos_viewer`.

Coluna nova
- `agenciamento_bonuses.cancelamento_origem` (`automatico`, `manual` ou nulo).
- Gatilho `BEFORE UPDATE` em `agenciamento_bonuses`: ao cancelar fora da recalc grava `manual` e desativa os itens; ao sair de cancelada limpa a coluna; recusa aprovar ou pagar bonificação incompleta, com mensagem em português.

Backfill
- Venda, por corretor e mês: válidos em ordem de `data_agenciamento`, `created_at`. Cada nível recebe os 4 mais antigos com placa e depois os 4 mais antigos restantes, preferindo os sem placa. Isso mantém o resultado igual ao cálculo atual `LEAST(total/8, placas/4)`.
- Aluguel, por corretor: válidos em ordem cronológica, 10 por nível.
- Itens com origem `backfill`. Se faltar item para um nível pago, vincula os que houver, sem mudar o status.
- A única cancelada existente (`d2743d9f`) recebe `cancelamento_origem = 'automatico'`, conforme o seu relato de 20/10/2026.

Recalc reescrita (`agenciamento_bonus_recalc`)
- Aprovadas e pagas ficam congeladas.
- Pendente com item que deixou de valer: troca sozinha por um válido livre do mesmo ciclo, respeitando as placas, com registro na auditoria (`automatico`); sem substituto, fica pendente e incompleta.
- Reabre como pendente a cancelada com origem `automatico` quando houver itens livres para completá-la, sem notificar.
- Cria nível novo quando os válidos livres do ciclo completam a meta; a notificação existente segue só na criação.
- `listings_count` e `placas_count` passam a refletir os itens da bonificação pendente; nas pagas ficam como estão.

Troca manual (`agenciamento_bonus_swap_item`)
- `SECURITY DEFINER`, executável só por `authenticated`, com bloqueio da linha da bonificação.
- Regras: admin ou corretor dono; status pendente; incluído do mesmo corretor e finalidade, válido e livre; Venda no mesmo mês, com exceção de outro mês só para admin; motivo obrigatório; o nível continua com 4 placas ou mais.
- Grava a auditoria e devolve o novo estado.

Leitura (`agenciamento_bonus_details`)
- RPC `SECURITY INVOKER` que devolve, por bonificação, os itens com códigos, imobiliária, endereço curto, data, placa, válido (com motivo), validado pelo admin, e os totais "válidos x meta" e "incompleta".
- Segunda leitura para os elegíveis de uma troca, com a mesma regra da RPC de troca.

## Etapa 2 — Servidor e tipos
- `listAgenciamentoBonuses` passa a devolver itens, totais e histórico de trocas.
- Nova função de servidor para a troca e outra para listar elegíveis.
- `src/types/agenciamento.ts` e `rowToBonus` ganham os campos novos; os tipos do banco são regenerados pelo migrador.
- Regras puras novas em `src/lib/agenciamentos/bonus-items.ts`: texto do chip, estado (verde, âmbar, vermelho), "x/meta", "incompleta", filtro de elegíveis e regra de placas.

## Etapa 3 — Interface
- `AgenciamentoBonusPanel` e `AgenciamentoBonusRegistryDrawer`: chips "C 1395 · M 3394" por imóvel, endereço curto em segundo plano, ícone de placa na Venda, cor por estado e motivo no tooltip. O clique abre o `AgenciamentoDetailDrawer`.
- Pagas e aprovadas: só leitura, com o título "Imóveis desta bonificação".
- Pendentes: resumo "7/8 válidos · falta 1" e botão "Trocar" no chip com problema (em todos os chips para o admin).
- Diálogo de troca: busca por código Cordial, código Morar ou endereço, lista de elegíveis, prévia "a bonificação ficará 8/8 válida", campo de motivo e atualização do card ao confirmar.
- "Aprovar" e "Marcar como paga" desabilitados enquanto incompleta, com o aviso.
- Drawer: histórico de trocas e busca também por código Cordial ou Morar.
- Tela principal continua sem as canceladas; as pendentes incompletas aparecem porque deixam de ser canceladas.

## Etapa 4 — Testes e conferência
- Unitários em `src/lib/agenciamentos/bonus-items.test.ts`, incluídos no script `test`.
- Teste SQL em `tests/agenciamentos/`, lendo o arquivo da 0151: índice único parcial, regras da troca por papel e status, mês diferente para corretor e para admin, reabertura só de cancelamento automático, bloqueio de aprovar incompleta.
- Depois de aplicar: itens por bonificação paga (Venda 8 com 4 placas ou mais; Aluguel 10), agenciamentos em mais de uma bonificação ativa = 0, estado da `d2743d9f` (pendente, 8 itens, 5 placas) e nenhuma notificação nova.
- Suíte existente, build e conferência das telas no preview como admin e como corretor.

## Pontos de decisão (sigo com o padrão indicado, salvo orientação contrária)
1. Exclusão de agenciamento vinculado: o item permanece com a cópia dos códigos e o vínculo fica nulo, para a bonificação paga não perder o histórico. A alternativa seria impedir a exclusão.
2. Cancelamento automático: como a recalc deixa de cancelar o que pode ser corrigido, só cancela sozinha a pendente que ficar sem nenhum item válido.
3. A reabertura da `d2743d9f` acontece dentro da própria migração e deixa a bonificação pendente, aguardando a conferência do admin.
4. Publicação: a migração entra em produção ao ser aplicada; as telas novas só aparecem no site após publicar. A recalc nova é compatível com a tela atual.
