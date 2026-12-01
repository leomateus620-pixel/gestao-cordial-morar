# Painel administrativo em homologação

As capturas usam os componentes do Gestão e dos dois sites com imóveis fictícios e banco isolado. O site foi aberto em outra sessão do navegador após a publicação no painel.

| Marca | Painel | Home após a publicação |
| --- | --- | --- |
| Morar | [Seleção da equipe no desktop](morar-painel.jpg) | [M-100 abre os destaques](morar-site.jpg) |
| Cordial | [Seleção da equipe no celular](cordial-painel.jpg) | [C-100 abre os destaques](cordial-site.jpg) |

No navegador, a equipe colocou o quinto destaque em primeiro por arraste na Morar e pelo teclado na Cordial. A Morar ocultou bairros e passou a ordenar a busca por menor valor. A Cordial ocultou Mais imóveis e passou a ordenar por código decrescente. Cada mudança deixou a outra marca intacta. A prévia comparou o rascunho com o publicado, inclusive no enquadramento de 390 px. Também foram verificados descarte, persistência do rascunho ao trocar de marca, ordenação escolhida pelo visitante na segunda página e persistência de uma preferência de locação após recarregar. O cenário de rotação usou uma segunda vitrine semanal de teste. Retirar um imóvel deixou quatro destaques publicados e sinalizou a vaga no painel. [Resultados do navegador](homologacao.json)

As verificações em PostgreSQL cobriram as quatro ordens em compra e aluguel para ambas as marcas, atravessando duas páginas. O catálogo fictício incluiu valores empatados, imóveis sob consulta e referências como 2, 0002, 10 e 100. A publicação verificou conflito de revisão, isolamento, autor no histórico e a exclusão de imóveis retirados da consulta administrativa. A migração 0127 foi validada em uma transação revertida no Lovable do projeto Cordial Gestão e depois aplicada com o registro correspondente no journal do Drizzle. A verificação confirmou a instalação das funções sem alterações nas duas configurações publicadas.

Os testes de catálogo, publicação e regressão estão em `tests/cordial-site/site-panel.test.ts`, `tests/cordial-site/home-loader.test.ts` e nas suítes `bun run test:site` e `bun run test:morar`.
