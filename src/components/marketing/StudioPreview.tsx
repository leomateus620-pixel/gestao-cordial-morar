import { useState, type ReactNode } from "react";
import { Check, Eye, FilePenLine, Image as ImageIcon, ImageOff, Search, X } from "lucide-react";
import { formatDraftDate } from "@/lib/marketing/studio-model";

export function DraftButton({
  name,
  date,
  status,
  step,
  agency,
  onOpen,
  disabled,
}: {
  name?: string;
  date: string;
  status: string;
  step?: string;
  agency: string;
  onOpen: (trigger: HTMLElement) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      className="studio-draft"
      disabled={disabled}
      onClick={(e) => onOpen(e.currentTarget)}
    >
      <FilePenLine size={19} />
      <span>
        <strong>{name || "Rascunho sem título"}</strong>
        <small>
          {agency} · {status}
          {step && " · " + step}
        </small>
      </span>
      <time dateTime={date} title="Horário de Brasília">
        {formatDraftDate(date)}
      </time>
    </button>
  );
}

export function PreviewSwitch({
  preview,
  onChange,
}: {
  preview: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="studio-switch"
      aria-pressed={preview}
      onClick={() => onChange(!preview)}
    >
      {preview ? <X size={16} /> : <Eye size={16} />} {preview ? "Voltar à edição" : "Ver prévia"}
    </button>
  );
}

function Decoded({ url, alt, thumb }: { url: string; alt: string; thumb: boolean }) {
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  if (state === "error")
    return (
      <span className="studio-empty-media">
        <ImageOff size={22} />
        {!thumb && "Imagem indisponível"}
      </span>
    );
  return (
    <img
      className="studio-image"
      alt={alt}
      src={url}
      referrerPolicy="no-referrer"
      loading={thumb ? "lazy" : "eager"}
      decoding="async"
      data-state={state}
      onError={() => setState("error")}
      onLoad={(e) => {
        const image = e.currentTarget;
        if (thumb || !image.decode) {
          setState("ready");
          return;
        }
        void image.decode().then(
          () => setState("ready"),
          () => setState(image.naturalWidth ? "ready" : "error"),
        );
      }}
    />
  );
}
export function StudioImage({
  url,
  alt,
  thumb = false,
  empty,
}: {
  url?: string | null;
  alt: string;
  thumb?: boolean;
  empty?: ReactNode;
}) {
  return url ? (
    <Decoded key={url} url={url} alt={alt} thumb={thumb} />
  ) : (
    <span className="studio-empty-media">
      <ImageIcon size={thumb ? 20 : 30} />
      {!thumb && (empty ?? "Escolha uma imagem")}
    </span>
  );
}
type Asset = { id: string; name: string; url?: string | null };
export function AssetGallery({
  assets,
  selected,
  onPick,
  error,
  name = "creative.imageHash",
  unavailable,
  loading,
}: {
  assets: Asset[];
  selected?: string;
  onPick: (id: string) => void;
  error?: string;
  name?: string;
  unavailable?: string;
  loading?: boolean;
}) {
  const [search, setSearch] = useState("");
  const normalize = (text: string) =>
    text
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLocaleLowerCase("pt-BR");
  const matches = assets.filter((a) => normalize(a.name).includes(normalize(search.trim())));
  return (
    <div className="studio-assets" tabIndex={-1} data-field={name}>
      {assets.length > 0 && (
        <label>
          <Search size={16} />
          <input
            type="search"
            name={name}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Buscar imagens da conta"
            placeholder="Buscar imagens da conta"
            className="studio-input"
          />
        </label>
      )}
      {loading ? (
        <p role="status">Consultando a biblioteca…</p>
      ) : unavailable ? (
        <p>{unavailable}</p>
      ) : matches.length > 0 ? (
        <ul aria-label="Imagens da conta">
          {matches.map((a) => (
            <li key={a.id}>
              <button
                type="button"
                aria-pressed={selected === a.id}
                onClick={() => onPick(a.id)}
                title={a.name}
              >
                <span>
                  <StudioImage url={a.url} alt="" thumb />
                  {a.id === selected && <Check size={20} />}
                </span>
                <span>{a.name}</span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p role="status">
          {assets.length
            ? "Nenhum resultado. Altere a busca."
            : "Nenhuma imagem disponível nesta conta."}
        </p>
      )}
      {error && <p className="studio-error">{error}</p>}
    </div>
  );
}
export function BudgetSummary({
  estimate,
}: {
  estimate: { label: string; value: string; calculation: string } | null;
}) {
  return (
    estimate && (
      <div className="studio-estimate">
        <span>{estimate.label}</span>
        <strong>{estimate.value}</strong>
        <small>{estimate.calculation}</small>
      </div>
    )
  );
}
export function StudioPreview({ children }: { children: ReactNode }) {
  return (
    <aside className="studio-summary" tabIndex={-1} aria-label="Prévia e resumo">
      {children}
    </aside>
  );
}
export function StudioIssues({
  issues,
  onSelect,
}: {
  issues: { message: string }[];
  onSelect: (index: number) => void;
}) {
  if (!issues.length) return null;
  return (
    <section className="studio-issues" tabIndex={-1} data-validation-errors>
      <h3>
        {issues.length === 1 ? "1 ajuste para enviar" : issues.length + " ajustes para enviar"}
      </h3>
      <ul>
        {issues.map(({ message }, index) => (
          <li key={index}>
            <button type="button" onClick={() => onSelect(index)}>
              {message}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
