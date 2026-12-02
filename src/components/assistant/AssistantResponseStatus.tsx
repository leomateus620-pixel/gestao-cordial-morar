/** Mounted only while the current response is in flight. */
export function AssistantResponseStatus({ streaming }: { streaming: boolean }) {
  return (
    <span
      role="status"
      className="inline-flex items-center gap-2 py-1 text-xs font-medium text-muted-foreground"
    >
      <span aria-hidden="true" className="assistant-response-orb" />
      {streaming ? "Recebendo resposta…" : "Aguardando resposta…"}
    </span>
  );
}
