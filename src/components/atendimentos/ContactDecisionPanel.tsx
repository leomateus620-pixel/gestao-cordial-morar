import { ExternalLink, History, LoaderCircle, UserRoundCheck } from "lucide-react";
import { contactWhen } from "@/lib/attendances/contact";
import { pipelineStageLabel, type PipelineStage } from "@/types/atendimento";
import type { ContactDecision } from "./useContactDecision";

export function ContactDecisionPanel({
  state,
  onBroker,
  canManage,
  onClient,
  clientId,
}: {
  state: ContactDecision;
  onBroker: (id: string) => void;
  canManage: boolean;
  onClient: (id: string, name: string) => void;
  clientId: string;
}) {
  const { match, selected, issue } = state;
  const multiple = match?.kind === "review";
  const candidates = match?.candidates ?? [];
  const same = match?.kind === "match";
  return (
    <div data-contact-field="decision" className="contact-check" aria-live="polite" tabIndex={-1}>
      {issue && <p role="alert">{issue}</p>}
      {state.needsConfirmation && (
        <button type="button" onClick={state.confirmChange}>
          Conferi os dados e quero criar outro atendimento
        </button>
      )}
      {state.waiting ? (
        <span role="status">
          <LoaderCircle size={16} aria-hidden className="motion-safe:animate-spin" /> Conferindo a
          carteira…
        </span>
      ) : state.failed ? (
        <div role="alert">
          Não foi possível conferir o contato. Seus dados foram mantidos.
          <button type="button" onClick={state.retry}>
            Tentar novamente
          </button>
        </div>
      ) : match?.kind === "unavailable" ? (
        <p role="alert">
          Não foi possível validar o contato no seu escopo. Peça à secretaria para conferir os
          dados.
        </p>
      ) : null}
      {!!match?.clients.length && (
        <div className="contact-clients">
          <span>{clientId ? "Cadastro vinculado" : "Cadastro de cliente localizado"}</span>
          {match.clients
            .filter((c) => !clientId || clientId === c.id)
            .map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={clientId === c.id}
                onClick={() => onClient(clientId === c.id ? "" : c.id, c.name)}
              >
                {clientId === c.id ? "Remover seleção" : "Usar cadastro"} · {c.name}
              </button>
            ))}
        </div>
      )}
      {match?.kind === "identity" && (
        <p>
          Selecione o cadastro correto para continuar. Se os dados não forem desta pessoa, revise o
          telefone e o e-mail.
        </p>
      )}
      {candidates.length > 0 && (
        <section aria-label="Conferência de atendimento" data-review={!same}>
          <h3>
            <UserRoundCheck size={18} aria-hidden />
            {multiple
              ? "Confira a identidade"
              : match?.kind === "closed"
                ? "Atendimento encerrado"
                : "Já existe um atendimento"}
          </h3>
          {multiple && (
            <p>
              Os dados não identificam uma única negociação com segurança. Confira o cliente antes
              de escolher.
            </p>
          )}
          {candidates.map((c) => {
            const active = selected?.id === c.id;
            return (
              <div key={c.id} className="contact-option" data-active={active}>
                <strong>{c.name}</strong>
                <p>
                  {c.broker || "Sem responsável"} · {pipelineStageLabel(c.stage as PipelineStage)} ·{" "}
                  {c.purpose === "aluguel"
                    ? "Aluguel"
                    : c.purpose === "compra"
                      ? "Compra"
                      : "Compra e aluguel"}
                </p>
                {c.lastContact ? (
                  <p>
                    <History size={15} aria-hidden />
                    Último contato em {contactWhen(c.lastContact)} · Brasília
                  </p>
                ) : (
                  <p>Sem novos contatos registrados desde a entrada.</p>
                )}
                {c.closed && <p>Encerrado. Registrar no histórico preserva o encerramento.</p>}
                {c.legacy && (
                  <p>
                    Apenas parte do telefone coincide. Verifique o DDD. Essa pista não permite
                    registrar no card.
                  </p>
                )}
                {!c.sameBroker && !c.legacy && (
                  <p>
                    {c.brokerId && c.brokerId !== "a_definir"
                      ? "Para continuar aqui, mantenha o responsável atual."
                      : "É preciso atribuir um responsável no atendimento."}{" "}
                    {canManage
                      ? "Para transferir, use Atribuir corretor no detalhe."
                      : "Para transferir, fale com a secretaria."}
                  </p>
                )}
                <div>
                  <a href={`/atendimentos?id=${c.id}`} target="_blank" rel="noopener noreferrer">
                    Ver atendimento <ExternalLink size={14} aria-hidden />
                  </a>
                  {!c.sameBroker && !c.legacy && c.brokerId && c.brokerId !== "a_definir" && (
                    <button type="button" onClick={() => onBroker(c.brokerId!)}>
                      Usar responsável atual
                    </button>
                  )}
                  {!same && c.canRegister && (
                    <button
                      type="button"
                      aria-pressed={active && selected?.intent === "register"}
                      onClick={() => state.select(c.id, "register")}
                    >
                      {c.closed ? "Registrar no histórico" : "Confirmar este atendimento"}
                    </button>
                  )}
                  {c.canStart && (
                    <button
                      type="button"
                      aria-pressed={active && selected?.intent === "new_deal"}
                      onClick={() => state.select(c.id, "new_deal")}
                    >
                      Iniciar novo atendimento
                    </button>
                  )}
                  {c.canDistinguish && (
                    <button
                      type="button"
                      aria-pressed={active && selected?.intent === "distinct"}
                      onClick={() => state.select(c.id, "distinct")}
                    >
                      É outra pessoa
                    </button>
                  )}
                </div>
              </div>
            );
          })}
          {selected && selected.intent !== "register" && (
            <label>
              Justificativa
              <input
                data-contact-field="reason"
                value={state.reason}
                onChange={(e) => state.setReason(e.currentTarget.value)}
                maxLength={240}
                placeholder="Por que iniciar outro atendimento?"
              />
            </label>
          )}
          {state.register && <p>A etapa, a origem inicial e a agenda serão preservadas.</p>}
        </section>
      )}
    </div>
  );
}
