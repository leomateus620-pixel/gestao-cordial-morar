# Liberar emissão de vistorias de saída e de entrada comercial

## Situação confirmada
Desde a mudança do termo institucional, toda vistoria de saída e toda vistoria de entrada comercial (Aluguéis e Vistoria inteligente) mostra a pendência "Redação institucional pendente de aprovação", e o botão de concluir fica travado. O bloqueio foi proposital: só os modelos de entrada residencial foram fornecidos.

## Proposta
1. Saída e entrada comercial voltam a ser emitidas usando o modelo de laudo anterior (o mesmo que funcionava antes do termo institucional), sem a redação jurídica nova.
2. A revisão passa a mostrar só um aviso informativo (não bloqueante): "Termo institucional ainda não aprovado para esta combinação; será emitido no modelo de laudo padrão."
3. Entrada residencial continua usando o termo institucional novo, sem mudança.
4. Quando os modelos de saída/comercial forem enviados, cada combinação passa ao termo novo.

## Detalhes técnicos
- `src/lib/vistoria/term.ts`: mover a mensagem de `issues` para um novo campo `notices`; expor `hasInstitutionalTerm(brand, kind, purpose)`.
- `src/lib/vistoria/pdf-model.ts`: quando não houver termo institucional, montar o modelo de laudo anterior em vez de rejeitar.
- `src/components/vistoria/inspection-review.tsx`: botão depende só de `issues`; `notices` exibidos como aviso.
- Testes: atualizar `tests/rentals/inspection-term.test.ts` (saída e comercial geram PDF; residencial inalterada).
- Sem migração e sem alterar vistorias reais.
