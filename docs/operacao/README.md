# Atendimentos e Marketing

[Comparação das nove vistas](https://github.com/leomateus620-pixel/gestao-cordial-morar/tree/ee497576032f783405e551df125ec6be887cec60/docs/operacao/evidencias) · [Funil](https://github.com/leomateus620-pixel/gestao-cordial-morar/blob/ee497576032f783405e551df125ec6be887cec60/docs/operacao/evidencias/videos/funil.mp4) · [Investigação de uma métrica](https://github.com/leomateus620-pixel/gestao-cordial-morar/blob/ee497576032f783405e551df125ec6be887cec60/docs/operacao/evidencias/videos/investigacao.mp4) · [Rascunho](https://github.com/leomateus620-pixel/gestao-cordial-morar/blob/ee497576032f783405e551df125ec6be887cec60/docs/operacao/evidencias/videos/rascunho.mp4)

A base da comparação é `7553429b`. A galeria usa pessoas, campanhas, imagens e permissões de teste. O conector do Lovable foi usado para leitura da definição das funções, cobertura e conciliação de totais. Nenhum dado individual de produção foi incluído nas capturas. Esta revisão usa as RPCs instaladas. O registro transacional de novos contatos tem uma dependência de banco e fica em uma entrega separada.

## Roteiro de revisão

1. **Atendimentos.** Troque de Vendas para Aluguéis. Selecione os 13 retornos atrasados, distribuídos entre Apresentando solução (9), Visita (3) e Proposta (1). Expanda Visita, abra um cliente e volte com Esc. Verifique o foco, o filtro e a posição. Ao resolver a última pendência visível, a tela mantém uma ação para sair do filtro.
2. **Marketing.** Em Cordial, selecione os dois canais de 1 a 12 de dezembro. Troque de página na grade e de ordenação. Compare os totais com Relatórios. No recorte da Meta de 1 de novembro a 12 de dezembro, escolha Leads, navegue até 24 de novembro e consulte a tabela. O dia sem observação não permite abrir um conjunto de campanhas fictício. No dia 25, abra as campanhas, entre no detalhe e retorne ao ponto do gráfico.
3. **Campanhas.** Em Morar, abra o editor da Meta com a conexão de teste sem escrita. Preencha o nome, escolha o destino, simule o orçamento e salve. Reabra o rascunho, use a revisão para voltar ao campo pendente e compare a prévia no celular. Em uma conexão sintética habilitada, alterar um campo invalida a autorização anterior. Todo envio de teste termina no transporte local.

## Diagnóstico dos indicadores

A função [marketing_summary_for_period](../../drizzle/migrations/0145_cordial_meta_summary_coverage.sql) exige `count(period_spend) = count(*)`. Quando não há linha diária, a exceção por cobertura completa abrange Meta Cordial. Uma campanha Google sem linha pode deixar `period_spend` nulo mesmo quando a consulta específica confirma cobertura. No intervalo de dezembro, a consulta agregada confirmou uma única moeda, BRL, com três campanhas Google nessa situação. O resumo combinado retornou gasto nulo e perdeu também o CPL. Em paralelo, a antiga série temporal só recebia as campanhas da página.

O cálculo atual usa os resultados autorizados de [marketing_campaigns_safe e google_marketing_overview](../../drizzle/migrations/0147_marketing_financial_scope.sql). O servidor confere as páginas, consolida a cobertura do Google por ID com marca, conta, moeda e fuso coincidentes e substitui a série do canal uma vez. Sem confirmação compatível, o valor desse canal fica indisponível. A conta de anúncios é resolvida dentro da marca. Um recorte explícito na URL restaura também o seletor global.

- [campaign-page.ts](../../src/lib/marketing/campaign-page.ts) e [google-analysis.ts](../../src/lib/marketing/google-analysis.ts) filtram, agregam, ordenam com desempate e só então cortam os cards da página. O cliente recebe uma página e os resultados do recorte. O servidor pode precisar de várias leituras para cobrir todas as campanhas.
- [analytics.ts](../../src/lib/marketing/analytics.ts) separa gasto efetivo, leads comparáveis, conversas, cliques e conversões. O custo já está em unidade monetária na RPC. A soma conserva seis casas e o arredondamento é de apresentação. Um valor manual em reais pertence ao contrato da campanha manual. Moeda ausente em conta integrada não herda BRL. Sem acesso financeiro, os custos derivados também ficam indisponíveis.
- [period-control.ts](../../src/lib/marketing/period-control.ts) usa dias inclusivos e calendário de Brasília. Cada leitura tem até 367 dias. O histórico localiza a campanha mais antiga autorizada, percorre blocos contíguos e começa na primeira observação disponível. O controle explicita a regra de comparação. Para 01–12/12, as alternativas são 19–30/11 ou 01–12/11. O histórico completo não tem uma base anterior presumida.
- [ResultAnalysis](../../src/components/marketing/ResultAnalysis.tsx) e [ResultTrend](../../src/components/marketing/ResultTrend.tsx) compartilham totais, observações, lacunas e comparação com a tabela. Semana e mês recalculam razões pelos totais. Ausência de observação preserva o intervalo aberto. Uma base anterior zero não produz variação percentual.
- Os PDFs da marca usam o retrato autenticado e as mesmas regras de cobertura. O exportador existente tem limite de 5.000 campanhas e 367 dias. Os detalhes de criativos têm seus limites próprios, até 94 dias na Meta e 367 no Google. A tabela analítica permite investigar o histórico completo.

### Valores de controle sintéticos

Os valores reproduzem a auditoria de 12/12/2026. Uma sincronização posterior pode alterar o valor efetivo. Não há valores de auditoria fixados no produto.

| Recorte                                             |       Gasto | Resultado                                       |                    Custo |
| --------------------------------------------------- | ----------: | ----------------------------------------------- | -----------------------: |
| Meta Cordial · 01–12/12                             |   R$ 381,23 | 67 leads reportados                             |         R$ 5,69 por lead |
| Google Cordial · 01–12/12                           |   R$ 473,05 | 778 cliques e 44,51 conversões                  |   R$ 10,63 por conversão |
| Combinado · 46 campanhas em BRL, cobertura completa |   R$ 854,28 | 67 leads da Meta, conversões Google em separado | R$ 5,69 por lead da Meta |
| Meta Cordial · 01/11–02/12                          | R$ 1.121,21 | 75 leads em 31 de 32 dias observados            |        R$ 14,95 por lead |
| Meta Cordial · 01/11–12/12                          | R$ 1.423,86 | 125 leads em 41 de 42 dias observados           |        R$ 11,39 por lead |

A leitura agregada no banco localizou a mesma lacuna nos dois recortes da Meta em **24/11/2026**. Para reproduzir os limites, veja [os testes de agregação](../../tests/marketing/operational-analytics.vitest.ts) e [os cenários de tela](../../tests/operacao/campaigns.ts).

## Decisões de interface

O fundo mineral fica limitado aos dois módulos. [AppShell](../../src/components/app-shell.tsx) acomoda busca, canal, marca e assistente no espaço disponível. Em 1363 px com lateral aberta, o centro e as duas bordas horizontais de Morar eram interceptados. Os testes agora clicam nos três pontos de cada marca com o navegador e verificam foco, recorte e ausência de abertura de outro módulo.

[StageHeading](../../src/components/atendimentos/StageHeading.tsx) aplica a linguagem das etapas nos três modos. [AttendancePriority](../../src/components/atendimentos/AttendancePriority.tsx) decide como expor a pendência mais urgente, a data e a ação. [useStageDrag](../../src/components/atendimentos/useStageDrag.ts) separa alça, destino e cancelamento. [useAttendances](../../src/hooks/useAttendances.ts) atualiza a linha confirmada e preserva o fluxo de agenda. A alternativa ao arraste continua disponível pelo menu.

[CampaignTile](../../src/components/marketing/CampaignTile.tsx) separa análise e operações, identifica a origem e usa um símbolo do objetivo quando não há mídia autorizada. [MetaAdWorkspace](../../src/components/marketing/MetaAdWorkspace.tsx) e [GoogleAdWorkspace](../../src/components/marketing/GoogleAdWorkspace.tsx) separam os limites da plataforma, o estado do rascunho, a disponibilidade de recursos e a confirmação. A estimativa de verba explica valor e duração. Ela não prevê retorno.

### Referências e custo

Foram examinados os exemplos e READMEs de [Libraries.dev](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501), sob licença MIT. As bibliotecas aceitam a versão de React do projeto. A solução não inclui nova dependência de execução.

| Referência                                                                                                                                                                 | Aplicação                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Liquid Gooey](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501/packages/liquid-gooey) · [exemplo](https://libraries.dev/gooey) | Um indicador por grupo liga as trilhas, áreas e granularidades. [SelectionIndicator](../../src/components/operacao/SelectionIndicator.tsx) mede a opção ativa e anima apenas o fundo. |
| [Border Beam](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501/packages/border-beam) · [exemplo](https://libraries.dev/beam)    | Uma passagem curta no destino depois da confirmação do movimento. Os demais cartões permanecem parados.                                                                               |
| [Image](https://github.com/Jakubantalik/Libraries.dev/tree/9194b0e215390773abbc753da506b35a081ad501/packages/img-fx) · [exemplo](https://libraries.dev/image)              | Decodificação e opacidade na prévia, miniaturas leves na grade. Evita incluir Three.js ou criar um contexto WebGL por anúncio.                                                        |
| [Radix Primitives](https://www.radix-ui.com/primitives/docs/components/dialog)                                                                                             | Componentes instalados para diálogos, menus, popovers e foco no retorno.                                                                                                              |
| [Recharts](https://recharts.github.io/en-US/examples/LineBarAreaComposedChart/)                                                                                            | Série atual, referência tracejada e unidades por eixo. A mesma seleção pode ser lida por teclado ou tabela.                                                                           |
| [Motion](https://motion.dev/docs/react-layout-animations)                                                                                                                  | Continuidade espacial com transições interrompíveis no navegador. Movimento reduzido mantém a seleção imediata.                                                                       |

## Como reproduzir

Use as dependências do projeto e Playwright disponível no Node com Chromium e WebKit. O servidor auxiliar monta o shell e as rotas do produto em `127.0.0.1:5183`. A configuração troca as integrações por transportes locais. A CSP e a interceptação de rede isolam o navegador. Não aponte os testes a contas reais.

```sh
bun run dev --config tests/operacao/vite.config.ts
```

Em outro terminal, com o servidor ativo, execute as verificações desejadas.

```sh
export OP_EVIDENCE="$(mktemp -d)"
OP_ENGINE=chromium node --test --test-concurrency=1 tests/operacao/*.browser.cjs
OP_ENGINE=webkit node --test --test-concurrency=1 tests/operacao/*.browser.cjs
node --test tests/operacao/zoom.cjs
node tests/operacao/browser.cjs depois
OP_RUNS=11 node tests/operacao/compare.cjs depois
```

`CRM_PLAYWRIGHT_MODULE` permite escolher o pacote local e `OP_CHROMIUM` permite escolher o executável. O teste de zoom requer o Chromium completo e cria um perfil temporário. `OP_VIDEO=1` grava os fluxos em WebM. A base foi extraída de `7553429b` com o mesmo transporte sintético e a mesma montagem de teste. As medições contam chamadas do navegador e excluem o aquecimento. Consulte a [galeria com as medições e dados brutos](https://github.com/leomateus620-pixel/gestao-cordial-morar/tree/ee497576032f783405e551df125ec6be887cec60/docs/operacao/evidencias).

- Chromium e WebKit aprovaram 54 cenários cada. O Chrome completo aprovou os dois níveis de zoom nativo. A varredura axe-core em 22 combinações de tela e largura não encontrou violações automáticas. Teclado virtual e toque foram emulados.
- Passaram `bun run typecheck`, `bun run test:marketing` (298 + 73), `bun run test:atendimentos` (74), `bun run test:assistant` (173), `bun run test:morar`, `bun run test`, `bun run test:site`, `bun run test:public-bot`, `bun run test:public-bot:ui` e `bun run test:public-bot-insights:ui`.
- ESLint passou nos 115 arquivos TypeScript e CommonJS modificados. `bun run build` e `node tests/site-audience/public-bundle.cjs` passaram. O limite de 150 KiB gzip dos fluxos públicos foi preservado.
- A conciliação real usou apenas leitura. As escritas de atendimento, alterações de vínculo e agenda, salvamentos de rascunho, falhas de transporte, confirmações e envios duplicados ocorreram em ambiente de teste. Sem publicação ou alteração em contas de anúncios reais.
