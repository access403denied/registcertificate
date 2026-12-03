const http = require("node:http");
const path = require("node:path");
const { readFile } = require("node:fs/promises");
const { createRegistry, InputError } = require("./registry");

const files = new Map([
  ["/", ["dist/index.html", "text/html; charset=utf-8"]],
  ["/style.css", ["dist/style.css", "text/css; charset=utf-8"]],
  ["/app.js", ["dist/app.js", "text/javascript; charset=utf-8"]],
  ["/icons.svg", ["dist/icons.svg", "image/svg+xml"]],
  ["/favicon.svg", ["dist/favicon.svg", "image/svg+xml"]],
  ["/contoh/sertifikat.txt", ["examples/sertifikat.txt", "text/plain; charset=utf-8"]],
  ["/contoh/sertifikat-diubah.txt", ["examples/sertifikat-diubah.txt", "text/plain; charset=utf-8"]]
]);

async function readJson(req) {
  let size = 0;
  const chunks = [];
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 4096) throw new InputError("Permintaan terlalu besar.");
    chunks.push(chunk);
  }
  try {
    const result = JSON.parse(Buffer.concat(chunks).toString());
    if (result && typeof result === "object" && !Array.isArray(result)) return result;
  } catch {}
  throw new InputError("Data permintaan tidak valid.");
}

function createServer(registry) {
  return http.createServer(async (req, res) => {
    const json = (status, value) => {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify(value));
    };
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Content-Security-Policy", "default-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
    const host = req.headers.host;
    if (!["127.0.0.1", "localhost"].some(name => host === name + ":" + req.socket.localPort)) {
      return json(403, { error: "Akses hanya dari komputer lokal." });
    }
    try {
      const endpoint = new URL(req.url, "http://" + host).pathname;
      if (req.method === "GET" && files.has(endpoint)) {
        const [file, contentType] = files.get(endpoint);
        const data = await readFile(path.join(__dirname, file));
        res.writeHead(200, { "Content-Type": contentType });
        return res.end(data);
      }
      if (req.method === "GET" && endpoint === "/api/info") return json(200, await registry.info());
      if (req.method === "POST") {
        if (req.headers.origin !== "http://" + host || req.headers["content-type"] !== "application/json") {
          return json(403, { error: "Buka aplikasi dari alamat lokal yang tampil di terminal." });
        }
        const body = await readJson(req);
        if (endpoint === "/api/verify") return json(200, await registry.verify(body.hash));
        if (["/api/issue", "/api/revoke", "/api/access"].includes(endpoint)) {
          return json(200, await registry.write(endpoint.slice(5), body));
        }
      }
      json(404, { error: "Halaman tidak ditemukan." });
    } catch (error) {
      const message = registry.errorMessage(error);
      if (!message) console.error(error.message);
      json(message ? 400 : 500, { error: message || "Operasi gagal. Periksa terminal aplikasi lalu coba kembali." });
    }
  });
}

if (require.main === module) {
  createRegistry().then(registry => {
    const server = createServer(registry);
    server.once("error", error => {
      registry.close();
      console.error(error.code === "EADDRINUSE" ? "Port GUI sedang digunakan. Tutup sesi lama atau atur PORT." : error.message);
      process.exitCode = 1;
    });
    server.listen(Number(process.env.PORT || 4173), "127.0.0.1", () => {
      const url = "http://127.0.0.1:" + server.address().port;
      console.log("Registri siap. Buka " + url);
      if (process.platform === "win32" && process.argv.includes("--open")) {
        const { spawn } = require("node:child_process");
        const browser = spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], { windowsHide: true, stdio: "ignore" });
        browser.on("error", () => console.log("Buka alamat di atas menggunakan browser."));
        browser.unref();
      }
    });
  }).catch(error => { console.error(error.message); process.exitCode = 1; });
}
module.exports = { createServer };
