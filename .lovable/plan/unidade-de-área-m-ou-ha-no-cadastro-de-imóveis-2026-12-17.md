# Unidade de área (m² ou ha) no cadastro de imóveis

## Objetivo
Permitir escolher m² ou ha em cada campo de área do cadastro, guardar a unidade, e fazer a área chegar com valor e unidade corretos à ficha, aos cards, ao anúncio, ao link de seleção, ao histórico, aos atendimentos e aos sites Cordial e Morar. Nenhum valor de área existente é alterado.

## O que foi conferido agora (somente leitura)
- O formulário tem cinco campos de área com rótulo fixo em m² e sem seletor de unidade.
- O banco tem colunas de unidade para área total, construída, terreno e privativa, vazias nos 941 imóveis. Não há coluna de unidade para área principal nem para área útil.
- Site Morar: a área só sai quando a unidade está gravada ou quando a conferência manual está marcada. As 427 publicações estão sem conferência, então nenhuma área aparece.
- Site Cordial: a área só sai com a conferência marcada. Estão marcadas as 443 publicações antigas; as 49 feitas pelo cadastro e as 68 liberadas pela administração estão sem.
- Os sites recebem só área útil, total, construída e terreno. 61 imóveis que não vieram da importação têm apenas a área principal preenchida.
- O link de seleção e os atendimentos usam a área principal; os atendimentos já mostram a unidade gravada ao lado do número, sem converter.
- Última migração no banco e no repositório: 0159.

## Ponto de atenção para sua decisão
1. Conversão em dobro. Hoje a regra do site Morar multiplica por 10.000 quando a unidade é "ha". Como o pedido é guardar sempre o valor em m², essa multiplicação precisa sair, senão 2,5 ha viraria 250.000.000 m². O mesmo vale para a Cordial: o plano não converte no site, apenas repassa o valor em m² e a unidade para exibição. Como nenhuma unidade está gravada hoje, nada muda para os imóveis atuais.
2. Efeito nos imóveis suspeitos. Ao liberar a área nos sites tratando unidade vazia como m², os imóveis cujo número parece estar em hectares passarão a aparecer também no site Morar (e em mais anúncios da Cordial) como "13 m²", "38,8 m²" etc., até serem corrigidos. O plano segue o pedido (não corrigir automaticamente) e entrega a lista para decisão. Se preferir, a correção desses imóveis pode ser feita logo depois, um a um, pela própria edição com o seletor "ha".

## Etapas

### 1. Regra única de área (módulo puro)
Novo módulo `src/lib/imoveis/area-unit.ts`, sem dependência de tela ou banco:
- unidades aceitas: `m2` e `ha`; vazio ou desconhecido conta como `m2`;
- converter valor digitado para m² (ha × 10.000) e m² para o valor de exibição (÷ 10.000);
- `formatArea(valorEmM2, unidade)`: "1.400 m²" e "2,5 ha" (até 4 casas, sem zeros à direita, pt-BR);
- escolha da área principal na ordem já usada na importação (privativa, total, construída, terreno).
`formatArea` de `src/types/property.ts` passa a delegar a essa função.

### 2. Banco (migração 0160, aditiva)
- Novas colunas `area_principal_unidade` e `area_util_unidade` (texto, vazias), com restrição que aceita apenas `m2`, `ha` ou vazio nas colunas novas. As colunas de unidade já existentes recebem a mesma restrição como "não validada" para linhas antigas, apenas para barrar valores novos fora da lista.
- `properties_catalog`: acrescentar as duas colunas ao final.
- Sites Cordial e Morar (`*_site_eligible`): área útil, total, construída e terreno saem sempre em m², sem depender da conferência manual e sem multiplicar; acrescentar ao final as quatro unidades de exibição. Quando as quatro áreas estiverem vazias e houver área principal, ela entra no campo indicado pelo "Tipo de área" (útil/privativa, total, construída, terreno) ou, sem tipo, em área total, com a unidade da área principal.
- Documento público dos dois sites (`*_site_documents`): acrescentar `areaUnits` ao lado de `areas`. Filtros e ordenação dos sites continuam iguais, em m².
- Link de seleção (`shared_selection_public`): acrescentar a unidade da área.
- Histórico (`property_history_fields`): incluir as seis colunas de unidade na lista de campos registrados.
- Anúncio do cadastro (`property_registration_ad_content`): incluir as unidades, para o texto ser refeito quando a unidade mudar.
- Marcar como descontinuada, por comentário, a conferência manual de área das duas marcas (a coluna fica onde está).
- Asserção final na própria migração: nenhuma linha de `properties` com valor de área diferente do anterior e as visões respondendo com as colunas novas.
- Não mexer nas funções de assinatura de conteúdo dos sites, para não invalidar revisões já feitas.

### 3. Cadastro e edição
- `PropertyForm`: cada campo de área ganha um seletor compacto "m² / ha" ao lado do valor (padrão m²); o rótulo perde o "(m²)". O `DecimalInput` segue igual.
- O formulário trabalha com o valor na unidade escolhida; a conversão para m² acontece na gravação e a volta na leitura (`toDbPayload` e leitura em `imoveis.functions.ts`), para que 25.000 m² com unidade ha reabra como "2,5" e "ha".
- `WRITE_COLUMNS` e os tipos de `src/types/property.ts` passam a incluir as cinco unidades.
- Ao salvar, se a área principal estiver vazia, ela é preenchida pela ordem da regra única, com a unidade correspondente. Imóveis existentes só recebem isso quando alguém os salvar.
- Validação no servidor: unidade fora de `m2`/`ha` é recusada.

### 4. Exibição
Trocar o "m²" fixo pela função única em:
- ficha e card do menu Imóveis;
- anúncio do cadastro (`registration-ad.ts`);
- link de seleção (`s.$token.tsx` e `selecoes/public-view.ts`);
- histórico (`history-labels.ts`, incluindo o rótulo da mudança de unidade);
- cards de imóveis nos atendimentos (hoje mostrariam "25000 ha");
- sites: `card-format.ts`, `property-slug.ts`, contrato do documento público (`contract.ts`) e os componentes de card, ficha e visualização rápida.
Vendas, aluguéis e o assistente público de busca não entram: usam áreas próprias, em m².

### 5. Publicação pelo cadastro
`owned-publication.server.ts` continua chamando as mesmas rotinas; a área passa a sair pelos sites sem a conferência manual. O aviso "Áreas cadastradas conferidas em metros quadrados" das telas de administração dos sites deixa de bloquear a área e é removido das conferências exigidas.

### 6. Filtros do Gestão
Filtro mínimo/máximo e "Maior área" continuam em m² sobre a área principal. O painel passa a dizer "em m² (1 ha = 10.000 m²)". Recomendação: não aceitar ha no filtro agora, para manter uma única unidade de comparação; fica como ideia opcional.

### 7. Testes automáticos
- Unitários do módulo de área: conversão ida e volta, decimais com vírgula, unidade vazia, formatação m² e ha, escolha da área principal.
- Banco em memória (padrão dos testes existentes): visões dos dois sites com unidade vazia, com ha e só com área principal; documento público com `areaUnits`; filtro por área em m².
- Atualizar os testes existentes do anúncio e dos cards dos sites.

### 8. Conferência em produção (os dez testes pedidos)
A aprovação do plano cobre criar dois imóveis de teste identificados como teste, publicá-los pelo cadastro nas duas marcas, conferir banco, ficha, card, filtros, link de seleção, anúncio e os dois sites, e depois retirá-los e removê-los. Eles ficam visíveis nos sites públicos por alguns minutos durante a conferência. Nenhum outro registro é alterado. O resultado de cada teste será informado.

### 9. Entrega final
- Lista dos imóveis com área que parece estar em hectares (código, tipo, valores gravados e trecho da descrição), separando os prováveis dos ambíguos e os rurais sem área gravada, para sua decisão.
- Regra registrada no guia da pasta de imóveis: área sempre gravada em m², unidade só para exibição, formatação apenas pela função única.
- A parte de telas só vale no ar depois de publicar o aplicativo; a parte do banco vale imediatamente nos sites.

## Detalhes técnicos
- Migração 0160 pelo migrador oficial, com `CREATE OR REPLACE VIEW` acrescentando colunas só ao final (as visões têm dependentes: mídia, documentos, derivados) e mantendo `security_invoker` e os privilégios atuais; novas visões e funções mantêm os bloqueios `meta_reviewer` e `atendimentos_viewer` existentes.
- `morar_site_area_m2` é mantida, sem uso nas visões, com comentário de descontinuada.
- O gatilho do Morar que desmarca a conferência de área permanece, sem efeito sobre a exibição.
- Integração ImobiBrasil (desligada) e seus serializadores não são alterados.
- Tipos do banco regenerados pelo migrador.

## Ideias opcionais
- Aceitar ha no filtro de área do Gestão e dos sites.
- Tela de revisão em lote dos imóveis suspeitos, com confirmação um a um.
