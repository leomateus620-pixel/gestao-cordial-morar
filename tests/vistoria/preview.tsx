/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect } from "react";
import { stopped } from "./recorder-fixture";
import { createRoot } from "react-dom/client";
import {
  createRootRoute,
  createRoute,
  createRouter,
  createMemoryHistory,
  Link,
  Outlet,
  RouterProvider,
} from "@tanstack/react-router";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { InspectionCentral } from "../../src/components/vistoria/central";
import { CreationWorkspace } from "../../src/components/vistoria/creation-workspace";
import { VistoriaWorkspace } from "../../src/components/vistoria/inspection-workspace";
import {
  ReceiptDownloadMenu,
  type ReceiptDownloadRecord,
} from "../../src/components/alugueis/ReceiptDownloadMenu";
import { ReceiptModal } from "../../src/components/alugueis/ReceiptModal";
import { RentalEntryInspection } from "../../src/components/alugueis/RentalEntryInspection";
import { InspectionDraftProvider } from "../../src/lib/vistoria/drafts";
import { contractId, id } from "./transport-fixture";
import "../../src/styles.css";
import type { RentalContractFull } from "../../src/types/rental";
import type { RecurringAdjustment } from "../../src/lib/rentals/receipt-model";

const demoContract = {
  id: contractId,
  brand: "ambas",
  valorMensal: 657.39,
  comissaoMensal: 65.74,
  diaVencimento: 10,
  tenant: { nome: "Pessoa locatária fictícia" },
  property: {
    apelido: "Apartamento de demonstração",
    proprietarioNome: "Proprietário fictício",
    logradouro: "Rua de Demonstração",
    numero: "10",
    cidade: "Município fictício",
    uf: "RS",
  },
} as RentalContractFull;
const recurring: RecurringAdjustment[] = [
  {
    id: "60000000-0000-4000-8000-000000000010",
    tipo: "desconto",
    descricao: "Fundo de reserva",
    valor: 22.88,
    repassarProprietario: true,
    inicioCompetencia: "2026-11",
    fimCompetencia: null,
    ativo: true,
  },
];

function ReceiptDownloadPreview() {
  const [competencia, setCompetencia] = useState(params.get("competencia") || "2026-12");
  const [record, setRecord] = useState<ReceiptDownloadRecord | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    void fetch("/__inspection_qa/receipt-download-record?" + new URLSearchParams({ competencia }), {
      signal: controller.signal,
    })
      .then((response) => response.json())
      .then(setRecord)
      .catch((error) => {
        if (error.name !== "AbortError") throw error;
      });
    return () => controller.abort();
  }, [competencia]);

  return (
    <section className="mx-auto max-w-3xl space-y-4 p-4 sm:p-8">
      <h1 className="text-xl font-semibold">Aluguéis › Emissões</h1>
      <label className="flex items-center gap-2 text-sm">
        Competência
        <select
          aria-label="Competência"
          className="min-h-11 rounded-md border bg-background px-2"
          value={competencia}
          onChange={(event) => {
            const value = event.target.value;
            setCompetencia(value);
            const address = new URL(location.href);
            address.searchParams.set("competencia", value);
            history.replaceState(null, "", address);
          }}
        >
          <option value="2026-11">Novembro de 2026</option>
          <option value="2026-12">Dezembro de 2026</option>
          <option value="2027-01">Janeiro de 2027</option>
        </select>
      </label>
      <article className="max-w-sm rounded-2xl border bg-card p-4">
        <h2 className="font-semibold">Recibo</h2>
        {record && record.competencia === competencia && (
          <ReceiptDownloadMenu key={record.id} receipt={record} />
        )}
      </article>
    </section>
  );
}

function ReceiptPreview() {
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    void fetch("/__inspection_qa/receipt-state")
      .then((res) => res.json())
      .then(setSaved);
  }, []);
  return (
    <section className="mx-auto max-w-2xl space-y-4 py-6">
      <h1 className="text-xl font-semibold">Emissões · Locação de homologação</h1>
      {saved && (
        <button
          type="button"
          className="mr-4 min-h-11 text-primary"
          onClick={async () => {
            const res = await fetch("/__inspection_qa/receipt-document");
            if (!res.ok) throw new Error("Arquivo de teste ausente.");
            const url = URL.createObjectURL(await res.blob());
            const a = document.createElement("a");
            a.href = url;
            a.download = "recibo-ficticio.pdf";
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 1_000);
          }}
        >
          Baixar recibo guardado
        </button>
      )}
      <button
        type="button"
        className="rounded-xl bg-primary p-3 text-primary-foreground"
        onClick={() => setOpen(true)}
      >
        Emitir recibo
      </button>
      {open && (
        <ReceiptModal
          contract={demoContract}
          competencia="2026-11"
          recurring={recurring}
          pending={pending}
          error={error}
          onClose={() => setOpen(false)}
          onSave={async (input) => {
            setPending(true);
            setError(null);
            try {
              const res = await fetch("/__inspection_qa/receipt", {
                method: "POST",
                body: JSON.stringify({ contract: demoContract, input }),
              });
              if (!res.ok) throw new Error(await res.text());
              setSaved(true);
              setOpen(false);
            } catch (e) {
              setError(String(e));
            } finally {
              setPending(false);
            }
          }}
        />
      )}
    </section>
  );
}

const params = new URLSearchParams(location.search);
const initial = params.get("state") ?? "list";

if (params.has("camera")) {
  let calls = 0;
  Object.defineProperty(navigator, "mediaDevices", {
    value: {
      getUserMedia: async () => {
        if (params.get("camera") === "negada") throw new DOMException("", "NotAllowedError");
        const canvas = document.createElement("canvas");
        canvas.width = 1920;
        canvas.height = 1440;
        const ctx = canvas.getContext("2d")!;
        const session = ++calls;
        let frame = 0;
        const draw = () => {
          ctx.fillStyle = session % 2 ? "#b6815e" : "#436977";
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.fillStyle = "#e7d9bd";
          ctx.fillRect(150, 220, 1620, 970);
          ctx.fillStyle = "#1d3b40";
          ctx.fillRect(230, 500, 1460, 90);
          ctx.font = "64px sans-serif";
          ctx.fillText("VÍDEO SIMULADO", 225, 425);
          ctx.fillText(`Sessão ${session} · quadro ${frame++}`, 225, 930);
        };
        draw();
        const stream = canvas.captureStream(10);
        const track = stream.getVideoTracks()[0];
        const stop = track.stop.bind(track);
        const timer = window.setInterval(draw, 100);
        track.stop = () => {
          window.clearInterval(timer);
          stop();
          canvas.width = canvas.height = 0;
        };
        return stream;
      },
    },
  });
}

const query = new QueryClient({ defaultOptions: { queries: { retry: false } } });
function Layout() {
  const [stopCount, setStopCount] = useState(stopped);
  useEffect(() => {
    const event = () => setStopCount(stopped);
    window.addEventListener("fixture-recorder", event);
    return () => window.removeEventListener("fixture-recorder", event);
  }, []);
  return (
    <div className="px-4">
      {params.has("testing") && (
        <aside className="flex flex-wrap items-center gap-3 border-b py-2 text-xs">
          <span>Prévia isolada · Áudios encerrados: {stopCount}</span>
          <button className="min-h-11 underline" onClick={() => void query.invalidateQueries()}>
            Atualizar consultas
          </button>
        </aside>
      )}
      <Outlet />
      <Toaster />
    </div>
  );
}
const root = createRootRoute({ component: Layout });
const app = createRoute({ getParentRoute: () => root, id: "_app" });
const central = createRoute({
  getParentRoute: () => app,
  path: "/vistorias",
  component: InspectionCentral,
});
const creation = createRoute({
  getParentRoute: () => app,
  path: "/vistorias/nova",
  component: () => <CreationWorkspace />,
});
const detail = createRoute({
  getParentRoute: () => app,
  path: "/vistorias/$vistoriaId",
  validateSearch: (search) => ({
    central: search.central === true,
    comodo: typeof search.comodo === "string" ? search.comodo : undefined,
  }),
  component: function Detail() {
    const { vistoriaId } = detail.useParams();
    const { central, comodo } = detail.useSearch();
    return (
      <InspectionDraftProvider key={vistoriaId} inspectionId={vistoriaId}>
        <VistoriaWorkspace vistoriaId={vistoriaId} fromCentral={central} resumeRoom={comodo} />
      </InspectionDraftProvider>
    );
  },
});
const rental = createRoute({
  getParentRoute: () => app,
  path: "/alugueis",
  component: () =>
    params.has("receiptDownloadQa") ? (
      <ReceiptDownloadPreview />
    ) : params.has("receiptQa") ? (
      <ReceiptPreview />
    ) : (
      <section className="mx-auto max-w-4xl space-y-3 py-6">
        <h1 className="text-xl font-semibold">Locação de homologação</h1>
        <RentalEntryInspection
          contractId={contractId}
          sectionId="entrada"
          rentalLabel={demoContract.property.apelido}
          preventStart={params.has("dirty")}
        />
        <RentalEntryInspection
          contractId={contractId}
          sectionId="saida"
          kind="saida"
          rentalLabel={demoContract.property.apelido}
          preventStart={params.has("dirty")}
        />
        <Link to="/vistorias" className="inline-flex min-h-11 items-center text-primary">
          Central de vistorias
        </Link>
      </section>
    ),
});
const router = createRouter({
  routeTree: root.addChildren([app.addChildren([central, creation, detail, rental])]),
  history: createMemoryHistory({
    initialEntries: [
      initial === "rental"
        ? "/alugueis"
        : initial === "new"
          ? "/vistorias/nova"
          : initial === "room"
            ? `/vistorias/${id}`
            : "/vistorias",
    ],
  }),
});
createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={query}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
