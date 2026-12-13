# IMPOSSIBLE.md

Registro de verificações externas pendentes. Reavaliar quando o conector mudar.

---

## [2026-12-12] Aplicar o journal de contatos no Gestão Cordial sem chat

- **Status:** `OPEN`
- **Diagnosis:** `missing-check`
- **Model / Harness:** Codex, Lovable conectado à conta Cordial, PostgreSQL com Drizzle
- **Goal:** Confirmar aplicação e permissões no ambiente de destino antes da PR dependente.
- **Prompt used:**
  > Usar somente o conector direto do Lovable, sem comandos por chat, e não abrir PR dependente sem aplicação validada.
- **Context:** A main 4e569f02 e o Lovable já contêm a PR #79. O journal dessa base termina em 0155.
- **Failing check:** get_database_status confirmou o banco. query_database permitiu a conciliação em leitura, mas a ferramenta proíbe DDL com drizzle/migrations. Não há ação direta para aplicar o journal entre as ferramentas disponíveis. Nenhum DDL foi enviado. Nova leitura em 13/12 confirmou que a RPC de registro e a tabela de recibos ainda estão ausentes no destino.
- **Next time, try:** Verificar se o Lovable passou a oferecer um executor direto de migrações versionadas. Conferir o journal, privilégios e a primeira operação real antes de atestar publicação. Testes locais não substituem essa verificação.
