// e2e/serve.mjs — servidor estático mínimo para el export web de Expo (sin dependencias).
// /ruta → dist/ruta.html, luego dist/ruta/index.html, luego el archivo tal cual; si no existe → dist/index.html.
import { createServer } from "node:http";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";

const root = resolve(process.argv[2] ?? "dist");
const port = Number(process.argv[3] ?? 8091);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css",
  ".json": "application/json", ".ttf": "font/ttf", ".png": "image/png", ".svg": "image/svg+xml", ".ico": "image/x-icon" };

async function isFile(p) { try { return (await stat(p)).isFile(); } catch { return false; } }

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  const safe = normalize(path).replace(/^(\.\.[/\\])+/, "");
  const base = join(root, safe);
  if (!base.startsWith(root)) { res.writeHead(400).end(); return; }
  const candidates = [base, `${base}.html`, join(base, "index.html"), join(root, "index.html")];
  for (const c of candidates) {
    if (await isFile(c)) {
      res.writeHead(200, { "content-type": types[extname(c)] ?? "application/octet-stream" });
      res.end(await readFile(c));
      return;
    }
  }
  res.writeHead(404).end();
}).listen(port, "127.0.0.1", () => console.log(`e2e serve ${root} on ${port}`));
