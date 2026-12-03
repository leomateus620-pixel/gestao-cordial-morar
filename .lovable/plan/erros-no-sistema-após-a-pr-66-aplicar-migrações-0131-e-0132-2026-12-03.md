# Erros no sistema após a PR #66 — aplicar migrações 0131 e 0132

## Diagnóstico (confirmado)
- Banco saudável: ativo, sem reinícios, disco 5%, memória 78%, 25/60 conexões, sem alertas. Não houve queda.
- A PR #66 (commit 000687c7, "Vincula visitas ao CRM e corrige o catálogo por imobiliária") entrou no código com duas migrações novas: 0131_catalog_owned_brand_projection e 0132_attendance_linked_visits.
- Nenhuma das duas foi aplicada: a última registrada no banco é a 0130 (id 157).
- O sistema já chama objetos dessas migrações. Exemplo real no preview: "Could not find the function public.attendance_upcoming_visits(p_ids)" — a função não existe no banco. Por isso Atendimentos (e provavelmente o catálogo de Imóveis) falham.

## O que fazer
1. Conferir os arquivos 0131 e 0132 (hash, journal, conteúdo aditivo, policies restritivas meta_reviewer_block / atendimentos_viewer_block em tabelas novas).
2. Aplicar as duas pelo migrador oficial, com o SQL original. Como a ferramenta exige gerar uma migração, criar só uma conferência técnica 0133 somente leitura (mesmo padrão da 0130), que falha se algum objeto da 0131/0132 faltar.
3. Depois do commit: conferir registro/hash no banco, funções e permissões, atualizar a tipagem gerada, typecheck/build e testes de Atendimentos e catálogo.
4. Abrir Atendimentos e Imóveis no preview e confirmar que os erros sumiram.

## Fora do escopo
Sem alteração de dados, lógica do app, sync Imobi, fotos ou crons. Publicar só com sua autorização (as funções no banco valem para o app publicado assim que aplicadas).
