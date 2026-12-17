# Descrição do anúncio no padrão Cordial e Morar

## O que foi conferido
- A IA hoje só escolhe um tipo de abertura e até três destaques; as frases são fixas e os textos digitados (pontos fortes) não chegam a ela.
- A lista de características é reordenada pelos destaques da IA, e comodidades como churrasqueira e lavanderia entram em Diferenciais junto com os pontos fortes, sem ajuste de maiúscula.
- O rodapé (convite, valor e aviso) é sempre acrescentado, mesmo quando o texto já os traz. Dos 8 imóveis com anúncio gerado, 7 têm o convite neutro antigo; o M 3479 tem texto próprio.
- Ao abrir a revisão, o rascunho salvo tem prioridade sobre a descrição atual do imóvel, e a aprovação grava o rascunho por cima (caso do M 3479).
- "Mobiliado" é gravado como texto ("true"/"false"); os sites só mostram "Mobiliado" quando o valor é "true". Não há trava no banco que impeça um terceiro valor.
- Nos sites, a descrição é quebrada linha a linha e as linhas em branco são descartadas; no site da Morar os parágrafos não têm espaço entre si.
- A revisão do anúncio existe só no cadastro novo; a ficha do imóvel mostra a descrição sem botão de cópia.

## O que muda

### 1. Texto gerado no modelo oficial
Estrutura, com uma linha em branco entre os blocos:

```text
✨ Frase de impacto

Parágrafo introdutório

📍 Bairro – Cidade/UF

🏡 Características do imóvel:
🔹 dormitórios · suítes · banheiros · sala integrada · cozinha planejada ·
   espaço gourmet / churrasqueira · lavanderia · vagas · metragem (nesta ordem)

✨ Diferenciais:
✔️ Semi mobiliado ou Mobiliado · Climatizado · Condomínio monitorado ·
   Portão eletrônico · Piscina · Salão de festas · Elevador · Financiável ·
   Aceita permuta · demais pontos fortes digitados

🛋️ Permanecem no imóvel:
* itens

📲 Entre em contato com a equipe da Cordial Imóveis / Morar Imóveis e agende sua visita.

💰 Valor (ou "Valor sob consulta", com "/ mês" no aluguel)

⚠️ Aviso oficial
```

- Suítes ficam em linha própria logo após dormitórios, como no modelo.
- O título "Casa à venda no bairro ..." deixa de existir, o que elimina "bairro Bairro". O cadastro dos bairros não é tocado.
- A ordem das características é fixa; a IA não reordena mais nada.
- Sala integrada, cozinha planejada, espaço gourmet, churrasqueira e lavanderia passam para Características.
- Cada item digitado ganha inicial maiúscula; itens repetidos ou iguais a uma comodidade marcada aparecem uma vez só.
- Linhas de "Pontos fortes" que falam de permanência ("ficam os móveis", "permanece o ar-condicionado") vão para "Permanecem no imóvel".
- Blocos sem itens não aparecem.

### 2. Frase de impacto e parágrafo pela IA
- Novo campo curto "Sugestão de frase de impacto / destaque" (até 160 caracteres), guardado junto do rascunho do anúncio.
- A IA recebe a sugestão, os pontos fortes (sem notas internas), tipo, finalidade, bairro, cidade, contagens, áreas, comodidades e condições. Rua, número, complemento, proprietário, contatos e informações internas continuam fora.
- A IA devolve só duas coisas: frase de impacto e parágrafo. Com sugestão, desenvolve a ideia do corretor; sem sugestão, cria uma abertura específica do imóvel.
- Conferência da resposta antes de usar: tamanho (frase até 120 caracteres em uma linha, parágrafo até 600), sem números que não estejam no cadastro, sem valor em reais, telefone, e-mail, link, nome de rua ou as frases antigas. Se reprovar, falhar, demorar ou bater o limite, entra o texto alternativo.
- Texto alternativo sem IA: a frase usa a sugestão do corretor quando houver; senão, é montada a partir do tipo, do bairro e dos dados mais fortes do imóvel, com variações de redação para os imóveis não saírem iguais. O parágrafo usa só dados cadastrados.
- Limite de uso, edição livre e publicação só após aprovação continuam como estão.

### 3. "Semi mobiliado"
- O campo passa de marcar/desmarcar para três opções: Não mobiliado, Semi mobiliado, Mobiliado.
- Sem mudança no banco: "Semi mobiliado" é gravado como um terceiro valor no mesmo campo. Os 17 imóveis mobiliados e os 138 não mobiliados continuam exatamente como estão.
- Nos sites e nos filtros, semi mobiliado não é tratado como "Mobiliado" (o selo e o filtro "Mobiliado" seguem valendo só para mobiliado). Na ficha do Gestão aparece "Semi mobiliado". A vistoria já reconhece esse valor.

### 4. Tela do cadastro
A etapa "Descrição" passa a se chamar "Texto do anúncio" e mostra os campos numerados na ordem do texto:

1. Sugestão de frase de impacto (o corretor preenche; a IA desenvolve)
2. Localização (preenchida pelo sistema, com atalho para a etapa Localização)
3. Características e cômodos: resumo de dormitórios, suítes, banheiros, vagas e áreas vindo das etapas anteriores (com atalho para editar) e as marcações de sala integrada, cozinha, gourmet, churrasqueira e lavanderia
4. Diferenciais e pontos fortes: resumo de mobília, financiamento e permuta (com atalho), marcações de climatizado, monitorado, portão, piscina, salão de festas e elevador, e o campo "Pontos fortes"
5. Itens que permanecem no imóvel, em destaque

- Cada item indica "você preenche" ou "preenchido pelo sistema".
- Os campos de contagem, área, mobília e valores continuam nas etapas onde estão hoje; aqui aparecem como resumo, para não duplicar digitação.
- Aviso leve quando "Pontos fortes" parecer ter itens que permanecem, com o botão "Mover para Itens que permanecem".
- A prévia por destino mostra o texto final com emojis e espaçamento, e ganha o botão "Copiar legenda" em cada marca.

### 5. Proteção das descrições existentes
- Ao abrir a revisão, se a descrição atual do imóvel for diferente da última gerada/aprovada pelo fluxo (editada à mão ou já no padrão), o editor abre com o texto existente, marcado como edição manual.
- Aprovar um texto que substitui uma descrição editada à mão exige confirmação explícita ("Substituir a descrição atual?"). A conferência é repetida no servidor.
- O rodapé só acrescenta o que falta: se o texto já tem convite, valor ou aviso, a parte correspondente não é repetida, ao salvar e ao aprovar.
- Se o texto escrito à mão citar uma marca e o imóvel for para as duas, a revisão avisa, sem alterar o texto.
- Nenhuma descrição existente é reescrita. Os 7 anúncios já aprovados continuam com o convite e o aviso que têm hoje. "Gerar nova versão" continua disponível, imóvel a imóvel.

### 6. Sites e legenda
- Nos sites da Cordial e da Morar, a descrição passa a ser dividida pelos blocos (linhas em branco), com espaço entre eles nas duas marcas; as linhas dentro de um bloco continuam uma abaixo da outra. Descrições antigas escritas linha a linha ficam com as linhas mais próximas na Cordial (hoje cada linha tem um espaço próprio), sem perder conteúdo.
- Botão "Copiar legenda" na ficha do imóvel: copia o texto completo com emojis e linhas em branco. Com as duas marcas publicadas, permite escolher Cordial ou Morar; o texto é o mesmo que o site mostra, com a rua oculta quando for o caso.

## Ordem de execução
1. Gerador novo e conferência da resposta da IA, com testes.
2. Ajuste no banco para o convite por marca (item técnico abaixo), com teste.
3. Campo de sugestão, três opções de mobília, etapa numerada e aviso de permanência.
4. Proteção na abertura e na aprovação.
5. Exibição nos sites e "Copiar legenda".
6. Teste completo pela tela com um imóvel identificado como teste, publicado nas duas marcas, conferência nos dois sites, cópia da legenda e proteção de texto editado; depois retirada e remoção do imóvel, dos códigos reservados e do agenciamento automático de teste, com confirmação.
7. Relatório com o resultado de cada teste e a migração criada. O aplicativo não é publicado por mim.

## Detalhes técnicos
- `src/lib/imoveis/registration-ad.ts`: `adExtrasSchema` ganha `impact` (padrão vazio, rascunhos antigos continuam válidos); `adAmenities` separado em cômodos e diferenciais; `adBody(facts, opening?)` no modelo novo; `adSuggestionSchema` vira `{ headline, paragraph }`; `validateAdOpening(facts, raw)` e `fallbackOpening(facts)` puros; `canonicalAd` com detecção de convite, valor e aviso já presentes; novas constantes `AD_VISIT` ("📲 Entre em contato com a nossa equipe e agende sua visita."), `AD_NOTICE` oficial; detector de permanência exportado para a tela.
- Impressão digital da revisão (`adReviewFacts`): mobília continua booleana e "semi" entra só quando marcado, e a sugestão fica fora, para não acusar "Dados alterados desde a revisão" nos anúncios já aprovados.
- `registration-ad.server.ts`: `requestSolSuggestion` envia fatos e textos públicos, saída estruturada com as duas chaves, mais tokens de saída e tempo-limite maior; a resposta passa por `validateAdOpening`. `approveRegistrationAd` recebe `replaceExisting` e recusa quando a descrição atual difere do último texto aprovado e do novo sem confirmação. Nova função autenticada para a legenda da ficha, reutilizando `property_registration_ad_preview` (sem migração).
- `useRegistrationAd.ts`: texto inicial compara `descricao_imovel` com `approval.text`; remove a reordenação por destaques; chave da geração inclui sugestão e pontos fortes.
- `mobiliado.ts`: leitura e gravação de três estados (`'true' | 'semi' | 'false' | null`); `PropertyWriteInput.mobiliado` e os pontos que hoje assumem booleano (formulário, edição, ficha, histórico) ajustados. As views dos sites já devolvem vazio para qualquer valor que não seja sim/não, então nada muda nelas.
- Migração 0162 (aditiva): `CREATE OR REPLACE` de `property_ad_description` para trocar também o novo convite neutro por "📲 Entre em contato com a equipe da [marca] e agende sua visita.", mantendo a troca antiga para os textos já aprovados e os mesmos privilégios. A prévia por marca usa essa função, então passa a refletir o novo convite. Sem alteração de dados.
- `DetailPage.tsx`: divisão por `/\n\s*\n/`; espaçamento entre parágrafos no bloco final de `site.css` e `morar.css`. Teste de renderização para texto novo e antigo.
- Testes: `registration-ad.test.ts` reescrito (ordem, separação dos blocos, permanência, maiúsculas, duplicatas, emojis, linhas em branco, três estados de mobília, blocos vazios, rodapé sem duplicar, texto alternativo), validação da IA (com sugestão, sem sugestão, número não cadastrado), teste de banco da troca por marca nos dois convites, teste de renderização dos sites e `mobiliado.test.ts`.
- Regra nova no guia de `src/lib/imoveis` sobre o modelo oficial e a montagem do rodapé.

## Pontos de atenção
- Os textos digitados pelo corretor (sugestão e pontos fortes) passam a ser enviados à IA; hoje só vão números e indicadores. Se um ponto forte citar a rua de um imóvel com endereço oculto, a proteção do site continua removendo a rua do texto publicado.
- "Semi mobiliado" não aparece como característica estruturada nos sites, só no texto da descrição. Um selo próprio nos sites fica como ideia opcional.
