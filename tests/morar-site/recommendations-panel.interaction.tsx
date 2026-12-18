import { afterEach, expect, it, vi } from "vitest";
import { createPanel } from "../../src/components/recommendations/panel";
import type { RecommendationProps } from "../../src/lib/cordial-site/recommendation-client";

const permissionTexts = [
  "Permitir abertura automática",
  "Com sua permissão",
  "Permissão salva neste navegador",
  "Abertura automática desativada",
  "Este navegador permite apenas a abertura manual",
  "Confira as permissões de privacidade do navegador",
];

afterEach(() => {
  document.body.replaceChildren();
});

for (const brand of ["cordial", "morar"] as const) {
  for (const mode of ["manual", "auto"] as const) {
    it(`${brand} ${mode}: painel sem permissão e com Limpar recomendações`, async () => {
      const props = { brand, whatsapp: "5500000000001", authorized: false } as RecommendationProps;
      const clear = vi.fn().mockRejectedValueOnce(new Error("blocked")).mockResolvedValue(undefined);
      const lifetime = new AbortController();
      const view = createPanel(props, lifetime.signal, mode, {
        dismiss: vi.fn(),
        action: vi.fn(),
        clear,
      });
      document.body.append(view.panel);
      view.empty(false);
      const panel = view.panel;
      expect(panel.querySelectorAll("input").length).toBe(0);
      expect(panel.querySelector("[data-recommendations-optin]")).toBeNull();
      for (const text of permissionTexts) expect(panel.textContent).not.toContain(text);
      expect(panel.textContent).not.toContain("Preferências");

      const button = panel.querySelector<HTMLButtonElement>("[data-recommendations-clear]")!;
      expect(button.textContent).toBe("Limpar recomendações");
      expect(button.hidden).toBe(false);
      button.click();
      await vi.waitFor(() => expect(button.disabled).toBe(false));
      expect(panel.textContent).toContain("Não foi possível limpar a lista salva");
      button.click();
      expect(clear).toHaveBeenCalledTimes(2);
      lifetime.abort();
      expect(panel.isConnected).toBe(false);
    });
  }
}
