const { before, after, beforeEach, afterEach, test } = require("node:test");
const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const { network } = require("hardhat");
const { createRegistry } = require("../registry");
const { createServer } = require("../server");

let registry, server, origin, snapshot, sample;
const hash = "0x" + createHash("sha256").update("Sertifikat untuk tes GUI").digest("hex");
const post = (action, body, from = origin) => fetch(origin + "/api/" + action, {
  method: "POST", headers: { Origin: from, "Content-Type": "application/json" }, body: JSON.stringify(body)
});
async function ok(action, body) {
  const response = await post(action, body);
  const result = await response.json();
  assert.equal(response.status, 200, JSON.stringify(result));
  return result;
}
async function denied(action, body, message) {
  const response = await post(action, body);
  assert.equal(response.status, 400);
  assert.match((await response.json()).error, message);
}
before(async () => {
  registry = await createRegistry();
  server = createServer(registry);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  origin = "http://127.0.0.1:" + server.address().port;
  const file = await fetch(origin + "/contoh/sertifikat.txt");
  sample = "0x" + createHash("sha256").update(Buffer.from(await file.arrayBuffer())).digest("hex");
});
beforeEach(async () => { snapshot = await network.provider.send("evm_snapshot"); });
afterEach(async () => { await network.provider.send("evm_revert", [snapshot]); });
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve));
  registry?.close();
});
test("Aset antarmuka dan informasi jaringan dapat dimuat", async () => {
  for (const file of ["/", "/style.css", "/app.js", "/icons.svg"]) assert.equal((await fetch(origin + file)).status, 200);
  const meta = await (await fetch(origin + "/api/info")).json();
  assert.equal(meta.chainId, 31337);
  assert.equal(meta.accounts[0].admin, true);
  assert.equal(meta.accounts[1].issuer, true);
});
test("Contoh dapat diverifikasi beserta bukti penerbitannya", async () => {
  const record = await ok("verify", { hash: sample });
  assert.equal(record.status, "VALID");
  assert.equal(record.activity, "WORKSHOP-2026");
  assert.deepEqual(record.history.map(e => e.event), ["Issued"]);
});
test("Berkas asing memberikan status belum terdaftar", async () => {
  const record = await ok("verify", { hash });
  assert.equal(record.status, "TIDAK TERDAFTAR");
  assert.deepEqual(record.history, []);
});
test("Panitia menerbitkan berkas dan riwayat menyimpan hash transaksi", async () => {
  const tx = await ok("issue", { hash, account: 1, code: "KELAS" });
  const record = await ok("verify", { hash });
  assert.equal(record.status, "VALID");
  assert.equal(record.history[0].tx, tx.tx);
});
test("Duplikat menghasilkan pesan yang dapat dibaca pengguna", async () => {
  await denied("issue", { hash: sample, account: 1, code: "COBA" }, /sudah pernah/);
});
test("Akun tanpa izin ditolak, rekaman tetap kosong", async () => {
  await denied("issue", { hash, account: 2, code: "COBA" }, /Aktifkan izin/);
  assert.equal((await ok("verify", { hash })).status, "TIDAK TERDAFTAR");
});
test("Batas kode kegiatan menggunakan 32 byte UTF-8", async () => {
  await denied("issue", { hash, account: 1, code: "é".repeat(16) + "x" }, /32 byte/);
  await ok("issue", { hash, account: 1, code: "é".repeat(16) });
});
test("Penerbit lain tidak bisa mencabut sertifikat contoh", async () => {
  await ok("access", { account: 2, enabled: true });
  await denied("revoke", { hash: sample, account: 2 }, /penerbit asli/);
  assert.equal((await ok("verify", { hash: sample })).status, "VALID");
});
test("Pencabutan oleh penerbit menghasilkan riwayat yang berurutan", async () => {
  const tx = await ok("revoke", { account: 1, hash: sample });
  const result = await ok("verify", { hash: sample });
  assert.equal(result.status, "DICABUT");
  assert.deepEqual(result.history.map(e => e.event), ["Issued","Revoked"]);
  assert.equal(result.history[1].tx, tx.tx);
  await denied("revoke", { account: 1, hash: sample }, /sudah dicabut/);
});
test("Admin tetap dapat mencabut setelah izin panitia dinonaktifkan", async () => {
  await ok("access", { account: 1, enabled: false });
  await denied("revoke", { account: 1, hash: sample }, /penerbit asli/);
  await ok("revoke", { account: 0, hash: sample });
});
test("Pemberian izin mengaktifkan penerbit baru", async () => {
  await ok("access", { account: 2, enabled: true });
  await ok("issue", { hash, account: 2, code: "DEMO" });
  await denied("access", { account: 2, enabled: true }, /sudah memiliki izin/);
});
test("API menolak hash dan akun yang tidak valid", async () => {
  await denied("verify", { hash: "salah" }, /Pilih berkas/);
  await denied("issue", { hash, account: 99, code: "COBA" }, /Pilih akun/);
});
test("Permintaan lintas origin tidak dapat mengubah izin", async () => {
  assert.equal((await post("access", { account: 2, enabled: true }, "http://example.invalid")).status, 403);
  await denied("issue", { hash, account: 2, code: "COBA" }, /Aktifkan izin/);
});
