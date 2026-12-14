import { describe, expect, it } from "vitest";
import { isUnsafeStoragePath, safeUploadFileName } from "./media-path-rule";

describe("regra de caminho das fotos dos sites", () => {
  it.each(["../x", "a/../b", "a/..", "..", "https://x", "HTTP://x"])("bloqueia %s", (p) => {
    expect(isUnsafeStoragePath(p)).toBe(true);
  });
  it.each(["imovel/originais/123-full...jpg", "a..b.jpg"])("permite %s", (p) => {
    expect(isUnsafeStoragePath(p)).toBe(false);
  });
  it("nome de envio nunca fica com pontos seguidos", () => {
    expect(safeUploadFileName("full...jpg")).toBe("full.jpg");
    expect(safeUploadFileName("foto (1)..jpeg")).toBe("foto__1_.jpeg");
    expect(safeUploadFileName("WhatsApp Image 16.42.08.jpeg")).toBe("WhatsApp_Image_16.42.08.jpeg");
    expect(isUnsafeStoragePath(`p/originais/${safeUploadFileName("../../x.jpg")}`)).toBe(false);
  });
});
