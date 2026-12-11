# Revisão da descrição pública no cadastro de imóveis

Em **Imóveis → Novo imóvel** e **Continuar cadastro**, a última etapa é **Revisar anúncio**. O corretor revisa o corpo da descrição, confere a prévia de cada marca e escolhe **Salvar rascunho** ou **Aprovar e encaminhar para publicação**. No celular, **Editor** e **Prévia** alternam sobre o mesmo texto. O cadastro sem destino continua disponível para o catálogo.

## Dados usados e geração

O modelo padrão usa tipo, operação, finalidade cadastrada, bairro, cidade, UF, dormitórios, suítes, banheiros, vagas, salas, áreas com seu tipo, modo e valor, mobiliário, financiamento positivo para venda, permuta, comodidades marcadas, pontos fortes públicos e os itens que permanecem. Valor sob consulta, áreas e contagens são formatados pelo Gestão. O convite, o valor e o aviso acompanham a prévia. O PDF fornecido orientou a estrutura editorial.

Ao **GPT‑6.2 Sol** vão a operação, o tipo reconhecido, as contagens, as áreas tipadas, o valor e seu modo, os códigos de comodidades e os indicadores de localização, diferenciais e itens que permanecem. Textos digitados, nomes, contatos, endereço completo, arquivos e notas internas ficam no Gestão. A resposta estruturada seleciona uma abertura e até três destaques de uma lista de fatos permitidos. O Gestão compõe as frases com os valores cadastrados.

O AI Gateway do workspace Leonardo’s Lovable lista GPT‑6.2 Sol. A rota usa o endpoint Responses do Lovable, a credencial de servidor `LOVABLE_API_KEY` do projeto e o identificador padrão `openai/gpt-6.2-sol` seguindo o namespace utilizado pelo repositório. `IMOVEIS_ANUNCIO_MODELO` permite selecionar o identificador ou snapshot da mesma família. O identificador da API OpenAI é `gpt-6.2-sol`. [Catálogo do Lovable](https://lovable.dev/dashboard?connectors=&subtab=discovery-entry&connector=ai_gateway&entry=openai) · [Documentação da OpenAI](https://developers.openai.com/api/docs/models/gpt-6.2-sol)

A sugestão começa em segundo plano após os campos públicos estabilizarem. A aba reaproveita a sugestão dos mesmos fatos. Há timeout de 9 segundos, até 384 tokens de saída e tetos de 20 tentativas por usuário e 200 por projeto por dia, registrados no banco. Erro, recusa, cota ou configuração pendente mantêm o **Modelo padrão** editável. Uma nova sugestão é exibida como alternativa para o corretor aceitar.

## Aprovação e canais

A migração Drizzle `0152_property_registration_ad` vincula o rascunho privado ao imóvel existente. A aprovação registra usuário, horário, destinos, texto canônico e fatos revistos. A versão privada e a revisão do imóvel são conferidas sob trava no banco antes de gravar, encaminhar ou concluir. O histórico normal do imóvel continua a registrar alterações no campo canônico `descricao_imovel`. Salvar rascunho escreve somente o conteúdo privado da revisão.

- **Cordial e Morar** usam o mesmo corpo e um convite por marca. A prévia passa pela mesma projeção da descrição usada pelo site, inclusive a política de endereço oculto. A intenção usa as RPCs existentes da marca. A elegibilidade e a preparação da galeria continuam a determinar a exibição.
- **ImobiBrasil**, quando habilitada, recebe a descrição e os pontos fortes em campos separados com quebras `<br />`. Os contadores medem o texto serializado em UTF-8. Acima de 1.500 bytes em qualquer campo, a revisão mostra o conteúdo serializado para ajuste e bloqueia o envio. O aviso, o preço e os pontos fortes permanecem inteiros. O worker lê os bytes aprovados para aquela revisão.
- Um pedido de publicação e seu aceite por destino são gravados juntos. **Retomar envio pendente** reaproveita a aprovação vigente e pula os destinos aceitos. Na ImobiBrasil, uma falha terminal recuperável reabre só o job daquela revisão e daquele destino. Conflitos de código continuam terminais.

**Texto aprovado** é a decisão registrada no Gestão. **Envio aceito** confirma a intenção no banco ou na fila, conforme o canal. **Anúncio visível** exige conferir o detalhe pelo domínio público da marca.

## Verificações e pendências

- Chrome em desktop e a 390 × 844, com a rota real e transporte isolado. Exercitados apartamento de Santa Rosa com três dormitórios, uma suíte, 140 m² privativos e R$ 795.000,00, aviso de dormitórios com retorno ao campo, Cordial, Morar e ambas, edição preservada ao voltar e recarregar, queda da IA, preço sob consulta, mudança após aprovação, endereço oculto e retomada após falha em uma marca.
- Banco PostgreSQL isolado via PGlite. Conferidos rascunho privado, concorrência, revisões, correspondência entre prévia e projeções públicas, destinos, retirada de destino removido e retomada do job ImobiBrasil sem duplicação. Validado o bloqueio de 3.321 bytes no navegador e o envio liberado após ajuste a 237 bytes. Os testes verificam também locação, área útil, texto estruturado do Sol e queda do gateway.
- O catálogo do Lovable confirma o modelo. A chamada autenticada do servidor foi exercitada com resposta simulada. O teste do gateway com a credencial do projeto depende da implantação da branch.
- A ImobiBrasil continua desligada no código de produção. A publicação real e a conferência do anúncio nos domínios dependem da implantação e de um cadastro real identificado e autorizado para o teste.
