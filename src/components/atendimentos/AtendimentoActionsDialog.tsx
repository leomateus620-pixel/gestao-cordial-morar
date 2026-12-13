import { isAtendimentoOverdue } from "@/services/atendimentos";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { brokerCanServeAgency, type ScopedBrokerOption } from "@/lib/attendances/broker-scope";
import { useSession } from "@/lib/auth-mock";
import {
  atendimentoProximoPassoOptions,
  type Atendimento,
  type ProximoPassoAtendimento,
} from "@/types/atendimento";

export type AtendimentoActionKind =
  | "vincular-corretor"
  | "criar-visita"
  | "criar-retorno"
  | "registrar-historico"
  | "motivo-perda";

export type AtendimentoActionPayload =
  | { kind: "vincular-corretor"; corretorId: string; corretorNome: string }
  | {
      kind: "criar-visita";
      data: string;
      hora: string;
      duracaoMin: number;
      local: string;
      observacoes: string;
    }
  | {
      kind: "criar-retorno";
      data: string;
      hora: string;
      proximoPasso: ProximoPassoAtendimento;
    }
  | { kind: "registrar-historico"; texto: string }
  | { kind: "motivo-perda"; motivoPerda: string };

const motivosComuns = [
  "Sem retorno do cliente",
  "Comprou com outra imobiliária",
  "Fora do orçamento",
  "Mudou de ideia / desistiu",
  "Sem imóvel compatível",
  "Outro",
];

const inputClass =
  "min-h-11 min-w-0 w-full rounded-xl border border-input bg-card px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20";

export function AtendimentoActionsDialog({
  kind,
  atendimento,
  open,
  onOpenChange,
  onSubmit,
  brokerOptions = [],
}: {
  kind: AtendimentoActionKind | null;
  atendimento: Atendimento;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (payload: AtendimentoActionPayload) => Promise<void> | void;
  brokerOptions?: ScopedBrokerOption[];
}) {
  const busy = useRef(false);
  const focus = useRef<HTMLElement[]>([]);
  if (!kind) return null;
  return (
    <Dialog
      open={open}
      onOpenChange={(value) => {
        if (!busy.current) onOpenChange(value);
      }}
    >
      <DialogContent
        className="attendance-workspace att-dialog w-[calc(100%-2rem)] max-w-md shadow-xl"
        onOpenAutoFocus={() => {
          const origin = document.activeElement;
          const record = document.getElementById("atendimento-open-" + atendimento.id);
          const column = record?.closest(".att-stack, tbody, .att-expanded") ?? document;
          const options = Array.from(
            column.querySelectorAll<HTMLElement>('[id^="atendimento-open-"]'),
          ).filter((e) => e.offsetWidth);
          const index = record ? options.indexOf(record) : -1;
          focus.current = [
            ...(origin instanceof HTMLElement && origin !== document.body ? [origin] : []),
            ...options.slice(Math.max(0, index)),
            ...options.slice(0, Math.max(0, index)).reverse(),
          ];
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          // The edited card can legitimately leave the overdue filter.
          const next =
            focus.current.find(
              (el) => el.isConnected && el.offsetWidth && !el.matches(":disabled"),
            ) ??
            document.getElementById("atendimento-stage-title") ??
            document.querySelector<HTMLElement>(".att-overdue") ??
            document.getElementById("attendance-page-title");
          next?.focus({ preventScroll: true });
          if (next && !next.closest("[role=dialog]")) {
            const box = next.getBoundingClientRect();
            if (box.top < 0 || box.bottom > innerHeight - 64)
              next.scrollIntoView({ block: "nearest" });
          }
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-base font-semibold tracking-tight">
            {titleFor(kind)}
          </DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            {descriptionFor(kind, atendimento.clienteNome)}
          </DialogDescription>
        </DialogHeader>
        <AtendimentoActionForm
          kind={kind}
          atendimento={atendimento}
          brokerOptions={brokerOptions}
          onSubmit={async (payload) => {
            busy.current = true;
            try {
              await onSubmit(payload);
              onOpenChange(false);
            } finally {
              busy.current = false;
            }
          }}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  );
}

function titleFor(kind: AtendimentoActionKind) {
  switch (kind) {
    case "vincular-corretor":
      return "Vincular corretor";
    case "criar-visita":
      return "Criar visita";
    case "criar-retorno":
      return "Criar tarefa de retorno";
    case "registrar-historico":
      return "Registrar histórico";
    case "motivo-perda":
      return "Marcar motivo de perda";
  }
}

function descriptionFor(kind: AtendimentoActionKind, nome: string) {
  switch (kind) {
    case "vincular-corretor":
      return `Defina quem assume o atendimento de ${nome}.`;
    case "criar-visita":
      return `Cria um compromisso na agenda vinculado a este atendimento.`;
    case "criar-retorno":
      return `${nome} · O atendimento ficará em Aguardando retorno.`;
    case "registrar-historico":
      return `A anotação fica no histórico do atendimento de ${nome}.`;
    case "motivo-perda":
      return `Marca o atendimento como perdido e registra o motivo.`;
  }
}

export function AtendimentoActionForm({
  kind,
  atendimento,
  onSubmit,
  onCancel,
  brokerOptions = [],
  submitLabel = "Confirmar",
}: {
  kind: AtendimentoActionKind;
  atendimento: Atendimento;
  onSubmit: (payload: AtendimentoActionPayload) => Promise<void>;
  onCancel: () => void;
  brokerOptions?: ScopedBrokerOption[];
  submitLabel?: string;
}) {
  // Local state per-kind
  const currentUser = useSession();
  const [corretorId, setCorretorId] = useState(
    atendimento.corretorId && atendimento.corretorId !== "a_definir" ? atendimento.corretorId : "",
  );
  const renew = kind === "criar-retorno" && isAtendimentoOverdue(atendimento);
  const [data, setData] = useState(
    renew ? "" : toDateInput(atendimento.proximoRetorno) || todayInput(),
  );
  const [hora, setHora] = useState(
    renew ? "09:00" : toTimeInput(atendimento.proximoRetorno) || "09:00",
  );
  const [duracaoMin, setDuracaoMin] = useState("60");
  const [local, setLocal] = useState(atendimento.bairroInteresse ?? "");
  const [observacoes, setObservacoes] = useState("");
  const [proximoPasso, setProximoPasso] = useState<ProximoPassoAtendimento>(
    atendimento.proximoPasso ?? "ligar_cliente",
  );
  const [texto, setTexto] = useState("");
  const [motivoPreset, setMotivoPreset] = useState(motivosComuns[0]);
  const [motivoLivre, setMotivoLivre] = useState("");
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState<string | null>(null);
  const eligibleBrokers = brokerOptions.filter((broker) =>
    brokerCanServeAgency(broker, atendimento.imobiliaria),
  );
  const hiddenBrokersCount = brokerOptions.length - eligibleBrokers.length;
  const sortedBrokerOptions = [...eligibleBrokers]
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"))
    .map((broker) => ({
      id: broker.id,
      label: currentUser?.id === broker.id ? `${broker.nome} (você)` : broker.nome,
      nome: broker.nome,
    }));

  useEffect(() => {
    setError(null);
  }, [kind]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (submitting.current) return;
    setError(null);
    submitting.current = true;
    try {
      setSaving(true);
      if (kind === "vincular-corretor") {
        if (!corretorId) throw new Error("Selecione um corretor.");
        const option = sortedBrokerOptions.find((o) => o.id === corretorId);
        await onSubmit({
          kind,
          corretorId,
          corretorNome: option?.nome ?? corretorId,
        });
      } else if (kind === "criar-visita") {
        if (!data) throw new Error("Informe a data.");
        if (!hora) throw new Error("Informe o horário.");
        const d = Number(duracaoMin);
        if (!Number.isFinite(d) || d <= 0) throw new Error("Duração inválida.");
        await onSubmit({ kind, data, hora, duracaoMin: d, local, observacoes });
      } else if (kind === "criar-retorno") {
        if (!data) throw new Error("Informe a data.");
        await onSubmit({ kind, data, hora: hora || "09:00", proximoPasso });
      } else if (kind === "registrar-historico") {
        if (!texto.trim()) throw new Error("Escreva a anotação.");
        await onSubmit({ kind, texto: texto.trim() });
      } else if (kind === "motivo-perda") {
        const motivo = motivoPreset === "Outro" ? motivoLivre.trim() : motivoPreset;
        if (!motivo) throw new Error("Informe o motivo.");
        await onSubmit({ kind, motivoPerda: motivo });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Erro ao salvar.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      {kind === "vincular-corretor" && (
        <Field label="Corretor">
          <select
            value={corretorId}
            onChange={(e) => setCorretorId(e.target.value)}
            className={inputClass}
          >
            <option value="">Selecione...</option>
            {sortedBrokerOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
          {hiddenBrokersCount > 0 && (
            <p className="mt-1 text-[11px] text-muted-foreground">
              {hiddenBrokersCount === 1
                ? "1 corretor não atende esta imobiliária e ficou fora da lista."
                : `${hiddenBrokersCount} corretores não atendem esta imobiliária e ficaram fora da lista.`}
            </p>
          )}
        </Field>
      )}

      {kind === "criar-visita" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Data">
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Horário">
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
          </div>
          <Field label="Duração (min)">
            <input
              type="number"
              min={15}
              step={15}
              value={duracaoMin}
              onChange={(e) => setDuracaoMin(e.target.value)}
              className={inputClass}
            />
          </Field>
          <Field label="Local">
            <input
              value={local}
              onChange={(e) => setLocal(e.target.value)}
              placeholder="Endereço ou ponto de encontro"
              className={inputClass}
            />
          </Field>
          <Field label="Observações">
            <textarea
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={2}
              className={cn(inputClass, "min-h-16 resize-none")}
            />
          </Field>
        </>
      )}

      {kind === "criar-retorno" && (
        <>
          {renew && (
            <p className="text-[13px] leading-5 text-muted-foreground">
              O retorno venceu em{" "}
              {new Date(atendimento.proximoRetorno!).toLocaleString("pt-BR", {
                dateStyle: "short",
                timeStyle: "short",
              })}
              . Escolha uma nova data.
            </p>
          )}
          <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
            <Field label="Data do retorno">
              <input
                type="date"
                value={data}
                onChange={(e) => setData(e.target.value)}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Horário (opcional)">
              <input
                type="time"
                value={hora}
                onChange={(e) => setHora(e.target.value)}
                className={inputClass}
              />
            </Field>
          </div>
          <Field label="Próximo passo">
            <select
              value={proximoPasso}
              onChange={(e) => setProximoPasso(e.target.value as ProximoPassoAtendimento)}
              className={inputClass}
            >
              {atendimentoProximoPassoOptions.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}

      {kind === "registrar-historico" && (
        <Field label="Anotação">
          <textarea
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            rows={4}
            placeholder="Ex.: Cliente pediu para retornar na sexta após as 14h."
            className={cn(inputClass, "min-h-24 resize-none")}
            required
          />
        </Field>
      )}

      {kind === "motivo-perda" && (
        <>
          <Field label="Motivo">
            <select
              value={motivoPreset}
              onChange={(e) => setMotivoPreset(e.target.value)}
              className={inputClass}
            >
              {motivosComuns.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </Field>
          {motivoPreset === "Outro" && (
            <Field label="Descreva o motivo">
              <textarea
                value={motivoLivre}
                onChange={(e) => setMotivoLivre(e.target.value)}
                rows={2}
                className={cn(inputClass, "min-h-16 resize-none")}
                required
              />
            </Field>
          )}
        </>
      )}

      {error && (
        <p role="alert" className="rounded-xl bg-destructive/8 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <DialogFooter className="gap-2 pt-2 sm:gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="min-h-11 rounded-xl border px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-muted disabled:opacity-60"
        >
          Cancelar
        </button>
        <button
          type="submit"
          disabled={saving}
          className="min-h-11 rounded-xl bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition hover:bg-primary/90 disabled:opacity-60"
        >
          {saving ? "Salvando..." : submitLabel}
        </button>
      </DialogFooter>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0 space-y-1">
      <span className="text-sm font-semibold text-foreground">{label}</span>
      {children}
    </label>
  );
}

function todayInput() {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toDateInput(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function toTimeInput(iso?: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}
