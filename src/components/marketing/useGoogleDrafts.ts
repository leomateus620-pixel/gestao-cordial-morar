import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useSession } from "@/lib/auth-mock";
import { listGoogleDrafts, listGoogleCreationAccounts } from "@/lib/ads/google-drafts.functions";
import { Building2, ClipboardCheck, Layers3, MapPin, Wallet } from "lucide-react";

export const googleSteps = [
  { label: "Conta e formato", icon: Building2 },
  { label: "Público e região", icon: MapPin },
  { label: "Orçamento e calendário", icon: Wallet },
  { label: "Grupos e criativos", icon: Layers3 },
  { label: "Revisão e envio", icon: ClipboardCheck },
];
type Agency = "morar" | "cordial" | "todas";

export function useGoogleDrafts(agency: Agency, accountId?: string, choice?: string) {
  const session = useSession();
  const listAccounts = useServerFn(listGoogleCreationAccounts);
  const fetchDrafts = useServerFn(listGoogleDrafts);
  const accounts = useQuery({
    queryKey: ["marketing", "google-creator-accounts", session?.id, session?.perfil, agency],
    queryFn: ({ signal }) =>
      listAccounts({ signal, data: { agency: agency === "todas" ? undefined : agency } }),
    retry: false,
    staleTime: 30000,
  });
  const options = (accounts.isError ? [] : (accounts.data ?? [])).filter(
    (a) => agency === "todas" || a.agency === agency,
  );
  const matches = options.filter((a) => !accountId || a.accountId === accountId);
  const selected = choice
    ? options.find((a) => a.connectionId === choice)
    : matches.length === 1
      ? matches[0]
      : undefined;
  const scope = selected
    ? {
        agency: selected.agency,
        accountId: selected.accountId,
        connectionId: selected.connectionId,
      }
    : undefined;
  const drafts = useQuery({
    queryKey: ["marketing", "google-drafts", session?.id, session?.perfil, scope],
    enabled: Boolean(scope),
    retry: false,
    staleTime: 15000,
    queryFn: ({ signal }) => fetchDrafts({ signal, data: scope! }),
  });
  return { accounts, options, scope, drafts, selected };
}
