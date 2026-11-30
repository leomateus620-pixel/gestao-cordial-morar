# Download da via do locatário

O menu **Baixar recibo** do recibo emitido oferece a via avulsa em primeiro lugar e identifica o PDF de três vias como **Uso interno**. A competência identifica tanto o item aberto quanto os nomes dos arquivos.

| Cenário | Desktop | Celular | PDFs fictícios |
| --- | --- | --- | --- |
| Cordial · 12/2026 · condomínio repassado | [Menu](desktop-cordial.webp) | [Menu](celular-cordial.webp) | [Via do locatário](cordial-12-2026-locatario.pdf) · [Três vias](cordial-12-2026-interno.pdf) |
| Morar · 01/2027 · condomínio retido | [Menu](desktop-morar.webp) | [Menu](celular-morar.webp) | [Via do locatário](morar-01-2027-locatario.pdf) · [Três vias](morar-01-2027-interno.pdf) |
| Legado · 11/2026 · identificação ausente no snapshot | [Aviso e opção interna](desktop-legado.webp) | [Aviso e opção interna](celular-legado.webp) | [Original](cordial-11-2026-interno.pdf) |

A via isolada mostra **R$ 897,59** nas duas marcas, incluindo **R$ 263,08** de condomínio. O texto extraído confere com a via equivalente no PDF de três vias. A despesa fictícia do proprietário aparece apenas no original interno. A via isolada usa um modelo restrito às linhas e ao cabeçalho do locatário. Seu PDF começa vazio e reutiliza o desenho da primeira via.

## Compatibilidade e privacidade

As novas emissões registram o cabeçalho impresso em `rental_emissions.valores.identificacaoViaLocatario`. O campo é opcional e tem schema estrito e versão própria. A identidade das partes e o endereço ficam congelados com os valores e a competência da emissão. A versão usa os ativos institucionais da marca registrada. Recibos com snapshot insuficiente ou inconsistente apresentam a explicação no menu e continuam com acesso ao original privado quando disponível. Um arquivo legado que exista somente em link externo precisa de cópia privada para aparecer como download interno.

Os dois downloads usam a emissão, a locação e a competência sob as regras do usuário autenticado. A autorização inclui o escopo da marca registrada e o acesso da administração. O arquivo completo passa pelo endpoint autenticado como anexo com `Cache-Control: private, no-store`. O download avulso recebe somente os dados necessários para renderizar aquela via. Nem o formulário nem o contrato vigente entram no cálculo do PDF baixado.

## Verificação

- 245 testes na suíte de recibos, incluindo comparação dos operadores de texto das duas vias, verificação da ausência de campos internos e fallback para legado.
- 13 testes no banco isolado de Aluguéis. O teste exercita as RPCs de autorização e RLS existentes, as duas marcas, competência divergente e arquivo privado. O total de emissões e os snapshots permanecem iguais depois dos downloads.
- 18 testes de interface de Aluguéis. O roteiro local `tests/rentals/browser-receipt-download.ts` usa o menu real, Chromium a 1280 × 900 e 390 × 844, teclado e toque, banco isolado e armazenamento de teste. Confirma as duas ações, a troca de competência, recarga, bloqueio entre marcas e igualdade de bytes do original.
- Typecheck e build de produção verificados.

A alteração usa o JSON e as políticas existentes. O merge dá continuidade à PR #61 e a publicação em produção depende de aprovação. Para o teste manual local, rode o Vite com `tests/vistoria/vite.config.ts` e execute `tsx tests/rentals/browser-receipt-download.ts` com Playwright disponível no ambiente.
