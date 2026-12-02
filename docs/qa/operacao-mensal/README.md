# Operação no Gestão Cordial

Referência anterior em produção: `9a07b789bbad4b49752b59cff55b87a0b6d75ed5`. Os recortes anteriores mostram a aplicação autenticada em cordialgestao.com. Os recortes novos foram feitos com os componentes da aplicação e transportes isolados. Os exemplos de atendimento e contrato das imagens existem apenas no teste.

| Tela | Antes | Alteração e verificação |
| --- | --- | --- |
| Atendimentos | O seletor consultava a lista do estado local. O atendimento guardava o principal. | A busca lê o catálogo autorizado da imobiliária. A bandeja apresenta até cinco imóveis na mesma modalidade. O teste em Chromium cria um atendimento, troca o principal durante uma busca, cancela a substituição, salva duas opções, reabre e remove uma. O banco isolado testa a transação, conflitos de edição, corretor, marcas, perfis restritos, indisponibilidade e exclusão física. [Desktop](crm-1366.png) · [Celular](crm-390.png) |
| Painel e Agenda | Em **Seu dia → Compromissos**, um link HTML abria um documento novo. Em desktop e celular, o carregamento da autenticação voltava à tela. Os outros caminhos da Agenda preservavam o documento e a sidebar. | Link do roteador, agenda de hoje antes das análises e atalhos por permissão. O teste acompanha o mesmo documento e o mesmo nó da sidebar entre compromissos, fotos e histórico. A URL conserva filtros aplicáveis e a consulta dos resultados usa a sessão, imobiliária e tipo de agenda. |
| Agenda e Agenda de Fotos | A faixa global e o cabeçalho da agenda disputavam espaço. | Cabeçalho próprio com menu móvel, imobiliária, ação principal e troca de agenda. Testes de filtros, navegação, perfil restrito e erro. Criação, edição e exclusão de compromisso e sessão exercitadas com transporte em memória. [Agenda antes](agenda-antes-celular.jpg) · [depois](agenda-depois-celular.jpg). [Fotos antes](fotos-antes-celular.jpg) · [depois](fotos-depois-celular.jpg). |
| Audiência | A troca de período ocupava três botões e a leitura começava pelo ranking de cliques. | Seletor de período acessível, marca identificada por texto e ranking de fichas quando há visualizações. Testes em Chromium e WebKit conferem marca única, troca de marca e período, falha, dados ausentes e acesso por teclado ou toque. [Audiência](audiencia-desktop.jpg) |
| Assistente | O feedback de processamento diferia entre o painel flutuante e a área de conversa. | Estado textual durante a requisição e durante o recebimento da resposta, falha visível e confirmações preservadas. Validação do fluxo e da interface com movimento reduzido. [Espera por resposta](assistente-processando.jpg) |
| Realce | A prévia dependia de arrastar o divisor. | Mesma área de imagem para as duas versões, cursor por teclado, rótulos, alternância de imagem e nova tentativa de leitura. O navegador exercitou o divisor, o limite de 100%, os modos individuais e a recuperação de falha. [Comparador](realce-celular.jpg) |
| Aluguéis | Cabeçalho de 177 px em desktop e 254 px no celular. No celular de 390 px, a competência aparecia a 775 px do topo. | O cabeçalho do módulo passou para 66 px. O calendário mostra o ano e marca o mês em uma grade de doze posições. O acento acompanha a imobiliária e o ícone de pendências acompanha a consulta. O navegador verificou mudança de ano, troca rápida, histórico, lista filtrada, abertura de detalhes e documentos, rascunho, secretaria sem indicadores financeiros e bloqueio de corretor. |

## Aluguéis

| | Antes | Depois |
| --- | --- | --- |
| Desktop | ![Cabeçalho anterior de Aluguéis](alugueis-antes-desktop.jpg) | ![Cabeçalho e competência em desktop](alugueis-depois-desktop.jpg) |
| Celular | ![Cabeçalho anterior de Aluguéis no celular](alugueis-antes-celular.jpg) | ![Cabeçalho e competência no celular](alugueis-depois-celular.jpg) |

![Competência da Morar no celular](competencia-morar-celular.jpg)

## Banco e entrega

A migração `0129_attendance_property_alternatives` está no journal Drizzle. Ela cria os vínculos por ID, mantém posição e histórico, e consulta os dados atuais com as políticas do usuário. A gravação do atendimento e das alternativas usa uma única transação. Nenhum atendimento antigo precisa ser convertido. A comprovação em produção exige conferir o hash do journal, o esquema e as RPCs pelo projeto Cordial Gestao e verificar o código servido no domínio oficial.

Os controles visuais usam componentes locais e CSS. A consulta às referências [Libraries.dev](https://libraries.dev/) e [código da coleção](https://github.com/Jakubantalik/Libraries.dev) resultou na escolha dos componentes já existentes. A alteração acrescenta zero dependências de execução.
