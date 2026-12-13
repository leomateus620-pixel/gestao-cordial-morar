import { agentBots } from "../../src/lib/agent/bots";
const role = new URLSearchParams(location.search).get("role") ?? "admin_owner";
const session = {
  id: "20000000-0000-4000-8000-000000000001",
  nome: "Guilherme",
  iniciais: "G",
  perfil: role,
  modules:
    role === "meta_reviewer"
      ? ["marketing", "integracoes"]
      : role === "atendimentos_viewer"
        ? ["atendimentos"]
        : [
            "dashboard",
            "atendimentos",
            "agenda",
            "clientes",
            "imoveis",
            "agenciamentos",
            "vendas",
            "alugueis",
            "marketing",
            "relatorios",
            "configuracoes",
            "assistente",
          ],
  permissions: [],
};
export const useSession = () => session;
export const useAuthReady = () => true;
export const useProfileLoadFailed = () => false;
export const useHasAuthSession = () => true;
export const useGlobalSearch = () => ({ results: [], isLoading: false, hasQuery: false });
export const useAssistantCatalog = () => ({ bots: agentBots, isError: false });
export const useAssistantContext = () => ({});
const reset = () => {};
export const useAssistant = () => ({
  messages: [],
  reset,
  send: () => {
    throw new Error("Sem envio na prévia.");
  },
});
export const useHydrateCorretores = () => null;
export const retryProfileLoad = () => null;
