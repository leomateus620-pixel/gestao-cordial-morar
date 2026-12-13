# Atendimentos e Marketing · revisão visual

Capturas das duas rotas do Gestão Cordial com dados sintéticos. As mesmas interações usam a base `7553429b` e a revisão. A sessão e o transporte estão isolados, sem chamadas a clientes, contas ou plataformas reais.

[▶ Localizar um retorno](videos/funil.mp4) · [▶ Investigar os leads](videos/investigacao.mp4) · [▶ Salvar e reabrir um rascunho](videos/rascunho.mp4)

## Comparação lado a lado

A largura de 1363 px reproduz a colisão entre Morar e o acionador do assistente. Os pares abaixo incluem a falha da integração simulada no editor. As prévias com conteúdo preenchido estão logo após os pares.

### 01 · Funil de atendimentos

Atrasos primeiro, ação legível e espaço reservado por coluna.

| Antes | Depois |
| --- | --- |
| ![Funil de atendimentos antes](antes/1363/01-funil.png) | ![Funil de atendimentos depois](depois/1363/01-funil.png) |

### 02 · Cordial · canais combinados

Investimento dos dois canais, leads e CPL da Meta no mesmo recorte de 46 campanhas.

| Antes | Depois |
| --- | --- |
| ![Cordial · canais combinados antes](antes/1363/02-cordial.png) | ![Cordial · canais combinados depois](depois/1363/02-cordial.png) |

### 03 · Morar · campanhas da Meta

Duas campanhas pausadas, objetivos distintos e rascunho separado.

| Antes | Depois |
| --- | --- |
| ![Morar · campanhas da Meta antes](antes/1363/03-morar.png) | ![Morar · campanhas da Meta depois](depois/1363/03-morar.png) |

### 04 · Conta e identidade

Conexão escolhida, capacidades e uma pendência de envio.

| Antes | Depois |
| --- | --- |
| ![Conta e identidade antes](antes/1363/04-conta.png) | ![Conta e identidade depois](depois/1363/04-conta.png) |

### 05 · Público e destino

Destinos disponíveis, dependências e posicionamentos.

| Antes | Depois |
| --- | --- |
| ![Público e destino antes](antes/1363/05-publico.png) | ![Público e destino depois](depois/1363/05-publico.png) |

### 06 · Orçamento e calendário

Valor, vigência e estimativa quando há duração.

| Antes | Depois |
| --- | --- |
| ![Orçamento e calendário antes](antes/1363/06-orcamento.png) | ![Orçamento e calendário depois](depois/1363/06-orcamento.png) |

### 07 · Criativo e conteúdo

Mídia autorizada, texto e prévia no mesmo contexto.

| Antes | Depois |
| --- | --- |
| ![Criativo e conteúdo antes](antes/1363/07-criativo.png) | ![Criativo e conteúdo depois](depois/1363/07-criativo.png) |

### 08 · Revisão e envio

Pendências acionáveis e confirmação de envio pausado.

| Antes | Depois |
| --- | --- |
| ![Revisão e envio antes](antes/1363/08-revisao.png) | ![Revisão e envio depois](depois/1363/08-revisao.png) |

### 09 · Cordial · série da Meta

Recorte de 42 dias com uma lacuna real no calendário da simulação.

| Antes | Depois |
| --- | --- |
| ![Cordial · série da Meta antes](antes/1363/09-meta.png) | ![Cordial · série da Meta depois](depois/1363/09-meta.png) |

## Anúncios preenchidos

| Largura | Estimativa | Criativo | Revisão | Pesquisa Google |
| --- | --- | --- | --- | --- |
| 1363 px | [Valor](preenchido/anuncio-1363-valor.png) | [Mídia](preenchido/anuncio-1363-criativo.png) | [Anúncio](preenchido/anuncio-1363-revisao.png) | [Pesquisa](preenchido/pesquisa-1363.png) |
| 820 px | [Valor](preenchido/anuncio-820-valor.png) | [Mídia](preenchido/anuncio-820-criativo.png) | [Anúncio](preenchido/anuncio-820-revisao.png) | — |
| 360 px | [Valor](preenchido/anuncio-360-valor.png) | [Mídia](preenchido/anuncio-360-criativo.png) | [Anúncio](preenchido/anuncio-360-revisao.png) | [Pesquisa](preenchido/pesquisa-360.png) |

## Todas as dimensões

Cada pasta contém as nove vistas numeradas na mesma ordem. Nenhuma das 63 vistas da revisão excedeu a largura do documento. A colisão de controles também exigiu testar o alvo que recebe o clique.

| Área visível | Base | Revisão |
| --- | --- | --- |
| 1363 × 936 · lateral aberta | [Antes](antes/1363) | [Depois](depois/1363) |
| 1363 × 936 · lateral recolhida | [Antes](antes/1363-recolhida) | [Depois](depois/1363-recolhida) |
| 1440 × 900 | [Antes](antes/1440) | [Depois](depois/1440) |
| 1280 × 800 | [Antes](antes/1280) | [Depois](depois/1280) |
| 820 × 1080 | [Antes](antes/820) | [Depois](depois/820) |
| 390 × 844 | [Antes](antes/390) | [Depois](depois/390) |
| 360 × 800 | [Antes](antes/360) | [Depois](depois/360) |

| Zoom nativo | Funil | Visita | Resultados | Editor |
| --- | --- | --- | --- | --- |
| 125% | [Etapas](zoom/zoom-125-funil.png) | [Etapa](zoom/zoom-125-visita.png) | [Gráfico](zoom/zoom-125-resultados.png) | [Prévia](zoom/zoom-125-editor.png) |
| 200% | [Etapas](zoom/zoom-200-funil.png) | [Etapa](zoom/zoom-200-visita.png) | [Gráfico](zoom/zoom-200-resultados.png) | [Prévia](zoom/zoom-200-editor.png) |

## Medições reproduzíveis

Medianas locais em 1363 × 936, movimento reduzido, 11 repetições por versão após aquecimento. Cada tempo termina após a pintura no navegador. As consultas contam chamadas do cliente ao transporte simulado. Estes tempos não medem rede, banco, custo das RPCs nem a sincronização dos provedores.

| Sinal | Antes | Depois |
| --- | ---: | ---: |
| Primeiro cartão do funil | 578 ms | 562 ms |
| Aluguéis e filtro de atraso | 146 ms | 144 ms |
| Arraste até abrir o agendamento | 417 ms | 260 ms |
| Primeiro painel de evolução | 411 ms | 374 ms |
| Deslocamento de layout no funil | 0,003329 | 0,000167 |
| Deslocamento de layout em Marketing | 0,000294 | 0,000125 |
| Elementos no funil | 4.271 | 4.330 |
| Elementos em Marketing | 1.942 | 561 |
| Consultas iniciais no funil / após ações | 2 / 3 | 2 / 3 |
| Consultas iniciais em Marketing | 5 | 5 |
| Pontos de Morar que pertencem ao botão | 0 de 3 | 3 de 3 |

[Repetições antes](medidas-antes.json) · [Repetições depois](medidas-depois.json) · [Inventário da base](antes/resultados.json) · [Inventário da revisão](depois/resultados.json)
