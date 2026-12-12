import { useEffect, useId, useRef, useState } from "react";
import {
  readContactDraft,
  saveContactDraft,
  clearContactDraft,
  contactDraftKey,
  initialContactValues,
  readInitialVisit,
} from "@/lib/cordial-site/contact-draft";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import {
  leadSchema,
  visitDays,
  visitShifts,
  type PublicProperty,
  type SiteLead,
} from "@/lib/cordial-site/contract";
import { sitePath } from "@/lib/cordial-site/site-path";
import { externalSitePath } from "@/lib/cordial-site/routing";
import { getSiteBrand } from "@/lib/cordial-site/brand";
import { useSite, useSiteBrand } from "@/lib/cordial-site/context";
import { trackSiteEvent } from "@/lib/cordial-site/experience";
import { acceptLeadResponse } from "@/lib/cordial-site/lead-receipt";
import { prepareAudienceForm } from "@/lib/site-audience/client";
export function ContactForm({
  kind = "contato",
  property,
  visit = false,
}: {
  kind?: SiteLead["kind"];
  property?: PublicProperty;
  visit?: boolean;
}) {
  const { settings } = useSite();
  const brand = useSiteBrand();
  const id = useId();
  const enabled = Boolean(settings.privacy?.trim());
  return (
    <div
      data-contact-root={kind}
      data-contact-id={id}
      data-privacy-ready={enabled ? "true" : "false"}
      style={{ display: "contents" }}
    >
      <ContactFields {...{ brand, kind, visit, property, id, enabled }} />
    </div>
  );
}

export type ContactListing = Pick<PublicProperty, "id" | "reference" | "operation">;
export function ContactFields({
  brand,
  kind,
  visit = false,
  property,
  id,
  enabled,
  earlyVisit = false,
}: {
  brand: ReturnType<typeof useSiteBrand>;
  kind: SiteLead["kind"];
  visit?: boolean;
  property?: ContactListing;
  id: string;
  enabled: boolean;
  earlyVisit?: boolean;
}) {
  const config = getSiteBrand(brand);
  const sending = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const draftKey = contactDraftKey(visit ? "visita" : kind, property?.id, brand);
  // During a cold start the native visit dialog accepts typing ahead of React.
  // Read the live controls before enabling submission or autosaving.
  const [requestId, setRequestId] = useState("");
  const reference = visit ? undefined : property?.reference;
  const [values, setValues] = useState(() => initialContactValues(reference));
  const [readyKey, setReadyKey] = useState<string | null>(null);
  const ready = readyKey === draftKey && !!requestId;
  const visibleValues = ready ? values : initialContactValues(reference);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    const saved = readContactDraft(draftKey);
    setRequestId(saved?.requestId ?? crypto.randomUUID());
    setValues(
      earlyVisit && form.current
        ? readInitialVisit(form.current)
        : (saved?.values ?? initialContactValues(reference)),
    );
    setReadyKey(draftKey);
    setDone(false);
    setFailure("");
    setErrors({});
  }, [draftKey, earlyVisit, reference]);
  useEffect(() => {
    if (ready && !done) saveContactDraft(draftKey, { requestId, values });
  }, [draftKey, requestId, values, done, ready]);
  const field = (
    key: "name" | "phone" | "email" | "city" | "propertyType",
    label: string,
    type = "text",
    required = true,
  ) => (
    <label className="cs-field" htmlFor={`${id}-${key}`}>
      <span>
        {label}
        {!required ? " (opcional)" : ""}
      </span>
      <input
        id={`${id}-${key}`}
        data-visit-field={earlyVisit ? key : undefined}
        type={type}
        required={required}
        autoComplete={
          key === "name" ? "name" : key === "phone" ? "tel" : key === "email" ? "email" : undefined
        }
        maxLength={key === "email" ? 200 : 120}
        value={visibleValues[key]}
        onChange={(e) => setValues((v) => ({ ...v, [key]: e.target.value }))}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? `${id}-${key}-error` : undefined}
      />
      {errors[key] && (
        <small className="cs-field-error" id={`${id}-${key}-error`}>
          {errors[key]}
        </small>
      )}
    </label>
  );
  if (done)
    return (
      <div className="cs-contact-success" role="status">
        <CheckCircle2 size={35} />
        {visit ? (
          <h3>Pedido recebido. A equipe vai combinar o horário contigo</h3>
        ) : (
          <>
            <h3>Mensagem recebida.</h3>
            <p>
              Sua mensagem entrou na fila da equipe {config.shortName} para triagem e distribuição.
              Se você pediu uma visita, o horário ainda será combinado.
            </p>
          </>
        )}
        <button
          className="cs-button cs-button-light"
          onClick={() => {
            setDone(false);
            setRequestId(crypto.randomUUID());
            setValues((v) => ({ ...v, message: "" }));
          }}
        >
          Voltar ao formulário
        </button>
      </div>
    );
  return (
    <form
      ref={form}
      className="cs-contact-form"
      aria-busy={!ready || pending}
      onSubmit={async (e) => {
        e.preventDefault();
        if (!ready || sending.current || !enabled) return;
        setFailure("");
        const url = new URL(location.href);
        const campaign = Object.fromEntries(
          ["utm_source", "utm_medium", "utm_campaign"].flatMap((k) =>
            url.searchParams.has(k) ? [[k, url.searchParams.get(k)!]] : [],
          ),
        );
        const input = {
          ...values,
          ...(visit && property
            ? {
                message: values.message.trim() || "Gostaria de conhecer o imóvel.",
                reference: property.reference,
                visit: { day: values.day || undefined, shift: values.shift || undefined },
              }
            : {}),
          requestId,
          kind,
          propertyId: property?.id,
          operation: property?.operation || values.operation || undefined,
          entryPath: location.pathname,
          campaign,
        };
        const parsed = leadSchema.safeParse(input);
        if (!parsed.success) {
          setFailure("Revise os campos indicados e tente novamente.");
          setErrors(
            Object.fromEntries(parsed.error.issues.map((x) => [x.path[0], "Confira este campo."])),
          );
          return;
        }
        setErrors({});
        sending.current = true;
        setPending(true);
        try {
          const recordAudienceForm = prepareAudienceForm(brand);
          const response = await fetch(`${config.apiBase}/leads`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              ...(recordAudienceForm
                ? {
                    "X-Site-Audience": "1",
                    "X-Site-Audience-Policy": recordAudienceForm.policyVersion,
                  }
                : {}),
            },
            body: JSON.stringify(parsed.data),
            credentials: "same-origin",
            signal: AbortSignal.timeout?.(20000),
          });
          await acceptLeadResponse(response, (proof) =>
            recordAudienceForm?.record(proof, property?.id),
          );
          clearContactDraft(draftKey);
          setDone(true);
          if (brand === "cordial")
            trackSiteEvent("form_persisted", {
              propertyId: property?.id,
              reference: property?.reference,
              source: kind,
            });
        } catch (error) {
          setFailure(
            error instanceof Error && error.name === "Error" && error.message !== "Failed to fetch"
              ? error.message
              : "O envio não foi confirmado. Confira a conexão e tente novamente com os mesmos dados.",
          );
        } finally {
          sending.current = false;
          setPending(false);
        }
      }}
    >
      <fieldset className="cs-contact-fieldset" disabled={(!ready && !earlyVisit) || pending}>
        <div className="cs-contact-fields">
          {field("name", "Seu nome")}
          {field("phone", "Telefone / WhatsApp", "tel")}
          {field("email", "E-mail", "email", false)}
          {kind === "captacao" && (
            <>
              <label className="cs-field">
                <span>O que você pretende?</span>
                <select
                  required
                  value={visibleValues.operation}
                  onChange={(e) => setValues((v) => ({ ...v, operation: e.target.value }))}
                >
                  <option value="">Selecione</option>
                  <option value="venda">Vender meu imóvel</option>
                  <option value="aluguel">Alugar meu imóvel</option>
                </select>
              </label>
              {field("propertyType", "Tipo de imóvel")}
              {field("city", "Cidade do imóvel")}
            </>
          )}
          {visit && (
            <>
              <label className="cs-field">
                <span>Dia preferido (opcional)</span>
                <select
                  data-visit-field={earlyVisit ? "day" : undefined}
                  value={visibleValues.day ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, day: e.target.value }))}
                >
                  <option value="">A combinar</option>
                  {visitDays.map((day) => (
                    <option key={day}>{day}</option>
                  ))}
                </select>
              </label>
              <label className="cs-field">
                <span>Turno (opcional)</span>
                <select
                  data-visit-field={earlyVisit ? "shift" : undefined}
                  value={visibleValues.shift ?? ""}
                  onChange={(e) => setValues((v) => ({ ...v, shift: e.target.value }))}
                >
                  <option value="">A combinar</option>
                  {visitShifts.map((shift) => (
                    <option key={shift}>{shift}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <label className="cs-field cs-span-full" htmlFor={`${id}-message`}>
            <span>
              {visit
                ? "Mensagem (opcional, mínimo de 10 caracteres)"
                : kind === "captacao"
                  ? "Conte um pouco sobre o imóvel"
                  : "Como podemos ajudar?"}
            </span>
            <textarea
              id={`${id}-message`}
              required={!visit}
              minLength={10}
              maxLength={visit ? 2700 : 3000}
              rows={visit ? 2 : 4}
              data-visit-field={earlyVisit ? "message" : undefined}
              value={visibleValues.message}
              onChange={(e) => setValues((v) => ({ ...v, message: e.target.value }))}
              aria-invalid={!!errors.message}
              aria-describedby={errors.message ? `${id}-message-error` : undefined}
            />
            {errors.message && (
              <small id={`${id}-message-error`} className="cs-field-error">
                Escreva uma mensagem entre 10 e {visit ? "2.700" : "3.000"} caracteres.
              </small>
            )}
          </label>
        </div>
        <div className="cs-honeypot" aria-hidden="true">
          <label>
            Website
            <input
              tabIndex={-1}
              autoComplete="off"
              data-visit-field={earlyVisit ? "website" : undefined}
              value={visibleValues.website}
              onChange={(e) => setValues((v) => ({ ...v, website: e.target.value }))}
            />
          </label>
        </div>
        <label className="cs-consent">
          <input
            type="checkbox"
            required
            checked={visibleValues.consent}
            onChange={(e) => setValues((v) => ({ ...v, consent: e.target.checked }))}
          />
          <span>
            Autorizo o uso dos meus dados para responder a este contato, conforme a{" "}
            <a
              target="_blank"
              rel="noopener noreferrer"
              href={externalSitePath(sitePath("/privacidade", brand), brand)}
            >
              Política de Privacidade
            </a>
            .
          </span>
        </label>
        {failure && (
          <p className="cs-form-error" role="alert">
            {failure}
          </p>
        )}
        {!enabled && (
          <p className="cs-form-error">
            O formulário está temporariamente indisponível. Use os canais de contato disponíveis
            nesta página.
          </p>
        )}
        <button className="cs-button" type="submit" disabled={!ready || pending || !enabled}>
          {!ready
            ? "Preparando formulário…"
            : pending
              ? "Enviando…"
              : visit
                ? "Enviar pedido de visita"
                : "Enviar mensagem"}
          <ArrowUpRight size={18} />
        </button>
        <p className="cs-form-note">Seus dados são encaminhados à equipe {config.shortName}.</p>
      </fieldset>
    </form>
  );
}
