# CG-11 — Exclusão de pasta de aluguel com confirmação e mensagem clara

Escopo fechado: botão "Excluir" do detalhe do aluguel, pré-verificação, remoção segura dos dependentes, aviso de duplicidade no cadastro. CG-10 (datas) intacto. Nenhuma pasta real apagada ou alterada.

## O que muda para a secretária
1. "Excluir" abre um diálogo do sistema com o endereço, o que será removido junto (documentos, vistorias, recibos) ou o motivo do bloqueio com a sugestão de "Encerrar".
2. Qualquer falha (permissão, banco, rede) aparece em português; o painel continua aberto e os botões voltam a funcionar. Vale para Encerrar, Renovar e Marcar pago.
3. O painel só fecha após confirmação do servidor.
4. Ao cadastrar um aluguel igual a um existente (mesma imobiliária, imóvel e locatário), aparece aviso com link para a pasta existente e "Criar mesmo assim".

## Regras
- Permissão: administrador ou criador da pasta, com acesso à imobiliária; conferida no servidor. Outros: "Você não tem permissão para excluir esta pasta."
- Bloqueia (com texto fiscal atual + sugestão de Encerrar): boleto, NFS-e ou referência fiscal, documento `nota_fiscal`, repasse.
- Remove junto: vistorias em andamento/sem termo (ambientes, itens, mídias, notas, eventos), documentos anexados, recibos simples, vínculos de locatários, garantidores, reajustes, pastas do Drive (registro).
- Vistoria concluída com termo: só administrador, com confirmação reforçada (digitar "EXCLUIR"); demais perfis bloqueados.
- Imóvel e locatário que ficariam órfãos (sem outro contrato, vistoria ou vínculo) são removidos.
- Exatamente uma linha apagada; zero → "Esta pasta não foi encontrada ou você não tem permissão."
- Auditoria em `rental_drive_audit_log` (action `contract_delete`, quem, quando, contagens; sem CPF/telefone/nome).

## Detalhes técnicos
- Migração 0128 (aditiva): função `rental_contract_delete_cascade(p_contract uuid, p_actor uuid, p_allow_signed_inspection boolean)` SECURITY DEFINER, `search_path=public`, EXECUTE só `service_role`. Em uma transação: trava o contrato (`FOR UPDATE`), recalcula bloqueios (fail-closed, levanta erro com código próprio), apaga vistorias e filhos na ordem das FKs, documentos (exceto categoria fiscal, já bloqueada), demais dependentes, contrato, órfãos; grava auditoria; devolve JSON com caminhos de storage e IDs do Drive para limpeza posterior. Gatilhos existentes de boletos/NFS-e preservados.
- Função de leitura `rental_contract_deletion_impact(p_contract)` (service_role) com contagens e bloqueios; mesma lógica de bloqueio que a de exclusão.
- Modelo puro `src/lib/rentals/contract-deletion.ts`: decisão de bloqueio/permissão e tradução de erros (23503, 42501, gatilhos, códigos próprios) para português.
- `rentals.functions.ts`: `getRentalContractDeletionImpact` e `deleteRentalContract` reescrito — autentica, verifica papel/criador/agência com o cliente do usuário, chama a RPC com o cliente admin, depois limpeza de storage e lixeira do Drive como em `deleteRentalContractDocument` (melhor esforço, falha registrada no log, não desfaz).
- Duplicidade: `normalizeRentalKey` (minúsculas, sem acento, sem pontuação, bairro "Central/Balneária" ≡ "central balnearia") em `src/lib/rentals/duplicate-check.ts`; server fn `findDuplicateRentalContracts` só leitura; aviso no fluxo de criação sem bloquear.
- UI: `AlertDialog` em `RentalExpandedDetails.tsx`; `runAction` com `catch` + toast; `_app.alugueis.tsx` sem `window.confirm`; `useRentals.deleteMutation` propaga erro e invalida a lista no sucesso.

## Testes
- Unitários: bloqueios (boleto, NFS-e, nota fiscal, repasse), vistoria em andamento vs. concluída com termo por perfil, tradução de erros, normalização.
- Servidor (cliente simulado): sucesso, zero linha, permissão negada, bloqueios, contagens da pré-verificação.
- Interface (Vitest): diálogo abre/cancela, erro mostra toast e mantém painel, sucesso fecha.
- Banco (PGlite, com rollback, dados fictícios do próprio teste): remoção completa com vistoria/documento/recibo; recusa com boleto, NFS-e, repasse; órfãos removidos só quando sem outro vínculo.
- Suíte de aluguéis (incl. CG-10, competência, PR #51), suíte completa e typecheck.

## Após aprovação
Implementar, testar, aplicar a migração 0128 e publicar. Limpeza das duplicadas fica para pedido à parte.
