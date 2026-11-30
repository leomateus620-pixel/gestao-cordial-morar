# Conversa do primeiro contato na ficha do atendimento

## Objetivo
Mostrar o texto de "Histórico inicial" na ficha do atendimento, na lateral direita, acima do "Histórico estruturado", para todos os papéis que já abrem a ficha, incluindo Consulta de Atendimentos. Somente leitura.

## Confirmado no código
- `AtendimentoDetailDrawer.tsx` não usa `historicoInicial`; a lateral direita tem o aviso "Somente consulta" (linha ~472) e a seção "Histórico estruturado" (~593).
- O texto só aparece hoje no campo de `AtendimentoFormModal.tsx` (~925), aberto por "Editar atendimento", oculto para quem só consulta.

## Mudança
1. Em `src/components/atendimentos/AtendimentoDetailDrawer.tsx`, antes da seção `history-title`, nova seção `aria-labelledby="initial-history-title"`:
   - título "Conversa do primeiro contato" (rótulo auxiliar "Histórico inicial"), mesmo estilo visual do bloco ao lado;
   - corpo com `whitespace-pre-wrap break-words`, sem limite de altura que corte o texto (rolagem natural da coluna);
   - renderizada só quando `atendimento.historicoInicial?.trim()` não for vazio.
   - Nenhum botão, campo ou ação nova; nada muda em `useAttendanceReadOnly`, no formulário ou nas ações existentes.
2. Sem migração, sem mudança em policies, `canWriteAttendances`, `assertAttendanceWriter`, primeira abertura, menus ou CORDIAL bot. Nada é copiado para `attendance_history`.

## Testes
- Novo teste vitest da ficha (`tests/atendimentos/detail-initial-history.vitest.tsx`, com fixtures fictícias existentes):
  - `atendimentos_viewer` + atendimento com texto fictício multilinha: texto visível e quebras preservadas; sem "Editar atendimento", anotar, atribuir, enviar mensagem ou primeira abertura.
  - sem `historicoInicial` (vazio/espaços): seção ausente, histórico estruturado presente.
  - corretor/secretária/admin: veem a conversa e mantêm "Editar atendimento".
- Rodar os testes atuais de access-control, menu e atendimentos (incluindo deny-dominant do papel), typecheck e lint dos arquivos alterados.
- Nenhum conteúdo real de cliente em testes ou logs.

## Publicação
Com os testes desta mudança passando, publicar em produção.

## Riscos e reversão
Mudança só de tela; reverter removendo a seção.
