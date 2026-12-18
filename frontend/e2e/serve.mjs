// Serves the static export (out/) the way a static host does: /lab -> lab.html, 404 page fallback.
import { createReadStream, existsSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../out", import.meta.url));
const port = Number(process.env.PORT ?? 3000);
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".csv": "text/csv", ".woff2": "font/woff2", ".txt": "text/plain" };

createServer((req, res) => {
  const path = normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)).replace(/^([/\\])+/, "");
  // Next 16 writes segment prefetch payloads as __next.<seg>/__PAGE__.txt but requests __next.<seg>.__PAGE__.txt.
  const segment = path.replace(/^(.*[/\\])?(__next\..+)\.(__PAGE__\.txt)$/, "$1$2/$3");
  const candidates = [path, segment, `${path}.html`, join(path, "index.html")].map((p) => join(root, p));
  const file = candidates.find((p) => p.startsWith(root) && existsSync(p) && statSync(p).isFile());
  const target = file ?? join(root, "404.html");
  res.writeHead(file ? 200 : 404, { "Content-Type": types[extname(target)] ?? "application/octet-stream" });
  createReadStream(target).pipe(res);
}).listen(port, () => console.log(`static app on http://localhost:${port}`));
