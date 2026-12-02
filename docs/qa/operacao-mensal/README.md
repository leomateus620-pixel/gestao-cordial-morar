# Operação no Gestão Cordial

Referência anterior em produção: `9a07b789bbad4b49752b59cff55b87a0b6d75ed5`. Os recortes anteriores de Painel, Agenda e Aluguéis mostram a aplicação autenticada em cordialgestao.com. A captura de áudio e câmera foi comparada nas duas versões em ambiente isolado. Os recortes novos foram feitos com os componentes da aplicação e transportes isolados. Os exemplos de atendimento e contrato das imagens existem apenas no teste.

| Tela | Antes | Alteração e verificação |
| --- | --- | --- |
| Atendimentos | O seletor consultava a lista do estado local. O atendimento guardava o principal. | A busca lê o catálogo autorizado da imobiliária. A bandeja apresenta até cinco imóveis na mesma modalidade. O teste em Chromium cria um atendimento, troca o principal durante uma busca, cancela a substituição, salva duas opções, reabre e remove uma. O banco isolado testa a transação, conflitos de edição, corretor, marcas, perfis restritos, indisponibilidade e exclusão física. [Desktop](crm-1366.png) · [Celular](crm-390.png) |
| Painel e Agenda | Em **Seu dia → Compromissos**, um link HTML abria um documento novo. Em desktop e celular, o carregamento da autenticação voltava à tela. Os outros caminhos da Agenda preservavam o documento e a sidebar. | Link do roteador, agenda de hoje antes das análises e atalhos por permissão. O teste acompanha o mesmo documento e o mesmo nó da sidebar entre compromissos, fotos e histórico. A URL conserva filtros aplicáveis e a consulta dos resultados usa a sessão, imobiliária e tipo de agenda. |
| Agenda e Agenda de Fotos | A faixa global e o cabeçalho da agenda disputavam espaço. | Cabeçalho próprio com menu móvel, imobiliária, ação principal e troca de agenda. Testes de filtros, navegação, perfil restrito e erro. Criação, edição e exclusão de compromisso e sessão exercitadas com transporte em memória. [Agenda antes](agenda-antes-celular.jpg) · [depois](agenda-depois-celular.jpg). [Fotos antes](fotos-antes-celular.jpg) · [depois](fotos-depois-celular.jpg). |
| Audiência | A troca de período ocupava três botões e a leitura começava pelo ranking de cliques. | Seletor de período acessível, marca identificada por texto e ranking de fichas quando há visualizações. Testes em Chromium e WebKit conferem marca única, troca de marca e período, falha, dados ausentes e acesso por teclado ou toque. [Audiência](audiencia-desktop.jpg) |
| Assistente | O feedback de processamento diferia entre o painel flutuante e a área de conversa. | Estado textual durante a requisição e durante o recebimento da resposta, falha visível e confirmações preservadas. Validação do fluxo e da interface com movimento reduzido. [Espera por resposta](assistente-processando.jpg) |
| Realce | A prévia dependia de arrastar o divisor. | Mesma área de imagem para as duas versões, cursor por teclado, rótulos, alternância de imagem e nova tentativa de leitura. O navegador exercitou o divisor, o limite de 100%, os modos individuais e a recuperação de falha. [Comparador](realce-celular.jpg) |
| Aluguéis | Cabeçalho de 177 px em desktop e 254 px no celular. No celular de 390 px, a competência aparecia a 775 px do topo. | O cabeçalho do módulo passou para 66 px. O calendário mostra o ano e marca o mês em uma grade de doze posições. O acento acompanha a imobiliária e o ícone de pendências acompanha a consulta. O navegador verificou mudança de ano, troca rápida, histórico, lista filtrada, abertura de detalhes e documentos, rascunho, secretaria sem indicadores financeiros e bloqueio de corretor. |
| Termo de Vistoria | A tela repetia “Parar e salvar”. A câmera de um item usava o título e a quantidade de fotos do cômodo completo. | Uma barra informa o destino, permite gravar, fotografar, importar e escrever. O brilho responde ao nível da voz. Cada card distingue a cópia local, o envio, o processamento e a revisão. A câmera conta somente as fotos do destino escolhido. |

## Aluguéis

| | Antes | Depois |
| --- | --- | --- |
| Desktop | ![Cabeçalho anterior de Aluguéis](alugueis-antes-desktop.jpg) | ![Cabeçalho e competência em desktop](alugueis-depois-desktop.jpg) |
| Celular | ![Cabeçalho anterior de Aluguéis no celular](alugueis-antes-celular.jpg) | ![Cabeçalho e competência no celular](alugueis-depois-celular.jpg) |

![Competência da Morar no celular](competencia-morar-celular.jpg)

## Captura móvel da vistoria

| Situação | Antes | Depois |
| --- | --- | --- |
| Ações de campo | [Barra anterior](vistoria-captura-antes.jpg) | [Cordial em Chromium](vistoria-captura-depois-android.jpg) · [Morar em WebKit](vistoria-captura-depois-iphone.jpg) |
| Gravação | Dois controles de parada no mesmo cômodo | [Sinal em movimento](voz-reativa.gif) · [Cordial](vistoria-gravando-android.jpg) · [Morar](vistoria-gravando-iphone.jpg) |
| Foto do item | [Câmera anterior](vistoria-camera-antes.jpg) | [Câmera no item Piso](vistoria-camera-depois-android.jpg) · [Versão WebKit](vistoria-camera-depois-iphone.jpg) |
| Revisão | A escuta, a revisão e a aprovação já existiam em um fluxo compartilhado | [Relato aguardando revisão em Chromium](vistoria-revisao-android.jpg) · [WebKit](vistoria-revisao-iphone.jpg) |

Foram exercitados os termos de entrada e saída, com perfis móveis de Pixel e iPhone, nas interfaces reais do módulo. O áudio e o vídeo dos testes vêm de fontes sintéticas locais. O navegador produziu o WAV, gravou em IndexedDB, reproduziu a cópia local e retomou o envio após reconexão. A resposta controlada da transcrição percorreu falha, nova tentativa, revisão e aprovação explícita. A câmera do app capturou duas fotos consecutivas do mesmo item. Os seletores nativo e de galeria guardaram novas fotos para o cômodo, com origem e chave próprias. A recarga conservou a quantidade e os vínculos.

O ensaio alternou silêncio e sinal durante a mesma gravação, mediu a intensidade desenhada e confirmou um único pedido de microfone. Ao ativar movimento reduzido, o efeito saiu da tela e a gravação continuou. A biblioteca é Voice Glow 0.5.0, MIT, carregada durante a gravação por importação dinâmica. O componente recebe o nível medido pela cadeia Web Audio existente. O player e o cronômetro funcionam mesmo quando o efeito está indisponível. [Documentação oficial](https://libraries.dev/voice)

O WebKit do teste recusou salvar objetos Blob no IndexedDB. A fila tenta o registro no formato original e aceita bytes na mesma chave quando o navegador rejeita esse formato. A confirmação continua dependente da conclusão da transação. A perda de rede foi exercitada com o modo offline do Chromium e bloqueio de HTTP em WebKit, cujo modo offline de automação também bloqueia a leitura de arquivos locais. Os testes usaram perfis emulados. Microfone, câmera, seletor do sistema e interrupções de um aparelho físico seguem sem homologação presencial.

## Carga inicial

Soma em KiB gzip dos arquivos únicos que o HTML de cada rota solicita inicialmente por stylesheet ou modulepreload, no Worker local. A contagem exclui recursos acionados depois da abertura. Os resultados não representam o tempo de rede em um telefone.

| Rota | Antes | Depois |
| --- | ---: | ---: |
| Painel | 726,5 | 731,4 |
| Agenda | 551,8 | 553,4 |
| Agenda de Fotos | 545,9 | 548,0 |
| Atendimentos | 605,5 | 609,1 |
| Aluguéis | 796,6 | 800,7 |
| Realce | 536,1 | 538,2 |
| Assistente de Agenda | 526,1 | 527,7 |

## Banco e entrega

A migração `0129_attendance_property_alternatives` está no journal Drizzle. Ela cria os vínculos por ID, mantém posição e histórico, e consulta os dados atuais com as políticas do usuário. A gravação do atendimento e das alternativas usa uma única transação. Nenhum atendimento antigo precisa ser convertido. A comprovação em produção exige conferir o hash do journal, o esquema e as RPCs pelo projeto Cordial Gestao e verificar o código servido no domínio oficial.

CRM, Painel, agendas, Aluguéis, Assistente e Realce usam os componentes locais e CSS. A única dependência visual nova atende à gravação ativa da vistoria. [Código da coleção de referência](https://github.com/Jakubantalik/Libraries.dev)
