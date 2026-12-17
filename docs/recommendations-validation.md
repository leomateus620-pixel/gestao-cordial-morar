# Validação das recomendações

## Produção observada antes da mudança

Em 17/12/2026, o Chromium em 390 × 844 recebeu HTTP 200 e registrou `site:controls` nas seis páginas abaixo. O script inicial era `/assets/index-qxw5B4-l.js` nas duas marcas, sem `[data-recommendations-root]`. O nome do arquivo identifica um recurso servido. A resposta não trouxe o SHA do Git.

| Marca | Início | Busca por casa à venda entre R$ 200 mil e R$ 300 mil | Ficha verificada | Link da ficha |
|---|---|---|---|---|
| Cordial | [Home](https://cordialimoveis.com/) | [20 resultados](https://cordialimoveis.com/buscar?finalidade=venda&tipo=Casa&precoMin=200000&precoMax=300000) | [1461](https://cordialimoveis.com/imovel/apartamento-a-venda-2-quartos-bairro-central-santa-rosa-ref-1461-8a7dd5e4-2116-4acd-ae09-2dfe4a81fd83) | WhatsApp final 0199 |
| Morar | [Home](https://imobiliariamorarimoveis.com.br/) | [14 resultados](https://imobiliariamorarimoveis.com.br/buscar?finalidade=venda&tipo=Casa&precoMin=200000&precoMax=300000) | [3454](https://imobiliariamorarimoveis.com.br/imovel/apartamento-a-venda-2-quartos-bairro-centro-santa-rosa-ref-3454-c5383892-3dd1-44c0-adad-2ba93c852d6b) | WhatsApp final 1662 |

As fichas foram escolhidas do roteiro existente em `docs/jornadas-publicas/rotas.json`, separadamente da busca de casas. Os links `wa.me` continham a referência e a URL canônica do próprio imóvel. Ambos abriram `api.whatsapp.com` com HTTP 200 por navegação GET sem scripts. O ensaio bloqueou mutações, mensuração, formulários e envio de mensagens. O Chromium precisou ignorar o certificado do proxy de laboratório. O GET das duas páginas iniciais via curl usou a validação TLS normal.

Em nova conferência às 23h07 UTC, as seis páginas públicas devolveram HTTP 200. As buscas redirecionaram primeiro com 307 para os mesmos filtros com valores padrão da busca. O JavaScript inicial mudou para `/assets/index-TlgivJUC.js`, com `/assets/document-entry-Ch0WB42p.js` nos dois sites. As seis respostas continuam sem o elemento `data-recommendations-root` renderizado pela PR. Não foi possível associar um SHA exato à versão pública.

## Resultados por marca em laboratório

A validação funcional usou o código de aplicação da revisão `7f01bf3`. O Chromium e o WebKit executaram a busca com dados sintéticos. Nas fotos de teste, uma mesma miniatura representa todos os imóveis de cada marca. Em uso normal, cada card recebe a capa do próprio anúncio. As imagens abaixo mostram o layout e os botões. Os códigos e destinos do laboratório são fictícios.

| Marca | Capturas da faixa | Cenários de 30 dias | Casos adicionais no Chromium |
|---|---|---:|---:|
| Cordial | [Celular](recommendations/evidence/cordial-android-auto.png) · [Desktop](recommendations/evidence/cordial-desktop-auto.png) | 3/3 | 17/17 |
| Morar | [Celular](recommendations/evidence/morar-android-auto.png) · [Desktop](recommendations/evidence/morar-desktop-auto.png) | 3/3 | 17/17 |

- Com o relógio controlado, a saída às 19h01 deixou o registro vazio. Na busca das 19h10 houve uma única exibição aos 12 segundos de interação simulada. A avaliação começa aos 11 segundos ativos. As entradas de teste chegam de dois em dois segundos.
- Depois de fechar, recarregar, abrir outra aba, voltar às 19h30, no dia seguinte e pouco antes dos 30 dias, restou apenas o atalho. A home após o prazo não repetiu a lista antiga. Uma nova busca por apartamento para locação permitiu nova faixa.
- Na reabertura manual, um anúncio retirado sumiu sem alterar a ordem dos outros. O preço atualizado apareceu ao voltar à faixa. O teste de HTTP cobriu ainda código de outra marca, anúncio sem preço, faixas incompatíveis, um único resultado, nenhum resultado e filtros com texto livre.
- A abertura não moveu o cabeçalho da busca nem a rolagem. A abertura automática preservou o foco. Nas combinações com suporte à API de layout do Chromium, o incremento de CLS foi zero. Alvos de toque medidos nos links e botões visíveis tinham pelo menos 44 × 44 px. Os testes conferiram página de destino, referência, rótulo acessível e texto do WhatsApp.
- Os casos adicionais incluíram concorrência entre abas com Web Locks reais, falha de persistência, aba oculta, modal, atualização durante resposta lenta, remontagem, retorno da ficha, permissão concedida e revogada, ausência de consentimento, sinal de privacidade global e resposta inválida. Na medição de audiência, dois cliques no mesmo link foram deduplicados. Nenhum formulário foi enviado.

## Concorrência entre abas

Em uma repetição do ensaio, a versão anterior fez duas consultas simultâneas. A asserção parou na segunda requisição, antes da contagem de painéis. A revisão `7f01bf3` mantém um Web Lock por marca durante a tentativa automática inteira. A outra aba sai imediatamente se a tentativa já estiver em andamento. A proteção curta do registro persistido permanece separada para preservar a abertura manual, a limpeza e as escolhas de privacidade.

O teste de concorrência em `edge.cjs` mantém a resposta da API em espera enquanto duas abas atingem a elegibilidade. Em ambas as marcas, houve apenas uma requisição e nenhuma data de exibição antes da resposta. Após a liberação, apenas uma aba mostrou a faixa e ambas permaneceram recolhidas depois da recarga.

Na sequência, 20 novas disputas com duas abas, dez por marca, rodaram sem retenção da resposta. A instrumentação contou consultas e painéis visíveis. Em todas as 20 houve uma consulta e uma exibição entre as duas abas. O ensaio usou dois documentos da mesma origem com o foco simulado e armazenamento e Web Locks nativos do Chromium.

## Verificações de lançamento

- O build padrão para Cloudflare, a checagem do TypeScript e o ESLint dos arquivos modificados passaram. O teste de JavaScript público mediu 26.563 bytes gzip na entrada básica, 131.492 com contato e 102.990 com a coleção. Todos ficaram abaixo dos 150 KiB por entrada.
- Passaram 262 testes de sites, arquivo e audiência, 12 de dashboard, 42 da Morar e 168 de bots públicos. O teste de banco foi executado novamente com a verificação do diário. A classificação por modelo teve o transporte simulado. O build de laboratório sem chave exerceu o caminho determinístico.
- O servidor de laboratório foi reiniciado em configurações separadas, cada uma com uma das marcas desativada. A marca desligada recusou a apresentação automática, a outra manteve o recurso e ambas responderam ao acesso manual.
- Ainda faltam as verificações no modelo autorizado, nos aparelhos físicos e no CI remoto. O teste de publicação deve conferir a versão no Lovable e o HTML em cada domínio, abrir os destinos de WhatsApp sem envio e confirmar o recebimento dos novos tipos de evento após a migração.

## Migração de audiência

O diário Drizzle mantém as entradas de área `0160` e `0161`. A nova entrada `0162_site_recommendations` tem timestamp `1797542889187`, posterior ao de `0161` (`1797512817106`). O snapshot aponta para o anterior. O comando local `drizzle-kit check` passou. O teste em `tests/site-audience/database.test.ts` lê a fila do próprio Drizzle, exige uma entrada única com data superior a todas as anteriores e executa os comandos dessa entrada em PGlite. Verifica o relatório agregado, isolamento e repetição de eventos. Não houve execução desta migração no banco de produção.

## Reprodução local

O ensaio compara a revisão `416d71429da573168f691d9fc20d3b130d78372c` a uma compilação Nitro da alteração. Use cópias isoladas do repositório. Execute os comandos na raiz de cada cópia e indique em `QA` o caminho absoluto de `tests/recommendations` da revisão nova. A compilação usa os mesmos hosts, dados públicos sintéticos e variáveis locais nas duas versões.

```sh
export VITE_CORDIAL_SITE_PUBLIC_HOST=cordial.localhost:5208
export VITE_MORAR_SITE_PUBLIC_HOST=morar.localhost:5208
export SUPABASE_URL=http://127.0.0.1:5209 VITE_SUPABASE_URL=http://127.0.0.1:5209
export VITE_SUPABASE_PUBLISHABLE_KEY=qa-only-local SUPABASE_PUBLISHABLE_KEY=qa-only-local
export SUPABASE_SERVICE_ROLE_KEY=qa-only-local NITRO_PRESET=node-server
export CORDIAL_SITE_RECOMMENDATIONS_AUTO=true MORAR_SITE_RECOMMENDATIONS_AUTO=true
NODE_OPTIONS=--max-old-space-size=5900 bun run build --config tests/site-audience/vite.config.ts
node "$QA/preview.cjs"
```

Em outro terminal, com Playwright instalado externamente e Chromium e WebKit disponíveis, use `SITE_AUDIENCE_PLAYWRIGHT_PACKAGE` se o pacote estiver fora do caminho de resolução do Node e `CHROMIUM_PATH` para o executável de sistema. A variável opcional `QA_SHOTS` aponta para um diretório existente para salvar as capturas.

```sh
node "$QA/performance.cjs"
# Apenas na versão nova, em sequência
node "$QA/catalog.cjs"
node "$QA/browser.cjs"
node "$QA/edge.cjs"
```

Para reproduzir a desativação por marca, reinicie o servidor de teste com `QA_DISABLE=cordial` e repita `catalog.cjs` com a mesma variável. Depois faça o mesmo com `QA_DISABLE=morar`. O teste exige que a marca desligada recuse apenas o modo automático, que a outra siga ativa e que as duas mantenham a abertura manual.

O servidor de teste só escuta em loopback, sem credenciais externas. Ele executa o HTML, JavaScript e handlers HTTP do build. A réplica de banco devolve um conjunto fixo de dez imóveis por marca. A disponibilidade e o preço podem ser alterados apenas nessa réplica. O modelo fica sem chave para exercitar o fallback. O transporte de audiência retorna sucesso sintético. A integridade do SQL e o provedor real precisam de validação separada.

## Medições de laboratório

A tabela compara uma carga fria por combinação, antes → depois. Foram três páginas de cada marca, três perfis de navegador e duas redes, com três páginas em paralelo por rodada. Cada navegação usou um contexto novo, sem serviços de terceiros. O servidor local comprimiu HTML, JavaScript e CSS com gzip. Cada recurso teve atraso fixo e uma fila de transferência compartilhada por página, com 300 ms e 1,6 Mbps no perfil 3G ou 85 ms e 9 Mbps no 4G. É uma aproximação com o recurso inteiro em memória. Ela não mede a latência do banco, o streaming do edge nem redes de operadoras.

- Desktop usa Chromium 156, 1280 × 720. Android usa o mesmo motor com perfil Pixel 5, 360 × 740, DPR 2 e CPU limitada a 1/6.
- iPhone usa o perfil iPhone 13 do Playwright em WebKit 26.5 para Linux. Esta execução não expõe `layout-shift` no WebKit. Não houve teste em iPhone com Safari instalado ou em Android físico.
- O proxy reutilizou uma miniatura pública de cada marca em todos os imóveis de teste, JPEG de 45.011 bytes na Cordial e 60.772 bytes na Morar. O servidor lê os arquivos apontados por `QA_IMAGE_CORDIAL` e `QA_IMAGE_MORAR`. Sem essas variáveis, usa a imagem padrão de cada site. O serviço de logos do Lovable não está presente no servidor local. Nas capturas de interface foram usados os logos dos próprios diretórios `public/`.
- As medições foram encerradas 600 ms após o carregamento e a marca `site:controls`. A coluna JS mostra os corpos recebidos nessa janela. O número total de imagens inclui fotos e recursos da própria página. Pode variar com o término das requisições em curso. O painel e o pedido de recomendações são verificados separadamente.
- Cada linha é uma observação de laboratório. As diferenças de latência, para mais e para menos, não permitem concluir que houve ganho ou regressão em produção. Os totais de CLS somam os deslocamentos sem entrada recente até o fim da medição. A apresentação após uso ativo tem um teste separado.

O segundo build de desempenho inclui a integração das unidades de área da revisão `f0eaa2c` e as correções de apresentação, limite e evento de ficha de `d3f98b1`. O ajuste de hidratação de `ResultsPage.tsx` e a exclusão mútua durante a consulta inteira foram verificados em um novo build funcional depois dessa medição. Por isso, o comparativo inclui mudanças prévias da main e não isola os milissegundos atribuíveis apenas à recomendação.

Nas 36 cargas novas não houve solicitação de recomendações, download do módulo de painel ou abertura. A imagem de recomendação é criada somente por esse módulo ao apresentar os resultados. A checagem do pacote usa os nomes de arquivos gerados pelo Vite para este build. A quantidade de JS gzip no Chromium subiu de 25,4 para 30,3 KiB na home e na busca, incluindo o atalho carregado após o evento `load`. Na ficha passou de 127,8 para 132,8 KiB. O maior CLS registrado no carregamento foi 0,0018 em ambas as versões. Não houve erro JavaScript nem transbordamento horizontal nas 72 leituras.

A home Cordial na simulação de Android em 4G mostrou LCP de 1.696 para 2.644 ms e uma imagem adicional da vitrine na janela. Convém repetir a medição em aparelhos reais e com o CDN de produção. A comparação inclui diferenças de tempo de carga de recursos da página, mesmo com catálogos idênticos.

Como verificação adicional, fizemos cinco pares alternados de cargas frias só da home Cordial em Android 4G simulado. O LCP mediano passou de 1.672 para 1.584 ms, com intervalos de 1.324–1.872 e 1.076–3.764 ms, respectivamente. A variação entre as rodadas foi maior que a diferença entre as medianas. Na home Morar em WebKit 4G, cinco novas observações mostraram que a terceira imagem, quando recebida, era a do primeiro card da vitrine de aluguel. Não houve solicitação de recomendações nessas cargas.

| Marca | Perfil | Rede | Página | JS gzip (KiB) | Controles (ms) | LCP (ms) | Imagens | CLS |
|---|---|---|---|---:|---:|---:|---:|---:|
| cordial | android | 3G | busca | 25.4 → 30.3 | 4785 → 4093 | 2656 → 2596 | 5 → 5 | 0.0000 → 0.0000 |
| cordial | android | 3G | ficha | 127.8 → 132.8 | 6467 → 5225 | 3216 → 2020 | 3 → 3 | 0.0000 → 0.0000 |
| cordial | android | 3G | home | 25.4 → 30.3 | 3604 → 2036 | 3392 → 1512 | 3 → 2 | 0.0001 → 0.0001 |
| cordial | android | 4G | busca | 25.4 → 30.3 | 1787 → 2069 | 1292 → 1516 | 5 → 5 | 0.0000 → 0.0000 |
| cordial | android | 4G | ficha | 127.8 → 132.8 | 2652 → 2691 | 1260 → 1028 | 3 → 3 | 0.0000 → 0.0000 |
| cordial | android | 4G | home | 25.4 → 30.3 | 2192 → 2723 | 1696 → 2644 | 2 → 3 | 0.0001 → 0.0000 |
| cordial | desktop | 3G | busca | 25.4 → 30.3 | 2654 → 3530 | 1540 → 1692 | 5 → 6 | 0.0004 → 0.0004 |
| cordial | desktop | 3G | ficha | 127.8 → 132.8 | 3307 → 3316 | 1320 → 1216 | 3 → 3 | 0.0001 → 0.0001 |
| cordial | desktop | 3G | home | 25.4 → 30.3 | 2082 → 2280 | 1564 → 1916 | 2 → 2 | 0.0000 → 0.0002 |
| cordial | desktop | 4G | busca | 25.4 → 30.3 | 2096 → 1890 | 1796 → 1560 | 6 → 6 | 0.0000 → 0.0000 |
| cordial | desktop | 4G | ficha | 127.8 → 132.8 | 2279 → 1806 | 1724 → 1384 | 3 → 3 | 0.0001 → 0.0000 |
| cordial | desktop | 4G | home | 25.4 → 30.3 | 1874 → 1715 | 1672 → 1556 | 2 → 2 | 0.0002 → 0.0000 |
| cordial | iphone | 3G | busca | 25.4 → 30.3 | 2842 → 2258 | 1874 → 1884 | 3 → 3 | n/d |
| cordial | iphone | 3G | ficha | 127.8 → 133.8 | 3790 → 2992 | 1996 → 1828 | 2 → 2 | n/d |
| cordial | iphone | 3G | home | 25.4 → 31.4 | 2582 → 1785 | 1853 → 1178 | 2 → 2 | n/d |
| cordial | iphone | 4G | busca | 25.4 → 31.4 | 974 → 965 | 694 → 1016 | 3 → 3 | n/d |
| cordial | iphone | 4G | ficha | 127.8 → 133.8 | 1223 → 1128 | 1860 → 908 | 2 → 2 | n/d |
| cordial | iphone | 4G | home | 25.4 → 31.4 | 963 → 575 | 660 → 389 | 2 → 2 | n/d |
| morar | android | 3G | busca | 25.4 → 30.3 | 4625 → 4290 | 2724 → 2492 | 6 → 6 | 0.0001 → 0.0001 |
| morar | android | 3G | ficha | 127.8 → 132.8 | 7977 → 4200 | 3624 → 1920 | 3 → 3 | 0.0000 → 0.0000 |
| morar | android | 3G | home | 25.4 → 30.3 | 4337 → 2857 | 3808 → 2552 | 3 → 3 | 0.0001 → 0.0001 |
| morar | android | 4G | busca | 25.4 → 30.3 | 2208 → 2071 | 1780 → 1784 | 6 → 6 | 0.0001 → 0.0000 |
| morar | android | 4G | ficha | 127.8 → 132.8 | 2314 → 2499 | 1112 → 1212 | 3 → 3 | 0.0000 → 0.0000 |
| morar | android | 4G | home | 25.4 → 30.3 | 2381 → 2807 | 2076 → 2548 | 4 → 4 | 0.0000 → 0.0000 |
| morar | desktop | 3G | busca | 25.4 → 30.3 | 3484 → 3531 | 1724 → 1712 | 6 → 6 | 0.0003 → 0.0003 |
| morar | desktop | 3G | ficha | 127.8 → 132.8 | 3630 → 3028 | 1696 → 1312 | 3 → 3 | 0.0002 → 0.0002 |
| morar | desktop | 3G | home | 25.4 → 30.3 | 2016 → 1882 | 1708 → 1664 | 2 → 2 | 0.0018 → 0.0018 |
| morar | desktop | 4G | busca | 25.4 → 30.3 | 1325 → 1287 | 1024 → 884 | 6 → 6 | 0.0000 → 0.0000 |
| morar | desktop | 4G | ficha | 127.8 → 132.8 | 1176 → 1072 | 724 → 664 | 3 → 3 | 0.0000 → 0.0000 |
| morar | desktop | 4G | home | 25.4 → 30.3 | 1397 → 1427 | 1284 → 1300 | 4 → 4 | 0.0000 → 0.0000 |
| morar | iphone | 3G | busca | 25.4 → 30.3 | 2389 → 2179 | 1809 → 1792 | 3 → 3 | n/d |
| morar | iphone | 3G | ficha | 127.8 → 133.8 | 3373 → 2729 | 5112 → 1588 | 2 → 2 | n/d |
| morar | iphone | 3G | home | 25.4 → 31.4 | 2198 → 1879 | 1504 → 1904 | 2 → 2 | n/d |
| morar | iphone | 4G | busca | 25.4 → 31.4 | 773 → 1091 | 550 → 1328 | 3 → 3 | n/d |
| morar | iphone | 4G | ficha | 127.8 → 133.8 | 1079 → 1181 | 2312 → 860 | 2 → 2 | n/d |
| morar | iphone | 4G | home | 25.4 → 31.4 | 1012 → 1080 | 657 → 1596 | 2 → 3 | n/d |
