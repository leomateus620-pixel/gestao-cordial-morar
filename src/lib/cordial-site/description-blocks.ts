/**
 * Divide a descrição pública em blocos separados por linha em branco.
 * As linhas de um mesmo bloco ficam juntas (`.cs-prose` usa `white-space: pre-line`),
 * e o espaço entre blocos vem do CSS de cada marca.
 */
export function descriptionBlocks(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*(?:\n[ \t]*)+/)
    .map((block) =>
      block
        .split("\n")
        .map((line) => line.trimEnd())
        .join("\n")
        .trim(),
    )
    .filter(Boolean);
}
