# Termos externos e condomínio no recibo

Validação em 30/11/2026 com dados fictícios, em Chrome a 1280 × 920 e 390 × 844. A referência visual orientou a posição da alternativa de PDF nos cards e a hierarquia da seção de descontos. As capturas abaixo usam os componentes do Gestão com transporte local, banco PostgreSQL isolado e armazenamento de teste.

## Termo de vistoria externo

| Estado | Desktop | Celular |
| --- | --- | --- |
| Conferência com locação, tipo, data opcional e prévia | [Abrir captura](conferencia-termo-desktop.webp) | [Abrir captura](conferencia-termo-celular.webp) |
| Entrada registrada, documentos disponíveis e saída liberada | [Abrir captura](termo-registrado-desktop.webp) | [Abrir captura](termo-registrado-celular.webp) |

O cenário histórico utiliza a data de vistoria 15/01/2024 e registra a conferência no dia do teste. Os originais foram baixados e comparados byte a byte. [PDF fictício de entrada](termo-entrada-ficticio.pdf) · [PDF fictício de saída](termo-saida-ficticio.pdf)

O vínculo é uma versão em `inspection_documents` com origem externa, autor e hora de conferência, tipo e contrato pela inspeção, data opcional do documento, hash e referência ao objeto privado. O PDF importado não tem snapshot de inspeção estruturada. Um rascunho aproveitado mantém seus cômodos e evidências persistidos. A equipe deve sincronizar arquivos e textos pendentes no aparelho antes de confirmar. O PDF fica bloqueado para substituição automática depois da conferência. A conferência registra o vínculo no sistema e as assinaturas permanecem documentadas, quando presentes, no próprio arquivo.

Um PDF já cadastrado em Anexos pode ser escolhido explicitamente. A validação exige que a cópia no armazenamento privado pertença ao mesmo contrato. A mesma cópia é vinculada e protegida por referências do banco. Arquivos originais com senha exigem uma cópia de leitura conferida pela equipe. O upload aceita PDFs de até 5 MB.

O objeto de um upload novo tem caminho determinístico por contrato, tipo e SHA-256. Se a resposta de registro falhar, o mesmo PDF e a mesma data podem ser reenviados. Só o termo registrado fica visível no fluxo. Uma falha definitiva ou o envio que perdeu uma disputa pode deixar um objeto órfão nesse diretório protegido. Para limpeza operacional, pause as importações e confira objetos antigos de `<contrato>/vistorias-externas/` sem referência em `inspection_documents.external_object_id`. Remova somente os confirmados como órfãos pela API do Storage. Nunca remova os originais de Anexos nem faça DELETE direto da tabela do Storage.

## Recibo

| Estado | Desktop | Celular |
| --- | --- | --- |
| Escolha do destino do condomínio | [Abrir captura](recibo-condominio-desktop.webp) | [Abrir captura](recibo-condominio-celular.webp) |
| Descontos do proprietário e aviso de privacidade | [Abrir captura](recibo-descontos-totais-desktop.webp) | [Abrir captura](recibo-descontos-totais-celular.webp) |
| Prévia da última seção e botão de emissão | [Abrir captura](recibo-previa-final-desktop.webp) | [Abrir captura](recibo-previa-final-celular.webp) |

| Destino de R$ 263,08 | Locatário paga | Proprietário recebe | PDFs sintéticos |
| --- | ---: | ---: | --- |
| Repassar ao proprietário | R$ 897,59 | R$ 831,85 | [Cordial](recibo-cordial-repassar.pdf) · [Morar](recibo-morar-repassar.pdf) |
| Reter para pagar o boleto | R$ 897,59 | R$ 568,77 | [Cordial](recibo-cordial-reter_boleto.pdf) · [Morar](recibo-morar-reter_boleto.pdf) |

A via do locatário continua cobrando o condomínio. A do proprietário omite o crédito quando retido e mostra uma nota informativa. A via interna identifica o destino e o montante retido. Os comprovantes ficam no armazenamento privado do contrato e seus caminhos não aparecem nas vias.

O cálculo ativo de recebimento do proprietário está no modelo de recibo. O mesmo rateio em centavos é usado na prévia, no PDF, no registro e no modelo de referência de repasses. As tabelas de repasse manual não têm consumidor ativo na aplicação. O boleto continua usando apenas as linhas do locatário, e a NFS-e conserva seu serviço de emissão. Alterar o destino não chama esses serviços.

## Validação e ativação

- Testes de aluguéis com as migrações do repositório em PGlite. Referências de armazenamento simulam o isolamento do Storage, e os testes cobrem Cordial, Morar e contrato ambas, revisão do contrato, precedência da saída, concorrência e proteção dos originais.
- Testes de recibos e do fluxo de Aluguéis e Vistorias. Cobertura de valores em centavos, compatibilidade histórica, ajuste recorrente, comprovante privado, saldo negativo e rejeição de divergência.
- Navegador local através de `tests/rentals/browser-external-receipt.ts`. Inclui interrupção entre upload e vínculo, retry, recarga, acesso às duas versões externas e reabertura do recibo por download. A regressão nativa `tests/vistoria/browser-term.ts` emitiu e reabriu o termo pelos dois menus em ambas as marcas. As vias nativas preservam os campos destinados às assinaturas manuais.
- Checagem de tipos e build de produção local. A homologação do binário usa backend e storage isolados, sem dados, pagamentos ou emissões reais.

**Migração pelo Lovable.** A migração `0124_rental_external_inspection_receipt` foi executada pelo conector SQL do projeto Gestão Cordial em um bloco transacional que força rollback. Uma consulta posterior confirmou a ausência das duas RPCs novas e da política de leitura nova. A execução foi apenas de validação. SHA-256 do SQL validado: `c12ee2e9c7c0dd35df4860071a0f5ddbf8e7f2479d3a581c339d7a8d5354ddd2`.

**Ativação após aprovação.** Valide a versão em homologação com credenciais próprias. Em produção, abra uma janela curta para emissão de recibos, aplique a migração 0124 pelo conector com registro no fluxo do journal Drizzle e publique o backend e a interface compatíveis antes de reabrir a emissão. O servidor antigo gravava recibos diretamente pela sessão do navegador. A migração faz esse caminho falhar de forma explícita até que o novo servidor esteja disponível. Use o pós-deploy para conferir os acessos de Secretaria e a leitura de PDFs de ambas as marcas.

**Rollback.** Nenhuma emissão antiga é recalculada. Recibos arquivados são reabertos pelo arquivo original, e o destino ausente tem a semântica histórica de repasse. Se houver falha após a ativação, suspenda novas importações e emissões afetadas e corrija a partir de uma versão compatível que conserve a leitura externa, a guarda da saída e o destino retido. Mantenha a migração aditiva e os originais. Reverter integralmente ao servidor anterior perderia a leitura de termos externos e o entendimento do campo `condominioDestino`. Uma reversão anterior ao primeiro uso só é aceitável após checar a inexistência de vínculos externos e recibos com o novo campo, em novo change aprovado e pelo journal.
