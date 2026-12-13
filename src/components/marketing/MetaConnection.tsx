import { ChevronDown, CircleAlert, RotateCw } from "lucide-react";
import type { AdConnectionPublic } from "@/lib/ads/ads.functions";
import type { MetaAdCreationAssets } from "@/lib/ads/drafts.functions";

export function MetaConnectionNotice({
  pending,
  canSave,
  retry,
  admin,
  checking,
}: {
  pending: string[];
  canSave: boolean;
  retry: () => void;
  admin: boolean;
  checking: boolean;
}) {
  if (!pending.length) return null;
  return (
    <details className="studio-notice">
      <summary>
        <CircleAlert size={17} />
        <span>{canSave ? "Envio bloqueado. Você pode salvar o rascunho." : pending[0]}</span>
        <strong>
          Revisar conexão <ChevronDown size={16} />
        </strong>
      </summary>
      <div>
        {pending.map((message, i) => (!canSave && i === 0 ? null : <p key={message}>{message}</p>))}
        <div className="studio-inline-actions">
          <button type="button" disabled={checking} onClick={retry}>
            <RotateCw size={15} /> {checking ? "Consultando…" : "Verificar novamente"}
          </button>
          {admin ? (
            <a href="/integracoes" target="_blank" rel="noreferrer">
              Abrir integrações em outra aba
            </a>
          ) : (
            <span>Peça ao administrador que revise a integração.</span>
          )}
        </div>
      </div>
    </details>
  );
}
export function MetaIdentity({
  connection,
  assets,
  loading,
  canSave,
  canSend,
}: {
  connection?: AdConnectionPublic;
  assets?: MetaAdCreationAssets;
  loading: boolean;
  canSave: boolean;
  canSend: boolean;
}) {
  if (!connection) return null;
  return (
    <>
      <dl className="studio-facts studio-id">
        <div>
          <dt>{assets ? "Conta de anúncios" : "Conta configurada"}</dt>
          <dd>
            {assets?.accountName || connection.accountLabel} ·{" "}
            {assets?.accountId ?? connection.accountId ?? "Não configurada"}
          </dd>
        </div>
        <div>
          <dt>{assets ? "Página" : "Página configurada"}</dt>
          <dd>
            {assets?.page.name ??
              (connection.pageId ? "ID " + connection.pageId : "Não configurada")}
          </dd>
        </div>
        {assets?.instagram && (
          <div>
            <dt>Instagram</dt>
            <dd>@{assets.instagram.username}</dd>
          </div>
        )}
        {assets && (
          <div>
            <dt>Moeda e fuso</dt>
            <dd>
              {assets.currency} · {assets.timezone}
            </dd>
          </div>
        )}
      </dl>
      <dl className="studio-capabilities" aria-label="Capacidades da conta">
        <div>
          <dt>Ativos</dt>
          <dd>{loading ? "Conferindo…" : assets ? "Disponíveis" : "Indisponíveis"}</dd>
        </div>
        <div>
          <dt>Rascunho</dt>
          <dd>{canSave ? "Permitido" : "Bloqueado"}</dd>
        </div>
        <div>
          <dt>Envio à Meta</dt>
          <dd>{canSend ? "Sujeito à validação" : loading ? "Conferindo…" : "Bloqueado"}</dd>
        </div>
      </dl>
    </>
  );
}
