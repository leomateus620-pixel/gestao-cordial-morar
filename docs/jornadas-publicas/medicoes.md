# Desempenho e retomada em 12 de dezembro de 2026

[Rotas e telas](capturas.md) · [376 observações de carga](laboratorio.csv) · [24 percursos](interacoes.csv) · [Operação e limites](README.md)

## Como ler

As tabelas comparam a base `e244d54` e a candidata na mesma máquina. A seta aponta para a candidata. Tempos em ms, peso transferido em KiB e intervalos mínimo–máximo entre parênteses. Fator acima de 1 indica menor tempo. Cada um dos cinco caminhos principais teve três aberturas frias e uma com cache por combinação de marca, rede e versão. Os demais menus tiveram uma fria e uma quente. Não há extrapolação estatística das leituras únicas.

- Chrome 158.0.8127.108, 390 × 844 CSS px, toque, DPR 1. CDP com CPU 6× mais lenta e 1,6 Mb/s de download, 750 kb/s de upload e 300 ms de latência em 3G. Em 4G, CPU 4×, 9 Mb/s, 1,5 Mb/s e 85 ms. A latência é o parâmetro do emulador. Não medimos rádio, memória ou temperatura de um telefone físico.
- Duas cópias compiladas com Vite e Nitro para Node, mesmas rotas de host público por marca, logos e derivadas. No laboratório, um adaptador de leitura reproduziu respostas públicas da API e comprimiu os recursos de texto com gzip. Sem cache compartilhado de anúncio no produto. O proxy de ensaio armazena as respostas para garantir o mesmo conteúdo, agrega os blocos da resposta HTTP, rejeita escrita e não simula banco, CDN ou streaming de produção. Os números isolam o cliente. O TTFB publicado aparece em uma tabela separada.
- Contexto limpo por rodada. A repetição quente reabre a URL na mesma página com cache HTTP. Recursos externos de medição, atendimento, pixels, terceiros e service workers ficaram fora do percurso. Até duas páginas por build em paralelo. A leitura encerra 1 s após o carregamento e a sondagem de prontidão. Na candidata, a coleta de bytes aguarda também o carregamento dos controles e do módulo de formulário, quando aplicável. O CSV traz os bytes exatos dos arquivos JS da candidata. A base tem KiB arredondados.
- TTFB é `responseStart` da navegação. Peso usa `encodedBodySize` do HTML e dos recursos com transferência observável. Pedidos contam esse conjunto mais a navegação, sem redirecionamentos intermediários. Para LCP, zero KiB significa elemento textual ou recurso sem transferência observável. CLS soma deslocamentos sem ação recente nessa janela. Tarefas longas têm mais de 50 ms. A coluna `blocking` soma o excedente acima de 50 ms, sem equivalência com INP.
- Prontidão é o primeiro quadro em que o formulário GET da capa está no DOM ou em que há uma marca de controles do documento ou manipuladores React no primeiro controle de navegação. Com formulário na página, aguardamos também o fim da preparação. É uma aproximação de interatividade. Conferimos o GET sem JavaScript e a navegação real com cliques separadamente. Na página de resultados, o primeiro link SSR pode ser usado antes desse indicador. As demais rotas podem detectar primeiro o cabeçalho. O GET da capa e os links do HTML são nativos na candidata. O caminho com cliques abaixo evita confundir a prontidão com a conclusão de toda a jornada.

## Ações cronometradas no celular

| Marca | Rede | Aplicar → resultado | Card → ficha | Abrir formulário | Soma dos dois primeiros tempos | Variação | Ações até abrir a ficha |
|---|---|---|---|---|---|---|---|
| Cordial | 3G | 1647 (1647–1648) → 532 (531–581) | 1853 (1852–1853) → 488 (475–494) | 135 (132–154) → 86 (86–92) | 3500 (3499–3501) → 1026 (1006–1069) | -70,7% | 4 → 4 |
| Cordial | 4G | 665 (631–681) → 283 (267–283) | 235 (232–237) → 227 (227–232) | 95 (81–100) → 56 (55–62) | 900 (863–918) → 510 (494–515) | -43,3% | 4 → 4 |
| Morar | 3G | 1950 (1932–1965) → 565 (549–566) | 851 (848–853) → 492 (492–510) | WhatsApp | 2798 (2783–2818) → 1058 (1057–1059) | -62,2% | 4 → 3 |
| Morar | 4G | 299 (298–299) → 284 (283–285) | 355 (353–402) → 224 (223–292) | WhatsApp | 653 (652–701) → 508 (508–575) | -22,2% | 4 → 3 |

Começamos quando os controles estavam ativos, selecionamos Alugar quando necessário, digitamos 1459 ou 3455, aplicamos, localizamos o único resultado, abrimos e aguardamos título e R$ 1.600. Na Cordial, o último toque abre o antigo formulário de mensagem ou o novo pedido com campo de nome habilitado. Na Morar conferimos o destino do WhatsApp sem navegar para o serviço. O formulário contabiliza um toque adicional. As somas usam as amostras de cada percurso e excluem digitação e decisão. A rota de ficha e a URL ao voltar coincidiram nas 24 execuções. A operação de venda também foi verificada nas aberturas diretas.

O tempo de abertura do formulário vai até o primeiro campo editável. A visita permite digitar enquanto chega o módulo de validação. O botão de envio só é habilitado após essa preparação. Conferimos em Chromium e WebKit a digitação antecipada, a preservação dos campos e a ausência de envio ao pressionar Enter antes da hora. Não houve submissão de lead real nem medição de latência de persistência em produção.

Em 3G, o intervalo da aplicação da busca até a ficha caiu 70,7% na Cordial e 62,2% na Morar. Em 4G os ganhos foram de 43,3% e 22,2%, respectivamente, 6,7 e 27,8 pontos percentuais abaixo da meta de 50%. Na Cordial, incluindo a abertura imediata do formulário até o primeiro campo editável, as medianas foram de 3.634 → 1.112 ms em 3G e de 999 → 565 ms em 4G. Na Morar a finalidade inicial Alugar poupa uma ação no percurso de locação. Não medimos o tempo de conversa por WhatsApp.

## Publicado antes da alteração

Os domínios foram acessados apenas para leitura. 48 observações nos dois perfis, inclusive reaberturas. As duas respostas 503 em 3G na Cordial, uma na home e outra em Alugar, estão no CSV e ficam fora das medianas. Os demais menus tiveram inspeção de conteúdo, navegação e largura na publicação e as duas leituras controladas na cópia da main. Não use o TTFB local como estimativa de ganho do banco.

| Marca | Rota | Rede | n | TTFB | Prontidão | LCP | CLS | KiB | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|
| Cordial | Início | 3G | 2 | 3550,5 (3173–3928) | 8104 (7723–8485) | 5962 (5620–6304) | 0,000 | 783,5 | 40 | 2 |
| Cordial | Início | 4G | 3 | 3610 (3192–7012) | 5005 (4714–8198) | 5064 (4936–8348) | 0,000 | 793 | 41 | 2 |
| Cordial | Alugar | 3G | 2 | 2056,5 (1987–2126) | 7476 (7384–7568) | 4100 (3884–4316) | 0,000 | 890,5 | 43 | 2 |
| Cordial | Alugar | 4G | 3 | 2029 (1823–3230) | 3109 (3081–4268) | 3760 (2448–3952) | 0,000 | 780 | 41 | 2 |
| Cordial | Locação 1459 | 3G | 3 | 2027 (1147–2453) | 6996 (6117–7389) | 4980 (4168–5252) | 0,000 | 813 | 39 | 2 |
| Cordial | Locação 1459 | 4G | 3 | 886 (759–2118) | 1956 (1860–3199) | 2084 (1940–3512) | 0,000 | 813 | 39 | 2 |
| Morar | Início | 3G | 3 | 3880 (2015–4752) | 8285 (6567–9193) | 6384 (4300–7176) | 0,000 | 708 | 40 | 3 |
| Morar | Início | 4G | 3 | 3041 (2794–5021) | 4265 (4026–6364) | 4664 (3492–6760) | 0,000 | 758 | 41 | 2 |
| Morar | Alugar | 3G | 3 | 1849 (1696–3021) | 7233 (6856–8144) | 3388 (3124–4540) | 0,000 | 841 | 43 | 3 |
| Morar | Alugar | 4G | 3 | 2499 (2480–3399) | 3589 (3503–4659) | 3120 (2796–4264) | 0,000 | 699 | 40 | 2 |
| Morar | Locação 3455 | 3G | 3 | 841 (758–1467) | 5692 (5529–6215) | 3024 (2988–3748) | 0,000 | 762 | 40 | 2 |
| Morar | Locação 3455 | 4G | 3 | 976 (833–1146) | 2071 (1971–2227) | 1588 (1552–1808) | 0,000 | 763 | 40 | 2 |

## Cordial em abertura fria

### 3G

| Rota | n | TTFB | Prontidão | Fator | LCP | CLS | Total | JS | CSS | Mídia LCP | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3 | 301 → 301 | 4832 (4784–4884) → 1058 (1040–1060) | 4,57× | 3856 (3700–3904) → 1588 (1588–1592) | 0,001 → 0,000 | 729 → 248 | 418 → 22 | 20 → 20 | 44 → 44 | 38 → 15 | 3 → 1 |
| Alugar | 3 | 609 → 609 | 5991 (5924–6008) → 1896 (1893–1899) | 3,16× | 1748 (1692–1788) → 1552 (1544–1564) | 0,000 → 0,000 | 919 → 293 | 413 → 22 | 20 → 20 | 34 → 34 | 42 → 17 | 2 → 1 |
| Comprar | 3 | 612 → 608 | 6157 (6093–6194) → 2057 (2054–2065) | 2,99× | 2584 (2096–2592) → 2228 (2224–2252) | 0,000 → 0,000 | 972 → 450 | 413 → 22 | 20 → 20 | 86 → 86 | 42 → 19 | 2 → 1 |
| Locação 1459 | 3 | 301 → 301 | 5193 (5099–5228) → 2679 (2669–2681) | 1,94× | 1700 (1460–1824) → 1540 (1540–1548) | 0,021 → 0,000 | 832 → 355 | 408 → 124 | 20 → 20 | 57 → 57 | 38 → 22 | 2 → 2 |
| Venda 1461 | 3 | 301 → 301 | 5177 (5144–5416) → 2955 (2952–2975) | 1,75× | 1596 (1248–1612) → 1336 (1332–1352) | 0,001 → 0,000 | 820 → 423 | 408 → 124 | 20 → 20 | 44 → 44 | 38 → 23 | 2 → 2 |
| Bairros | 1 | 301 → 301 | 4472 → 1440 | 3,11× | 1180 → 1068 | 0,001 → 0,000 | 656 → 192 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 13 | 2 → 1 |
| Favoritos | 1 | 301 → 301 | 4446 → 1409 | 3,16× | 1104 → 1040 | 0,208 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 15 | 1 → 0 |
| Minha seleção | 1 | 301 → 301 | 4501 → 1398 | 3,22× | 1116 → 1032 | 0,015 → 0,000 | 657 → 272 | 408 → 22 | 20 → 20 | 0 → 0 | 32 → 15 | 2 → 0 |
| Contato | 1 | 301 → 301 | 4423 → 2714 | 1,63× | 1184 → 1132 | 0,001 → 0,000 | 654 → 374 | 404 → 124 | 20 → 20 | 0 → 0 | 27 → 21 | 2 → 1 |
| Anuncie | 1 | 301 → 301 | 4445 → 2725 | 1,63× | 1184 → 1136 | 0,001 → 0,000 | 654 → 374 | 404 → 124 | 20 → 20 | 0 → 0 | 27 → 21 | 2 → 1 |
| Sobre | 1 | 301 → 301 | 4419 → 1404 | 3,15× | 1200 → 1036 | 0,003 → 0,000 | 654 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 2 → 0 |
| Financiamento | 1 | 301 → 301 | 4415 → 1398 | 3,16× | 1212 → 1032 | 0,003 → 0,000 | 654 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Correspondente | 1 | 301 → 301 | 4418 → 1404 | 3,15× | 1208 → 1032 | 0,003 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Notícias | 1 | 301 → 301 | 4435 → 1397 | 3,17× | 1112 → 1028 | 0,001 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 2 → 0 |
| Busca livre | 1 | 607 → 610 | 6099 → 2064 | 2,95× | 2088 → 2212 | 0,000 → 0,000 | 959 → 438 | 413 → 22 | 20 → 20 | 86 → 86 | 42 → 19 | 2 → 1 |
| Privacidade | 1 | 301 → 301 | 4422 → 1389 | 3,18× | 1028 → 1024 | 0,001 → 0,000 | 654 → 190 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 13 | 2 → 0 |

### 4G

| Rota | n | TTFB | Prontidão | Fator | LCP | CLS | Total | JS | CSS | Mídia LCP | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3 | 86 → 86 | 993 (884–1027) → 306 (304–310) | 3,25× | 928 (836–956) → 368 (348–384) | 0,000 → 0,000 | 1381 → 248 | 418 → 22 | 20 → 20 | 44 → 44 | 58 → 15 | 2 → 0 |
| Alugar | 3 | 173 → 173 | 1118 (1053–1138) → 659 (648–664) | 1,70× | 488 (468–492) → 452 (440–460) | 0,000 → 0,000 | 808 → 293 | 413 → 22 | 20 → 20 | 34 → 34 | 40 → 17 | 1 → 0 |
| Comprar | 3 | 174 → 173 | 1095 (1086–1186) → 662 (662–664) | 1,65× | 564 (552–580) → 516 (504–524) | 0,000 → 0,000 | 883 → 361 | 413 → 22 | 20 → 20 | 86 → 86 | 40 → 17 | 1 → 0 |
| Locação 1459 | 3 | 86 → 86 | 1039 (1003–1052) → 651 (643–711) | 1,60× | 432 (420–436) → 340 (332–352) | 0,000 → 0,000 | 799 → 355 | 408 → 124 | 20 → 20 | 57 → 57 | 37 → 22 | 1 → 0 |
| Venda 1461 | 3 | 86 → 86 | 1073 (948–1088) → 699 (698–706) | 1,54× | 432 (400–436) → 340 (340–352) | 0,000 → 0,000 | 789 → 342 | 408 → 124 | 20 → 20 | 44 → 44 | 37 → 22 | 1 → 0 |
| Bairros | 1 | 86 → 86 | 1076 → 404 | 2,66× | 380 → 324 | 0,000 → 0,000 | 656 → 192 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 13 | 1 → 0 |
| Favoritos | 1 | 86 → 86 | 1027 → 373 | 2,75× | 416 → 304 | 0,185 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 15 | 1 → 0 |
| Minha seleção | 1 | 86 → 86 | 970 → 385 | 2,52× | 392 → 304 | 0,014 → 0,000 | 657 → 272 | 408 → 22 | 20 → 20 | 0 → 0 | 32 → 15 | 1 → 0 |
| Contato | 1 | 86 → 86 | 1047 → 717 | 1,46× | 372 → 336 | 0,000 → 0,000 | 654 → 374 | 404 → 124 | 20 → 20 | 0 → 0 | 27 → 21 | 1 → 0 |
| Anuncie | 1 | 86 → 86 | 1070 → 729 | 1,47× | 376 → 336 | 0,000 → 0,000 | 654 → 374 | 404 → 124 | 20 → 20 | 0 → 0 | 27 → 21 | 1 → 1 |
| Sobre | 1 | 86 → 86 | 1060 → 371 | 2,86× | 396 → 304 | 0,000 → 0,000 | 654 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Financiamento | 1 | 86 → 86 | 1058 → 383 | 2,76× | 384 → 300 | 0,000 → 0,000 | 654 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Correspondente | 1 | 86 → 86 | 1045 → 374 | 2,79× | 396 → 304 | 0,000 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Notícias | 1 | 86 → 86 | 1075 → 374 | 2,87× | 396 → 304 | 0,000 → 0,000 | 653 → 271 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 14 | 1 → 0 |
| Busca livre | 1 | 177 → 173 | 1147 → 666 | 1,72× | 552 → 488 | 0,000 → 0,000 | 883 → 361 | 413 → 22 | 20 → 20 | 86 → 86 | 40 → 17 | 1 → 0 |
| Privacidade | 1 | 86 → 86 | 1074 → 386 | 2,78× | 396 → 304 | 0,000 → 0,000 | 654 → 190 | 404 → 22 | 20 → 20 | 0 → 0 | 27 → 13 | 1 → 0 |

### Reabertura com cache HTTP

| Rota | Rede | TTFB | Prontidão | LCP | CLS | Total | JS | CSS | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3G | 303 → 301 | 835 → 332 | 752 → 724 | 0,000 → 0,000 | 26 → 103 | 0 → 0 | 0 → 0 | 2 → 2 | 4 → 0 |
| Início | 4G | 88 → 86 | 357 → 140 | 220 → 180 | 0,000 → 0,000 | 303 → 22 | 0 → 0 | 0 → 0 | 10 → 1 | 1 → 0 |
| Alugar | 3G | 613 → 612 | 1057 → 742 | 740 → 672 | 0,000 → 0,000 | 16 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 3 → 0 |
| Alugar | 4G | 181 → 177 | 492 → 271 | 288 → 256 | 0,000 → 0,000 | 16 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Comprar | 3G | 611 → 609 | 1112 → 745 | 824 → 676 | 0,000 → 0,000 | 17 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 3 → 0 |
| Comprar | 4G | 183 → 174 | 471 → 266 | 320 → 252 | 0,000 → 0,000 | 17 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Locação 1459 | 3G | 303 → 301 | 685 → 481 | 432 → 408 | 0,000 → 0,000 | 14 → 14 | 0 → 0 | 0 → 0 | 3 → 1 | 2 → 0 |
| Locação 1459 | 4G | 88 → 86 | 331 → 183 | 172 → 156 | 0,000 → 0,000 | 14 → 14 | 0 → 0 | 0 → 0 | 3 → 1 | 1 → 0 |
| Venda 1461 | 3G | 304 → 301 | 728 → 482 | 476 → 412 | 0,000 → 0,000 | 14 → 14 | 0 → 0 | 0 → 0 | 3 → 1 | 1 → 0 |
| Venda 1461 | 4G | 87 → 86 | 313 → 182 | 168 → 156 | 0,000 → 0,000 | 14 → 14 | 0 → 0 | 0 → 0 | 3 → 1 | 1 → 0 |
| Bairros | 3G | 304 → 301 | 705 → 443 | 488 → 412 | 0,000 → 0,000 | 11 → 11 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Bairros | 4G | 88 → 85 | 359 → 155 | 208 → 140 | 0,000 → 0,000 | 11 → 11 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Favoritos | 3G | 304 → 301 | 605 → 392 | 424 → 372 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Favoritos | 4G | 88 → 86 | 272 → 142 | 156 → 136 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Minha seleção | 3G | 304 → 300 | 606 → 402 | 436 → 368 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Minha seleção | 4G | 88 → 86 | 298 → 136 | 168 → 128 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Contato | 3G | 304 → 301 | 677 → 452 | 436 → 356 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Contato | 4G | 88 → 86 | 296 → 193 | 156 → 128 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Anuncie | 3G | 303 → 301 | 687 → 485 | 456 → 404 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Anuncie | 4G | 87 → 88 | 350 → 205 | 188 → 140 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Sobre | 3G | 304 → 301 | 638 → 390 | 404 → 356 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Sobre | 4G | 87 → 86 | 295 → 143 | 188 → 124 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Financiamento | 3G | 304 → 301 | 655 → 393 | 384 → 360 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 2 → 0 |
| Financiamento | 4G | 88 → 86 | 294 → 136 | 188 → 128 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Correspondente | 3G | 303 → 301 | 618 → 415 | 416 → 384 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Correspondente | 4G | 87 → 86 | 271 → 154 | 188 → 156 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Notícias | 3G | 305 → 301 | 655 → 407 | 420 → 384 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Notícias | 4G | 88 → 86 | 310 → 148 | 172 → 140 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Busca livre | 3G | 617 → 609 | 993 → 762 | 732 → 680 | 0,000 → 0,000 | 17 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 2 → 0 |
| Busca livre | 4G | 183 → 171 | 391 → 256 | 276 → 240 | 0,000 → 0,000 | 17 → 16 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Privacidade | 3G | 304 → 301 | 626 → 413 | 392 → 392 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Privacidade | 4G | 88 → 86 | 321 → 146 | 184 → 128 | 0,000 → 0,000 | 9 → 9 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |

## Morar em abertura fria

### 3G

| Rota | n | TTFB | Prontidão | Fator | LCP | CLS | Total | JS | CSS | Mídia LCP | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3 | 301 → 301 | 4673 (4652–4937) → 977 (975–987) | 4,78× | 3920 (3908–3956) → 1732 (1708–1740) | 0,001 → 0,000 | 695 → 315 | 419 → 22 | 25 → 25 | 59 → 59 | 39 → 17 | 3 → 1 |
| Alugar | 3 | 608 → 608 | 5719 (5658–5740) → 1866 (1865–1867) | 3,06× | 1464 (1452–1556) → 1496 (1484–1500) | 0,001 → 0,000 | 828 → 310 | 413 → 22 | 25 → 25 | 0 → 34 | 42 → 18 | 2 → 1 |
| Comprar | 3 | 609 → 609 | 5934 (5899–5936) → 2014 (2012–2019) | 2,95× | 1552 (1440–1596) → 2192 (2168–2212) | 0,001 → 0,000 | 874 → 467 | 413 → 22 | 25 → 25 | 0 → 86 | 42 → 20 | 2 → 1 |
| Locação 3455 | 3 | 301 → 301 | 4965 (4899–4984) → 1650 (1647–1653) | 3,01× | 1680 (1668–2064) → 1500 (1492–1504) | 0,003 → 0,000 | 750 → 283 | 408 → 22 | 25 → 25 | 57 → 57 | 38 → 17 | 2 → 1 |
| Venda 3454 | 3 | 301 → 301 | 4888 (4857–4892) → 1663 (1657–1663) | 2,94× | 1836 (1452–2124) → 1536 (1520–1536) | 0,030 → 0,000 | 740 → 285 | 408 → 22 | 25 → 25 | 59 → 59 | 38 → 17 | 2 → 0 |
| Bairros | 1 | 301 → 301 | 4199 → 1493 | 2,81× | 1164 → 1076 | 0,001 → 0,000 | 606 → 209 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 14 | 2 → 0 |
| Favoritos | 1 | 301 → 300 | 4183 → 1513 | 2,76× | 1132 → 1064 | 0,182 → 0,000 | 604 → 221 | 404 → 22 | 25 → 25 | 0 → 0 | 28 → 16 | 1 → 0 |
| Contato | 1 | 301 → 301 | 4189 → 1565 | 2,68× | 1088 → 1128 | 0,001 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 2 → 0 |
| Anuncie | 1 | 301 → 301 | 4214 → 1569 | 2,69× | 1016 → 1136 | 0,001 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 2 → 0 |
| Sobre | 1 | 301 → 301 | 4263 → 1486 | 2,87× | 1124 → 1064 | 0,003 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Financiamento | 1 | 301 → 301 | 4198 → 1485 | 2,83× | 1132 → 1060 | 0,003 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Correspondente | 1 | 301 → 301 | 4173 → 1484 | 2,81× | 1040 → 1064 | 0,003 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Notícias | 1 | 301 → 301 | 4199 → 1485 | 2,83× | 1152 → 1060 | 0,001 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Busca livre | 1 | 608 → 609 | 5903 → 2006 | 2,94× | 1556 → 2200 | 0,001 → 0,000 | 862 → 486 | 413 → 22 | 25 → 25 | 0 → 86 | 42 → 21 | 2 → 1 |
| Privacidade | 1 | 301 → 301 | 4221 → 1498 | 2,82× | 1152 → 1060 | 0,015 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 2 → 0 |

### 4G

| Rota | n | TTFB | Prontidão | Fator | LCP | CLS | Total | JS | CSS | Mídia LCP | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3 | 86 → 86 | 1023 (863–1038) → 279 (275–280) | 3,67× | 972 (928–988) → 416 (408–420) | 0,000 → 0,000 | 1404 → 315 | 419 → 22 | 25 → 25 | 59 → 59 | 58 → 17 | 2 → 0 |
| Alugar | 3 | 174 → 174 | 1160 (1067–1212) → 645 (638–649) | 1,80× | 472 (452–512) → 420 (416–428) | 0,000 → 0,000 | 687 → 310 | 413 → 22 | 25 → 25 | 0 → 34 | 39 → 18 | 2 → 0 |
| Comprar | 3 | 173 → 175 | 1161 (1124–1180) → 681 (668–686) | 1,70× | 460 (460–472) → 468 (464–472) | 0,000 → 0,000 | 751 → 378 | 413 → 22 | 25 → 25 | 0 → 86 | 39 → 18 | 2 → 0 |
| Locação 3455 | 3 | 86 → 86 | 1104 (1032–1110) → 468 (465–469) | 2,36× | 412 (368–464) → 336 (328–336) | 0,000 → 0,000 | 750 → 269 | 408 → 22 | 25 → 25 | 57 → 57 | 38 → 16 | 2 → 0 |
| Venda 3454 | 3 | 86 → 86 | 1029 (1014–1043) → 469 (468–473) | 2,19× | 388 (372–408) → 332 (324–336) | 0,000 → 0,000 | 740 → 271 | 408 → 22 | 25 → 25 | 59 → 59 | 38 → 16 | 2 → 0 |
| Bairros | 1 | 86 → 86 | 1200 → 407 | 2,95× | 440 → 320 | 0,000 → 0,000 | 606 → 209 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 14 | 2 → 0 |
| Favoritos | 1 | 86 → 86 | 1173 → 383 | 3,06× | 436 → 300 | 0,182 → 0,000 | 604 → 221 | 404 → 22 | 25 → 25 | 0 → 0 | 28 → 16 | 1 → 0 |
| Contato | 1 | 86 → 86 | 1088 → 400 | 2,72× | 384 → 300 | 0,000 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 2 → 0 |
| Anuncie | 1 | 86 → 86 | 1059 → 386 | 2,74× | 376 → 300 | 0,000 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 2 → 0 |
| Sobre | 1 | 86 → 86 | 1075 → 372 | 2,89× | 412 → 304 | 0,000 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Financiamento | 1 | 86 → 86 | 1054 → 371 | 2,84× | 404 → 304 | 0,000 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Correspondente | 1 | 86 → 86 | 1013 → 383 | 2,64× | 396 → 300 | 0,000 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Notícias | 1 | 86 → 86 | 1015 → 384 | 2,64× | 396 → 304 | 0,000 → 0,000 | 604 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |
| Busca livre | 1 | 182 → 173 | 1264 → 668 | 1,89× | 484 → 452 | 0,000 → 0,000 | 751 → 378 | 413 → 22 | 25 → 25 | 0 → 86 | 39 → 18 | 2 → 0 |
| Privacidade | 1 | 86 → 86 | 1036 → 381 | 2,72× | 404 → 300 | 0,000 → 0,000 | 605 → 221 | 404 → 22 | 25 → 24 | 0 → 0 | 28 → 15 | 1 → 0 |

### Reabertura com cache HTTP

| Rota | Rede | TTFB | Prontidão | LCP | CLS | Total | JS | CSS | Ped. | Longas |
|---|---|---|---|---|---|---|---|---|---|---|
| Início | 3G | 305 → 301 | 839 → 334 | 556 → 716 | 0,000 → 0,000 | 23 → 34 | 0 → 0 | 0 → 0 | 2 → 2 | 4 → 0 |
| Início | 4G | 102 → 86 | 407 → 109 | 256 → 448 | 0,000 → 0,000 | 491 → 20 | 0 → 0 | 0 → 0 | 10 → 1 | 1 → 0 |
| Alugar | 3G | 615 → 609 | 1036 → 756 | 784 → 696 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 2 → 0 |
| Alugar | 4G | 184 → 173 | 441 → 263 | 304 → 244 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Comprar | 3G | 613 → 613 | 1018 → 775 | 748 → 744 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 2 → 0 |
| Comprar | 4G | 184 → 173 | 450 → 257 | 292 → 240 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Locação 3455 | 3G | 303 → 301 | 671 → 420 | 428 → 388 | 0,000 → 0,000 | 12 → 10 | 0 → 0 | 0 → 0 | 2 → 1 | 2 → 0 |
| Locação 3455 | 4G | 88 → 86 | 303 → 149 | 172 → 144 | 0,000 → 0,000 | 12 → 10 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Venda 3454 | 3G | 304 → 301 | 635 → 444 | 416 → 420 | 0,000 → 0,000 | 12 → 10 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Venda 3454 | 4G | 88 → 86 | 352 → 150 | 220 → 140 | 0,000 → 0,000 | 12 → 10 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Bairros | 3G | 305 → 301 | 675 → 427 | 432 → 380 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 2 → 0 |
| Bairros | 4G | 89 → 86 | 393 → 159 | 204 → 144 | 0,000 → 0,000 | 8 → 8 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Favoritos | 3G | 303 → 301 | 633 → 400 | 400 → 368 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Favoritos | 4G | 88 → 86 | 361 → 143 | 168 → 144 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Contato | 3G | 304 → 301 | 607 → 421 | 428 → 388 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Contato | 4G | 88 → 86 | 320 → 136 | 172 → 128 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Anuncie | 3G | 303 → 301 | 607 → 416 | 440 → 384 | 0,000 → 0,000 | 7 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Anuncie | 4G | 87 → 86 | 311 → 139 | 168 → 140 | 0,000 → 0,000 | 7 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Sobre | 3G | 304 → 301 | 606 → 411 | 408 → 396 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Sobre | 4G | 89 → 86 | 297 → 140 | 156 → 140 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Financiamento | 3G | 303 → 301 | 606 → 414 | 404 → 380 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Financiamento | 4G | 88 → 86 | 293 → 142 | 160 → 140 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Correspondente | 3G | 305 → 301 | 602 → 400 | 388 → 368 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Correspondente | 4G | 88 → 86 | 297 → 137 | 160 → 128 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Notícias | 3G | 304 → 301 | 588 → 382 | 388 → 364 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Notícias | 4G | 88 → 86 | 338 → 137 | 164 → 128 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |
| Busca livre | 3G | 607 → 606 | 1021 → 738 | 756 → 696 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 2 → 0 |
| Busca livre | 4G | 181 → 173 | 445 → 257 | 304 → 240 | 0,000 → 0,000 | 14 → 13 | 0 → 0 | 0 → 0 | 2 → 1 | 1 → 0 |
| Privacidade | 3G | 304 → 301 | 635 → 419 | 468 → 388 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 2 → 0 |
| Privacidade | 4G | 87 → 86 | 299 → 139 | 156 → 128 | 0,000 → 0,000 | 6 → 6 | 0 → 0 | 0 → 0 | 1 → 1 | 1 → 0 |

## Orçamento do cliente

A meta de produto continua sendo JS inicial de até 150 KiB comprimidos, mídia principal até 120 KiB a 390 px e nenhum download para efeitos. A verificação móvel exige até 153.600 bytes de arquivos JS próprios em cada abertura fria, mais 26 KiB de CSS e 120 KiB de mídia de LCP. Rode em uma prévia isolada, com compressão e o mesmo conjunto de imóveis. Os limites de total e pedidos dependem desse inventário.

| Rotas | JS máx. / teto | KiB máx. / teto | Ped. máx. / teto | CSS máx. | Mídia LCP máx. | Margem JS em KiB |
|---|---|---|---|---|---|---|
| Capas | 22 / 150 | 315 / 600 | 17 / 44 | 25 | 59 | 128 |
| Catálogo | 22 / 150 | 486 / 770 | 21 / 50 | 25 | 86 | 128 |
| Fichas | 124 / 150 | 423 / 620 | 23 / 46 | 25 | 59 | 26 |
| Minha seleção | 22 / 150 | 272 / 520 | 15 / 36 | 20 | 0 | 128 |
| Favoritos, Bairros e institucionais | 124 / 150 | 374 / 520 | 21 / 32 | 25 | 0 | 26 |

Na primeira versão do redesign, os módulos compartilhados custavam até 280 KiB. Na versão final a página pública sai do servidor com busca e links utilizáveis. A entrada reduzida ativa a navegação, o salvamento e o retorno à lista. O React do formulário e o da coleção entram apenas nas rotas correspondentes. A carga inicial não traz os componentes administrativos. Os totais incluem o HTML. O tamanho JS do navegador conta os arquivos próprios com transferência visível. Não inclui terceiros, como o contêiner Google da Cordial. A coleta real e as chamadas externas foram bloqueadas.

### Conferência independente dos scripts

O teste `node tests/site-audience/public-bundle.cjs PORTA` percorre a saída do build, conta cada módulo estático uma vez e inclui preventivamente o inicializador da audiência, mesmo se a coleta estiver indisponível. Estima também o código e os dados embutidos no HTML, comprimindo o conteúdo executável de todos os scripts internos juntos. Esse valor é uma estimativa separada, pois a resposta real comprime o documento inteiro. Favoritos e Minha seleção consideram as listas preenchidas. O build sem porta só verifica o grafo dos arquivos.

| Conjunto do build | Bytes gzip | KiB |
|---|---|---|
| public | 26030 | 25,4 |
| document-contact | 130913 | 127,8 |
| document-collection | 101986 | 99,6 |

| Marca | Rota | Inline estimado em bytes | Soma em bytes | KiB | Margem até 150 KiB |
|---|---|---|---|---|---|
| Cordial | Início | 9097 | 35127 | 34,3 | 115,7 |
| Cordial | Alugar | 7249 | 33279 | 32,5 | 117,5 |
| Cordial | Comprar | 7270 | 33300 | 32,5 | 117,5 |
| Cordial | Locação 1459 | 7249 | 138162 | 134,9 | 15,1 |
| Cordial | Venda 1461 | 7146 | 138059 | 134,8 | 15,2 |
| Cordial | Bairros | 4851 | 30881 | 30,2 | 119,8 |
| Cordial | Favoritos | 4926 | 106912 | 104,4 | 45,6 |
| Cordial | Minha seleção | 4985 | 106971 | 104,5 | 45,5 |
| Cordial | Contato | 4838 | 135751 | 132,6 | 17,4 |
| Cordial | Anuncie | 4842 | 135755 | 132,6 | 17,4 |
| Cordial | Sobre | 4850 | 30880 | 30,2 | 119,8 |
| Cordial | Financiamento | 4851 | 30881 | 30,2 | 119,8 |
| Cordial | Correspondente | 4850 | 30880 | 30,2 | 119,8 |
| Cordial | Notícias | 4856 | 30886 | 30,2 | 119,8 |
| Cordial | Busca livre | 7252 | 33282 | 32,5 | 117,5 |
| Cordial | Privacidade | 4849 | 30879 | 30,2 | 119,8 |
| Morar | Início | 7151 | 33181 | 32,4 | 117,6 |
| Morar | Alugar | 5169 | 31199 | 30,5 | 119,5 |
| Morar | Comprar | 5181 | 31211 | 30,5 | 119,5 |
| Morar | Locação 3455 | 5264 | 31294 | 30,6 | 119,4 |
| Morar | Venda 3454 | 5103 | 31133 | 30,4 | 119,6 |
| Morar | Bairros | 2926 | 28956 | 28,3 | 121,7 |
| Morar | Favoritos | 2998 | 104984 | 102,5 | 47,5 |
| Morar | Contato | 2916 | 28946 | 28,3 | 121,7 |
| Morar | Anuncie | 2917 | 28947 | 28,3 | 121,7 |
| Morar | Sobre | 2924 | 28954 | 28,3 | 121,7 |
| Morar | Financiamento | 2930 | 28960 | 28,3 | 121,7 |
| Morar | Correspondente | 2931 | 28961 | 28,3 | 121,7 |
| Morar | Notícias | 2928 | 28958 | 28,3 | 121,7 |
| Morar | Busca livre | 5153 | 31183 | 30,5 | 119,5 |
| Morar | Privacidade | 2929 | 28959 | 28,3 | 121,7 |

Dos 280 KiB da versão intermediária, a abertura passou para 22 KiB de arquivos JS próprios na capa e no catálogo, 96 KiB em Favoritos ou Minha seleção preenchidos e até 124 KiB em páginas com formulário. A estimativa com o inicializador de audiência, scripts e dados embutidos no HTML alcançou no máximo 135 KiB. O limite de 150 KiB vale para a abertura. No teste sem cache, após Mais filtros o acumulado chegou a 290 KiB e após abrir a galeria a 277 KiB. Menu, aproximação de semelhantes ou a revalidação das ofertas na janela de 45 s também podem carregar o aplicativo completo.

Em 3G, a mediana de prontidão da busca na Cordial caiu de 4.832 para 1.058 ms e na Morar de 4.673 para 977 ms. Nas 164 leituras da candidata, o maior LCP observado foi de 2.252 ms e o maior peso de mídia LCP foi de 86 KiB. A mediana de LCP em Comprar na Morar em 3G piorou de 1.552 para 2.192 ms. Com o catálogo visível mais cedo, a primeira foto de 86 KiB substituiu texto como maior elemento. O controle ficou disponível em 2.014 ms, ante 5.934 ms. A leitura de CLS arredondada a três casas ficou em zero na janela de ensaio. O resultado depende do imóvel e da rede.

[Core Web Vitals](https://web.dev/articles/vitals) usa dados de campo. Não há amostra p75 para comprovar LCP de 2,5 s, INP de 200 ms ou CLS de 0,1. Acompanhar separadamente por marca, página e categoria de dispositivo quando houver cobertura autorizada.

## Trabalho repetido e pedidos eliminados

| Inventário | Bairros | Antes ms | Com índice ms | Fator | Incluindo criação ms | Fator com criação | Diferença para 100× |
|---|---|---|---|---|---|---|---|
| Cordial | 73 | 0,5798 | 0,0131 | 44,3× | 0,1100 | 5,3× | 55,7× |
| Morar | 59 | 0,7007 | 0,0119 | 58,8× | 0,1379 | 5,1× | 41,2× |

Node 24, 11 blocos medidos após aquecimento, 50 repetições por bloco. Mediana por oito entradas sucessivas de “t” até “timbauva”. Comparamos normalização, filtragem e ordenação por caractere com o índice por inventário. O teste exige igualdade profunda das listas ordenadas. A referência da operação é a função anterior da Cordial aplicada aos dois conjuntos. A antiga página da Morar tinha atalhos. Não representa ganho global no site ou tempo humano. Não atingimos 100×.

| Caso | Antes | Depois | Pedidos eliminados |
|---|---|---|---|
| Quatro favoritos Morar, mesmos quatro links e ordem, sem trocar foto | 4 fichas completas | 1 lote de resumos | 3 |
| Audiência ociosa por 42,3 s após a primeira resposta | 2 consultas de acesso e 2 de relatório | 0 periódicas | 4 |
| Home com 5 destaques, limite por inspeção do carregador | até 5 consultas antecipadas de galeria | 0 antecipadas | até 5 no servidor |

Na Morar, a nova prateleira de locação acrescenta uma leitura de catálogo de aluguel. O limite de galerias é uma propriedade do código e não se soma à coluna de transferências do navegador.

## Gestão e audiência

Mesmo navegador, painel Vite de desenvolvimento, backend de QA isolado com PostgreSQL embarcado e a mesma base para as duas interfaces. Chrome desktop sem limitação artificial de rede, 1440 × 960. Contamos até o destaque da audiência estar disponível, sem incluir o tempo de um CRM real. A primeira entrada após login foi medida uma vez e os demais caminhos cinco vezes seguidas.

| Ação | n | Antes ms | Depois ms | Fator |
|---|---|---|---|---|
| Entrar → audiência | 1 | 789 | 819 | 0,96× |
| Reabrir Painel | 5 | 913 (908–994) | 922 (911–1001) | 0,99× |
| Semana → mês | 5 | 69 (65–98) | 68 (65–72) | 1,01× |
| Cordial → Morar | 5 | 82 (79–108) | 85 (82–93) | 0,96× |
| Retorno à Cordial | 5 | 53 (48–56) | 62 (52–68) | 0,85× |

A troca de marca permaneceu abaixo de 100 ms na mediana. Não há evidência de aceleração perceptível da abertura do painel. O ganho comprovado está nas leituras ociosas. Requisições superadas recebem sinal de cancelamento. A chave da consulta inclui a identidade autorizada, marca, período, deslocamento e visão. A tela atualiza sob demanda e ao retomar o foco com dados vencidos. Os controles de permissão continuam no servidor.
