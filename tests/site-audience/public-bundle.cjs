// Run after vite build. Follow static module imports in the actual client output,
// counting each compressed response once, even when two roots share a module.
const { readFileSync, readdirSync } = require("node:fs");
const { resolve, dirname } = require("node:path");
const { gzipSync } = require("node:zlib");
const ts = require("typescript");
const assert = require("node:assert/strict");

const directory = resolve(".output/public/assets");
const files = readdirSync(directory);
function entry(prefix, marker = "") {
  const matches = files.filter(
    (file) =>
      file.startsWith(prefix + "-") &&
      file.endsWith(".js") &&
      (!marker || readFileSync(resolve(directory, file), "utf8").includes(marker)),
  );
  assert.equal(matches.length, 1, "Entrada de produção ausente ou ambígua em " + prefix);
  return resolve(directory, matches[0]);
}
function bytes(roots) {
  const pending = new Set(roots);
  let total = 0;
  for (const path of pending) {
    const source = readFileSync(path, "utf8");
    total += gzipSync(source).byteLength;
    const file = ts.createSourceFile(path, source, ts.ScriptTarget.Latest);
    for (const node of file.statements) {
      if (!(ts.isImportDeclaration(node) || ts.isExportDeclaration(node))) continue;
      const id = node.moduleSpecifier?.text;
      if (id) pending.add(resolve(dirname(path), id));
    }
  }
  return total;
}
const sizes = new Map();
const base = [entry("index", "data-public-site"), entry("interactive"), entry("document-entry")];
for (const extra of [null, "document-contact", "document-collection"]) {
  const size = bytes(extra ? [...base, entry(extra)] : base);
  sizes.set(extra, size);
  console.log(extra || "public", size, "bytes gzip");
  assert.ok(size <= 150 * 1024, "JS inicial superior a 150 KiB");
}

// A separate conservative estimate for inline JS, including the SSR payload.
// Never follow redirects out of the read-only replica.
if (process.argv[2]) {
  const http = require("node:http");
  const routes = require("../../docs/jornadas-publicas/rotas.json");
  const port = Number(process.argv[2]);
  assert.ok(Number.isInteger(port) && port > 0 && port <= 65535);
  async function readPage(url, redirects = 0) {
    assert.ok(redirects < 4);
    const response = await new Promise((resolve, reject) =>
      http
        .get(
          {
            host: "127.0.0.1",
            port,
            path: url.pathname + url.search,
            headers: { host: url.host, "accept-encoding": "identity" },
          },
          resolve,
        )
        .on("error", reject),
    );
    if ([301, 302, 307, 308].includes(response.statusCode)) {
      response.resume();
      const next = new URL(response.headers.location, url);
      assert.equal(next.origin, url.origin);
      return readPage(next, redirects + 1);
    }
    assert.equal(response.statusCode, 200);
    let html = "";
    for await (const chunk of response.setEncoding("utf8")) html += chunk;
    return html;
  }
  (async () => {
    for (const [brand, paths] of Object.entries(routes)) {
      for (const [name, path] of Object.entries(paths)) {
        const html = await readPage(new URL(path, "http://" + brand + ".localhost:" + port));
        const inline = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
          .filter(([, attrs]) => !/\bsrc\s*=|application\/(?:ld\+)?json/i.test(attrs))
          .map(([, , js]) => js)
          .join("\n");
        assert.ok(inline.length && html.includes("data-public-site"), "HTML incompleto");
        const extra = /data-(?:contact-root|request-visit|request-message)\b/.test(html)
          ? "document-contact"
          : ["favoritos", "selecao"].includes(name)
            ? "document-collection"
            : null;
        const estimate = gzipSync(inline).byteLength + sizes.get(extra);
        console.log(brand, name, gzipSync(inline).byteLength, estimate);
        assert.ok(estimate <= 150 * 1024, brand + " " + name);
      }
    }
  })();
}
