# Correção da data de assinatura no formulário de aluguel

## Objetivo
Pastas de locação antigas (início/fim em 2024/2025) devem salvar sem erro, inclusive com a «Data prevista para assinatura» preenchida. Se uma data for inválida, o rodapé mostra uma mensagem curta em português, com o nome do campo e a aba, e nunca o JSON técnico.

## O que muda para a secretaria
- «Salvar alterações» e o salvamento do rascunho aceitam datas no formato do calendário, em ISO com hora e fuso, em datetime-local ou em DD/MM/AAAA, com ou sem hora. O sistema grava só AAAA-MM-DD.
- Deixar a data de assinatura vazia não dá erro.
- Mensagens de erro:
  - «Data prevista para assinatura inválida. Corrija na aba Contrato.»
  - «Data de início inválida. Corrija na aba Dados da locação.» (a data de fim tem mensagem igual)
  - Qualquer outro erro de validação vira «Não foi possível salvar: confira os campos de <aba>.»

## Etapas
1. Criar o normalizador `src/lib/rentals/calendar-date.ts`:
   - `normalizeCalendarDate(value): string | undefined | null`. Devolve `undefined` para vazio, nulo ou só espaços, a data `AAAA-MM-DD` quando o valor é aceito e `null` quando é inválido.
   - Para AAAA-MM-DD, ISO com hora, `Z`, `±hh:mm` ou datetime-local, usa os 10 primeiros caracteres da data como escritos. Assim o fuso nunca muda o dia (`2024-05-15T00:00:00.000Z` continua `2024-05-15`).
   - Para `DD/MM/AAAA`, com ou sem ` hh:mm[:ss]`, reordena a data.
   - Confere se o dia existe no calendário (por exemplo, 31/02 é recusado). Texto solto é recusado.
   - Exporta `calendarDateSchema` e `optionalCalendarDateSchema`. Os dois aplicam o normalizador e, se o valor for inválido, geram um erro customizado com a mensagem `invalid_calendar_date`.
2. Em `contract-workflow.ts`:
   - `templateOptionsSchema.signedOn` passa a usar `optionalCalendarDateSchema`.
   - `rentalWorkspaceSchema.dataInicio/dataFim` passam a usar `calendarDateSchema`. Vazio continua aceito como `""`, para não mudar a regra de rascunho incompleto. A obrigatoriedade continua sendo cobrada pela `validDate` atual em `checklist`/`validateFinal`.
   - A `validDate` não muda.
3. No servidor (`rentals.functions.ts`):
   - `replaceRentalContract` e `createRentalContract` passam a normalizar `dataInicio/dataFim` com o mesmo helper, no lugar do `.slice(0,10)`. Datas inválidas são recusadas com mensagem em português.
   - O `templateOptionsSchema.parse` (linha ~1533) passa a aceitar os novos formatos.
   - Na leitura (linha ~429), o `safeParse` herda a normalização. Hoje um `signedOn` longo descartaria todas as opções do modelo, e isso deixa de acontecer.
4. Na tela:
   - `RentalContractGenerator.tsx`: o campo `template-date` recebe o valor já normalizado, para o `type="date"` exibir a data.
   - `RentalFormModal.tsx`: ao carregar `initial` e ao montar o payload, normaliza `dataInicio`, `dataFim` e `template.signedOn`.
   - `handleSubmit` (linha ~704) e o salvamento do rascunho passam a usar `friendlyWorkflowError(cause, "salvar")`.
5. Em `workflow-errors.ts`:
   - Reconhece um `ZodError`, ou uma mensagem que seja um JSON de issues do Zod.
   - Pelo último elemento do caminho, mapeia `signedOn`, `dataInicio`, `dataFim` e demais campos para os rótulos e abas acima.
   - Nunca devolve o JSON.

## Sem migração e sem mudança em dados
As colunas `data_inicio/data_fim` já são do tipo `date`, e os `signedOn` gravados têm 10 caracteres. Nada é alterado em massa. A correção é só de validação e de tela.

## Testes (vitest)
- `src/lib/rentals/calendar-date.vitest.ts`, para o normalizador:
  - AAAA-MM-DD fica igual;
  - ISO com `Z` e com `-03:00` vira `2024-05-15`;
  - datetime-local;
  - DD/MM/AAAA com e sem hora;
  - vazio e espaços viram omisso;
  - 31/02/2024, `2024-13-01` e texto solto são recusados.
- Para os schemas: `templateOptionsSchema` e `rentalWorkspaceSchema` entregam AAAA-MM-DD nos quatro formatos, e um texto longo que não é data falha.
- Para as mensagens: `friendlyWorkflowError` com um ZodError de `signedOn` (too_big ou data inválida) cita «Data prevista para assinatura» e «aba Contrato». O mesmo vale para `dataInicio`/`dataFim` e «Dados da locação», e para a string JSON crua do print.
- Em `tests/rentals-ui`, para o formulário:
  - cadastrar um aluguel com início 15/05/2024, fim 15/05/2025 e assinatura em ISO com hora, e conferir que o payload grava AAAA-MM-DD;
  - editar um aluguel existente, preencher a assinatura, «Salvar alterações» e conferir o sucesso;
  - com um erro de validação simulado, conferir que o rodapé mostra a mensagem amigável e não mostra `"code"`.
- Rodar de novo os testes existentes de contrato/aluguel, de competência e do workflow-db, além da verificação de tipos e do build.

## Riscos e reversão
- Risco baixo, porque a mudança é só de validação e de tela. Uma data de início vazia no rascunho continua permitida, como hoje.
- Reversão: desfazer o commit. Nenhum dado precisa ser revertido.
- Sem publicação até o Leonardo autorizar.
