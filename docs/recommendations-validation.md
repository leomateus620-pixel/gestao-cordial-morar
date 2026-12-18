# Recomendações da Cordial e da Morar · 18/12/2026

## Piloto autorizado em 18/12

A PR #83 foi integrada. O Lovable aplicou `0163_site_recommendations` e `0164_verify_site_recommendations`. Os hashes do diário, os privilégios e as categorias de audiência foram conferidos na revisão `9b6da59f`. A busca manual foi validada nos dois domínios. A verificação privada da credencial gerenciada no projeto executou a função do modelo com dois finalistas sintéticos. Venda e aluguel devolveram permutações válidas em 560 ms e 745 ms. São provas técnicas sem avaliação de qualidade.

O piloto autorizado inclui a IA e a abertura automática em **10% dos navegadores elegíveis por marca**, antes dos testes em aparelhos físicos e da avaliação humana. O sorteio ocorre sob a reserva exclusiva, depois da autorização e da verificação de intenção. A posição de 0 a 99 fica no navegador por até 30 dias, separada por marca. As posições 0 a 9 participam. O servidor só solicita a IA para esse grupo em modo automático, com pelo menos dois finalistas a até três pontos do primeiro. O pedido manual, o controle e as reaberturas dispensam o modelo. O limite de 120 tentativas por marca por dia continua valendo.

O controle aguarda 30 minutos antes de nova oportunidade e mantém o grupo. A API, a reserva e o sorteio nunca contam como exibição. A primeira apresentação visível grava o horário de início dos 30 dias. Troca de busca, limpeza de recomendações e reabertura manual preservam o horário.

### Reversão

O arquivo `src/lib/cordial-site/recommendations-config.server.ts` contém a liberação por origem HTTPS oficial. Cada marca aceita ajustes no servidor com prefixo `CORDIAL_SITE_RECOMMENDATIONS_` ou `MORAR_SITE_RECOMMENDATIONS_`. Publicar a alteração e verificar a busca e a API da marca.

- Usar `AI=false` para manter o piloto com classificação determinística.
- Usar `AUTO=false` ou `PERCENT=0` para manter apenas o painel manual. Um percentual acima de 10 não amplia o piloto.
- Usar `DISABLED=true` para retirar o atalho e desabilitar as recomendações daquela marca. A busca e o marcador de exibição permanecem independentes.
- Remover os ajustes de ambiente restaura a configuração publicada. Para encerrar de forma permanente, zerar o percentual da marca no arquivo de configuração.

Acompanhar as oportunidades elegíveis, aberturas de ficha, cliques no WhatsApp, abandono, fechamentos, fallback e desempenho por marca. Clique não é lead. Antes de ampliar, comparar as listas às cegas com avaliações humanas e realizar as jornadas físicas em redes móveis. As medições a seguir são anteriores ao piloto.

## Histórico anterior ao merge

O [relatório de 17/12](https://github.com/leomateus620-pixel/gestao-cordial-morar/blob/0df1f2702ac68f152b2e4eb2b9749edac2dfcbbb/docs/recommendations-validation.md) preserva os ensaios anteriores. A sequência de migração e os comandos de ativação abaixo substituem os daquela revisão.

## Relevância por marca

No teste com PostgreSQL local, cada marca recebeu 36 registros de teste. A busca por casa à venda entre R$ 200 mil e R$ 300 mil foi a mesma para os dois perfis. Cada perfil tinha um favorito e uma ficha do bairro desejado, além de uma ficha de R$ 1 milhão. As casas mais parecidas eram anteriores a vinte anúncios menos compatíveis. A suíte exercitou o POST, as funções públicas, a nova função de classificação e a releitura dos documentos. O transporte PostgREST e o gateway foram simulados.

| Marca | Perfil A | Perfil B | Filtros respeitados | Posições coincidentes entre perfis | Repetição com os mesmos sinais |
|---|---|---|---|---|---|
| Cordial | 3/3 Cruzeiro com 1 vaga | 3/3 Planalto com 2 vagas | 6/6 | 0/3 | Mesma ordem |
| Morar | 3/3 Cruzeiro com 1 vaga | 3/3 Planalto com 2 vagas | 6/6 | 0/3 | Mesma ordem |

Todos os resultados desses quatro casos estavam fora dos primeiros 12 da busca. Não entraram terreno, imóvel já usado como evidência forte ou anúncio fora da faixa. A correspondência mede os atributos previamente definidos no teste. Não há avaliação de preferência humana entre os três.

### Leitura do catálogo no Lovable

Uma consulta contou 515 registros elegíveis na Cordial e 362 na Morar. O estoque variou durante a verificação. O ensaio a seguir utilizou o SELECT da classificação diretamente, com pesos fixos de teste e sem criar a função no banco. Usou a mesma faixa, cidade Santa Rosa, ponto de preço de R$ 250 mil, uma preferência de bairro e uma de vagas. A tabela mostra os três primeiros **antes** do corte por diferença de pontuação e da revalidação de documentos.

| Marca | Preferência | Preços na ordem do SQL, em R$ mil | Bairro e vagas correspondentes | Posições fora da página inicial |
|---|---|---|---|---|
| Cordial | Cruzeiro, 1 vaga | 240 · 236 · 285 | 3/3 | 2ª e 3ª |
| Cordial | Figueira, 0 vagas | 300 · 300 · 265 | 1/3 | 1ª |
| Morar | Cruzeiro, 1 vaga | 240 · 234 · 300 | 3/3 | nenhuma |
| Morar | Figueira, 0 vagas | 267 · 300 · 252 | 2/3 | 2ª |

Os 12 registros observados respeitaram finalidade, tipo e preço. No cenário Figueira, a terceira opção ficou mais de 22 pontos atrás da primeira nas duas marcas e seria descartada pelo corte de relevância. Os sinais são exemplos controlados, sem histórico de visitantes.

No EXPLAIN ANALYZE do SELECT para Cruzeiro, o plano usou apenas a função filtrada da marca, com 23 linhas na Cordial e 17 na Morar. A ordenação quicksort ocupou 26 kB em cada consulta. O limite de 18 devolveu 18 e 17 linhas. Uma execução registrou 102,144 ms e 95,972 ms, respectivamente. São observações do SQL, sem custo da rede, da releitura ou da IA. O banco tem índices individuais de tipo, operação e valor, um índice composto de operação e valor, além da chave por imóvel e do índice único de ID público por marca. O plano externo mostra Function Scan e não comprova o uso de cada índice interno. Não foram criados índices adicionais.

## Regras avaliadas

- Cada imóvel representa um voto. Na versão 2 os pesos de favorito, leitura de ficha e impressão focada são 8, 4 e 1. Cada posição anterior multiplica o peso por 0,85. A intensidade das preferências depende da participação no total e da quantidade de evidência. A leitura exige 2,5 segundos ativos sem rolagem ou interação deliberada com a galeria. Só evidências fortes e coerentes de ao menos dois imóveis permitem inferir tipo, finalidade ou preço.
- O preço inferido usa valores fixos da mesma finalidade, com razão máxima padrão de 1,3 e margem de 5%. O teto informado continua valendo. Áreas públicas já chegam em m². A unidade ha muda a apresentação. A comparação usa o mesmo campo em todos os imóveis.
- A função SQL só é executável pelo serviço e usa as funções de filtro da busca. O servidor limita a seis finalistas a até 22 pontos do primeiro. Apenas o grupo a até três pontos do primeiro pode ser reordenado pelo modelo. Esses limites são escolhas de engenharia sujeitas à avaliação humana. O teste de falha cobriu chave ausente, cota, erro, tempo esgotado e permutação inválida.
- A lista manual é relida em ordem. A troca por “Ver sugestões desta busca” compara o identificador da lista antes de gravar e conserva o prazo anterior. A reserva não inicia os 30 dias. A emissão do evento da ficha depende de navegação confirmada para o mesmo imóvel. Clique em WhatsApp permanece separado de lead.

## Testes e capturas

| Marca | Computador | Android emulado | WebKit emulado | Jornadas de 30 dias | Cenários adicionais |
|---|---|---|---|---|---|
| Cordial | [Desktop](recommendations/evidence/cordial-desktop-auto.png) | [Chromium](recommendations/evidence/cordial-android-auto.png) | [WebKit](recommendations/evidence/cordial-iphone-auto.png) | 3/3 | 23/23 |
| Morar | [Desktop](recommendations/evidence/morar-desktop-auto.png) | [Chromium](recommendations/evidence/morar-android-auto.png) | [WebKit](recommendations/evidence/morar-iphone-auto.png) | 3/3 | 23/23 |

As imagens e contatos são de laboratório. O servidor de interface simula a saída SQL. O teste de relevância usa a função SQL real em PGlite. No teste de controle, a rota interceptada não passava pelo contador geral do Playwright. Depois de contar a chamada na própria interceptação, a repetição passou para ambas as marcas.

Passaram 268 testes de sites, arquivo e audiência em série, 12 de dashboard e 42 da Morar. Uma execução concorrente terminou por falha interna do V8 em registration-ad.test.ts. O arquivo passou isoladamente e na repetição em série. Passaram também TypeScript, ESLint e drizzle-kit check. Os testes HTTP comprovaram desligamento independente por marca e acesso manual. Os cenários incluem recarga e abas, resposta retida durante troca de objetivo, revogação, remoção de favorito, rolagem, falta de orçamento, aluguel, alteração de preço, retirada, ausência de estoque e um único resultado.

## Busca com cache frio

O [arquivo de 48 medições](recommendations/evidence/busca-2026-12-18.jsonl) reúne três pares alternados por marca, navegador e rede. A mesma compilação Nitro rodou em duas instâncias, uma com desligamento integral e outra com o recurso habilitado em laboratório. O ensaio precedeu o ajuste final das frases dos cards no servidor. Os valores mostram medianas com o recurso desligado → ligado. O perfil Android usou Chromium 153 com CPU limitada a 1/6. O perfil de iPhone usou WebKit 26.5. O proxy local simulou latência e vazão. Os bytes representam corpos de respostas bem-sucedidas. O último campo é a mediana do percentil 95 dos intervalos entre quadros em 36 passos de rolagem programada.

| Marca | Perfil | Rede | Bytes totais | JS gzip em bytes | Requisições | LCP em ms | CLS | Intervalo p95 em ms |
|---|---|---|---|---|---|---|---|---|
| cordial | android | 3G | 331084 → 336460 | 26543 → 31360 | 18 → 20 | 1372 → 1368 | 0 → 0 | 16.7 → 16.7 |
| cordial | android | 4G | 331088 → 336463 | 26543 → 31360 | 18 → 20 | 456 → 440 | 0 → 0 | 16.8 → 16.8 |
| cordial | iphone | 3G | 186063 → 191435 | 26543 → 31360 | 15 → 17 | 1304 → 1272 | n/d → n/d | 18 → 18 |
| cordial | iphone | 4G | 186062 → 191438 | 26543 → 31360 | 15 → 17 | 376 → 360 | n/d → n/d | 19 → 19 |
| morar | android | 3G | 259006 → 264382 | 26543 → 31360 | 19 → 21 | 1376 → 1384 | 0 → 0 | 16.8 → 16.8 |
| morar | android | 4G | 259007 → 264378 | 26543 → 31360 | 19 → 21 | 484 → 472 | 0 → 0 | 16.7 → 16.7 |
| morar | iphone | 3G | 187023 → 192395 | 26543 → 31360 | 16 → 18 | 1288 → 1292 | n/d → n/d | 19 → 18 |
| morar | iphone | 4G | 187019 → 192398 | 26543 → 31360 | 16 → 18 | 368 → 360 | n/d → n/d | 18 → 18 |

O custo observado foi de mais duas requisições e 4.817 bytes de JavaScript gzip. Nenhuma carga pediu classificação ou baixou o painel antes da elegibilidade. O WebKit não expôs CLS. A variação de LCP e dos intervalos entre quadros não sustenta uma conclusão de ganho. Os aparelhos físicos e a fluidez sob toque real ainda precisam de teste. No build padrão de produção, o orçamento de 150 KiB foi respeitado nas entradas básica, contato e coleção, com 26.581, 131.519 e 103.001 bytes gzip.

## Migração e produção

O editor do Lovable e a main chegaram a `a535be14`. Esse é o último commit de edição informado pelo conector. O campo de publicação não identifica o SHA servido. Nas duas marcas, a home, a busca e as fichas de referência retornaram HTTP 200 no Chromium com scripts desativados. As respostas tinham `index-TlgivJUC.js` e não continham `data-recommendations-root`. Os links das fichas Cordial 1461 e Morar 3454 tinham respectivamente os destinos de final 0199 e 1662, a referência e a URL canônica corretas. Nenhuma mensagem ou formulário foi enviado.

O último registro consultado em `drizzle.__drizzle_migrations` foi `0162_property_ad_brand_invite`, com timestamp `1797570628393` e hash SHA-256 `0de9103824d4690e596a974b5c3b5e589f515d3ca8cb8b1247e3dfd3be8460d2`. O arquivo da main confere. A entrada antiga de recomendações tinha timestamp inferior e nunca foi aplicada. O Drizzle gerou `0163_site_recommendations` em `1797571297925`, com prevId do snapshot oficial de 0162. O novo SQL tem hash `01fa3f2dc430729349b238ab3df0b5fd9b7f8f7db6a1ad2d765056e311aff6e0`. A função ainda não existe no banco do projeto e a restrição de eventos ainda contém o vocabulário anterior. A migração e os agregados foram validados localmente.

O [plano anterior ao piloto](https://github.com/leomateus620-pixel/gestao-cordial-morar/blob/9b6da59f10f1ebce2d0ec17812f2b9e8b12de790/docs/recommendations-validation.md) registra os critérios e as limitações originais. As instruções de reversão no início deste relatório substituem os comandos antigos.

## Reprodução local

O servidor local usa apenas dados sintéticos. Em um terminal, a partir da raiz, execute os comandos abaixo com as dependências do repositório instaladas.

```sh
export QA="$PWD/tests/recommendations"
export VITE_CORDIAL_SITE_PUBLIC_HOST=cordial.localhost:5208
export VITE_MORAR_SITE_PUBLIC_HOST=morar.localhost:5208
export SUPABASE_URL=http://127.0.0.1:5209 VITE_SUPABASE_URL=http://127.0.0.1:5209
export VITE_SUPABASE_PUBLISHABLE_KEY=qa-only-local SUPABASE_PUBLISHABLE_KEY=qa-only-local
export SUPABASE_SERVICE_ROLE_KEY=qa-only-local NITRO_PRESET=node-server
NODE_OPTIONS=--max-old-space-size=5900 bun run build --config tests/site-audience/vite.config.ts
node "$QA/preview.cjs"
```

Em outro terminal, com Playwright instalado externamente e Chromium e WebKit disponíveis, use `SITE_AUDIENCE_PLAYWRIGHT_PACKAGE` se o pacote estiver fora do caminho de resolução do Node e `CHROMIUM_PATH` para o executável de sistema. A variável opcional `QA_SHOTS` aponta para um diretório existente para salvar as capturas.

```sh
export QA="$PWD/tests/recommendations"
node "$QA/performance.cjs"
# Execute os três próximos comandos em sequência
node "$QA/catalog.cjs"
node "$QA/browser.cjs"
node "$QA/edge.cjs"
```

Para reproduzir a desativação por marca, reinicie o servidor de teste com `QA_DISABLE=cordial` e repita `catalog.cjs` com a mesma variável. Depois faça o mesmo com `QA_DISABLE=morar`. O teste exige que a marca desligada recuse apenas o modo automático, que a outra siga ativa e que as duas mantenham a abertura manual.
