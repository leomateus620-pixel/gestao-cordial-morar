/** Espelha a regra das views dos sites (migração 0158): bloqueia URL absoluta e `..` como pasta. */
export function isUnsafeStoragePath(path: string): boolean {
  return /^https?:/i.test(path) || /(^|\/)\.\.(\/|$)/.test(path);
}

/** Nome de arquivo seguro para o caminho de envio: nunca gera pontos seguidos. */
export function safeUploadFileName(fileName: string): string {
  return fileName
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .slice(-80);
}
