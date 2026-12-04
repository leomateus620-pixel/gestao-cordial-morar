# Vistoria nº 6 — transcrição vazia (diagnóstico)

## Observado nos logs (04/12, 12:47–13:26 UTC)
- 39 chamadas `openai/gpt-transcribe` (`audio_transcriptions`), todas HTTP 200 / upstream 200, streaming, sem erro.
- Pedido: multipart com `file` `audio/wav`, `response_format=json`, `stream=true`, `languages=pt`.
- Resposta (amostra 01a24129-30a4-…, 13:05:51Z): SSE com eventos `transcript.text.delta` (campo `delta`), depois `transcript.text.done` (campo `text`, `usage.type=duration`, `languages:[{code:"pt"}]`) e `data: [DONE]`. O texto veio preenchido.
- Logs do servidor: sem linhas sobre transcrição; só erros genéricos de cliente desconectado (13:24–13:29).

## Conclusão
- O gateway transcreveu; o texto se perde no app. Os eventos e o `languages=pt` estão no formato esperado.

## Hipótese principal (a confirmar)
- `sseEvents` em `voice.server.ts` só separa eventos por `\n\n`. Se o corpo real usa `\r\n\r\n`, nenhum evento é lido, o texto fica vazio e a nota recebe "não foi possível entender o áudio".

## Próximos passos (após aprovação)
1. Teste com resposta simulada em `\r\n`, reproduzindo a falha.
2. Aceitar `\r\n` e `\n`, e ler o resto do buffer no fim do stream.
3. Registrar no log do servidor o tipo dos eventos e o tamanho do texto, sem o conteúdo.
4. Não reprocessar as 7 notas sem um pedido à parte.
