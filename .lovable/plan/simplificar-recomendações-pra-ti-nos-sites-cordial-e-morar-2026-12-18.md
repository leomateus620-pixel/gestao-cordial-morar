# Simplificar "Recomendações pra ti" nos sites Cordial e Morar

## Objetivo
O painel passa a mostrar direto os imóveis recomendados, sem caixa de permissão nem texto de condições, nas duas marcas. As recomendações funcionam para qualquer visitante, inclusive quem nunca marcou a permissão ou já tinha recusado.

## O que foi confirmado no código
- A caixa "Permitir abertura automática...", o texto "Com sua permissão..." e as quatro mensagens de permissão são criados em `panel.ts`, dentro do bloco de preferências, junto com "Limpar recomendações". O botão "Preferências" do rodapé só serve para abrir esse bloco.
- Em `recommendation-client.ts`, `allowed()` exige a permissão gravada como "granted" e também consulta a preferência de audiência, o consentimento de medição e o sinal de privacidade do navegador. Sem isso, o site não registra sinais, não guarda a visita, não observa os cards, não abre sozinho e envia o pedido como não personalizado.
- Em `recommendations.server.ts`, o pedido não personalizado tem os sinais descartados e a abertura automática recusada.
- Em `presentation.ts`, toda leitura ou gravação da lista falha se a permissão não for "granted".
- Em `controller.ts` e `index.ts`, salvar, limpar e abrir sozinho dependem de `authorized`.
- A página de Privacidade (`ContentPages.tsx`) descreve a permissão e a opção de desligar.
- Não há tabela nem regra de banco envolvida: tudo fica no navegador do visitante e na resposta do servidor.

## Mudanças

### 1. Painel (as duas marcas)
- Remover a caixa de permissão, o texto "Com sua permissão...", as mensagens "Permissão salva neste navegador.", "Abertura automática desativada.", "Este navegador permite apenas a abertura manual." e "Confira as permissões de privacidade do navegador.", e o bloco de preferências inteiro.
- Trocar o botão "Preferências" do rodapé por um botão discreto "Limpar recomendações", no mesmo lugar e com o mesmo estilo, visível na abertura manual e na automática. Se a limpeza falhar, a mensagem de erro aparece no próprio rodapé.
- Remover de `panel.css` os estilos que ficarem sem uso (bloco de preferências, rótulo e caixa) e ajustar o rodapé em computador e celular nas duas marcas.

### 2. Recomendações sem permissão
- `recommendation-client.ts`: retirar a leitura da permissão, da preferência de audiência, do consentimento de medição e do sinal de privacidade do navegador. A única condição que resta é o navegador conseguir guardar dados; se não conseguir, o painel manual continua funcionando sem salvar. Retirar `setAuthorized`. O valor antigo da permissão ("granted" ou "denied") é ignorado e apagado do navegador na primeira visita.
- Sinais de busca, imóveis vistos, fichas lidas e favoritos passam a ser registrados sempre, com as mesmas regras de tempo e quantidade de hoje.
- `presentation.ts`: retirar a conferência da permissão dentro da trava; o restante (uma lista por marca, validade de 30 dias, reserva, sorteio do piloto) fica igual.
- `controller.ts` e `index.ts`: retirar a ação de autorizar e as condições de permissão para salvar, limpar e abrir sozinho; manter todas as demais condições.
- `recommendations.server.ts`: o servidor passa a tratar todo pedido como personalizado. O campo antigo continua aceito para não quebrar páginas já abertas no navegador de alguém, mas não é mais consultado.
- A medição de audiência não é tocada: continua com as próprias regras de consentimento.

### 3. Abertura automática
Sem alteração de regra: tempo de navegação, página visível, sem diálogo, formulário ou campo em uso, no máximo uma vez a cada 30 dias por marca, sorteio do piloto e configurações por marca no servidor. Só deixa de exigir a permissão.

### 4. Página de Privacidade (as duas marcas)
Reescrever a seção "Recomendações pra ti" sem falar em permissão nem em desligar a abertura automática. Mantém: critérios usados (filtros, favoritos e imóveis vistos na visita, até três opções), ordenação por modelo só com dados dos imóveis, armazenamento no navegador por até 30 dias e só naquele site, possibilidade de limpar a lista e o que é medido.

### 5. Testes
- Atualizar `presentation.test.ts`, `tests/recommendations/browser.cjs`, `edge.cjs` e `performance.cjs`: tirar a concessão de permissão, trocar os cenários de "permissão ausente/recusada" por "recebe recomendações" e remover os cenários da caixa.
- Novos testes em `test:site` (regras do armazenamento, para Cordial e Morar): funciona com navegador novo; funciona com "denied" antigo gravado; limite de 30 dias da abertura automática preservado; limpar apaga a lista e mantém o intervalo; lista de uma marca não aparece na outra.
- Novo teste em `test:morar` (montagem do painel, para as duas marcas): sem caixa de seleção, sem nenhum dos textos de permissão, com "Limpar recomendações" funcionando.
- Rodar verificação de tipos, build, `test:site` e `test:morar`.
- Conferência na tela, Cordial e Morar, computador e celular: abrir o painel manualmente com e sem contexto, registrar capturas, conferir que não sobrepõe os botões de contato, conferir a abertura automática sem permissão no ambiente de teste e a página de Privacidade.

## Fora do escopo
Regras de escolha e ordenação dos imóveis, configurações por marca no servidor, medição de audiência, banco de dados. Sem migração. Sem publicar o aplicativo.

## Pontos de atenção
- Deixa de existir uma forma de o visitante desligar as recomendações: quem recusou a medição de audiência ou usa o sinal de privacidade do navegador também terá a visita usada para recomendar (os dados ficam no navegador dele e vão ao servidor só no pedido de sugestões). Isso é o que foi pedido; vale confirmar com quem cuida da política de privacidade.
- Hoje a abertura automática está com exposição zero nas duas marcas (configuração do servidor), então em produção ela só será vista depois que você ativar; a conferência dela será no ambiente de teste.
- A mudança só chega aos sites depois de publicar o aplicativo.

## Detalhes técnicos
- `RecommendationProps`: remover `setAuthorized`; `authorized` vira "armazenamento disponível" (teste de escrita em `localStorage`), mantendo o caminho só-manual quando `navigator.locks` ou o armazenamento faltarem.
- `Actions` do painel: remover `authorize`.
- `index.ts`: remover a escuta da chave `<marca>:recommendations:preference:v1`.
- `requestSchema.personalized` mantido como opcional e ignorado; `signals` sempre de `distinctSignals(intent.signals)`; condição de `mode === "auto"` sem `!personalized`.
- Chaves `<marca>:recommendations:state:v1` e `visit:v2` inalteradas.
