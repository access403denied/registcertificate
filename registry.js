const { createHash } = require("node:crypto");
const { readFileSync } = require("node:fs");
const path = require("node:path");
const { BrowserProvider, ContractFactory, isHexString } = require("ethers");
const { network } = require("hardhat");
const { compile, root } = require("./scripts/compile");

const errors = {
  AdminOnly: "Hanya admin yang dapat mengubah izin panitia.",
  IssuerOnly: "Aktifkan izin penerbit untuk akun ini melalui menu Akses panitia.",
  UnchangedRole: "Akun ini sudah memiliki izin yang dipilih.",
  InvalidAddress: "Pilih alamat akun yang tersedia.",
  EmptyDigest: "Sidik berkas kosong.",
  InvalidCodeLength: "Kode kegiatan harus berisi 1 sampai 32 byte.",
  AlreadyRegistered: "Berkas ini sudah pernah diterbitkan. Lihat statusnya melalui Pemeriksaan.",
  UnknownCertificate: "Sertifikat ini belum terdaftar.",
  AlreadyRevoked: "Sertifikat ini sudah dicabut.",
  CannotRevoke: "Hanya admin atau penerbit asli yang masih aktif yang dapat mencabut sertifikat ini."
};

class InputError extends Error {}

async function createRegistry() {
  const provider = new BrowserProvider(network.provider, undefined, { cacheTimeout: -1 });
  provider.pollingInterval = 50;
  const signers = await provider.listAccounts();
  const admin = signers[0];
  const artifact = compile();
  const contract = await new ContractFactory(artifact.abi, artifact.bytecode, admin).deploy();
  const deployment = await contract.deploymentTransaction().wait();
  const address = await contract.getAddress();
  const sample = readFileSync(path.join(root, "examples", "sertifikat.txt"));
  const sampleHash = "0x" + createHash("sha256").update(sample).digest("hex");
  await (await contract.setIssuer(signers[1].address, true)).wait();
  await (await contract.connect(signers[1]).issue(sampleHash, "WORKSHOP-2026")).wait();

  function signer(index) {
    if (!Number.isInteger(index) || !signers[index]) throw new InputError("Pilih akun latihan yang tersedia.");
    return signers[index];
  }
  function checkHash(hash) {
    if (!isHexString(hash, 32)) throw new InputError("Pilih berkas untuk diperiksa.");
  }
  async function info() {
    const accounts = await Promise.all(signers.map(async (s, index) => ({
      index, address: s.address, admin: index === 0, issuer: await contract.issuers(s.address)
    })));
    return { address, chainId: Number((await provider.getNetwork()).chainId), accounts };
  }
  async function verify(hash) {
    checkHash(hash);
    const block = await provider.getBlockNumber();
    const record = await contract.verifyByHash(hash, { blockTag: block });
    const topics = ["Issued", "Revoked"].map(name => contract.interface.getEvent(name).topicHash);
    const logs = await provider.getLogs({ address, fromBlock: deployment.blockNumber, toBlock: block, topics: [topics, hash] });
    return {
      hash, status: ["TIDAK TERDAFTAR", "VALID", "DICABUT"][Number(record.status)],
      issuer: record.issuer, activity: record.activityCode,
      issued: Number(record.issuedAt), revoked: Number(record.revokedAt),
      history: logs.map(log => {
        const event = contract.interface.parseLog(log);
        return { event: event.name, actor: event.args[1], block: log.blockNumber, tx: log.transactionHash };
      })
    };
  }
  async function write(action, body) {
    let transaction;
    if (action === "access") {
      if (typeof body.enabled !== "boolean") throw new InputError("Pilih izin penerbit.");
      transaction = await contract.setIssuer(signer(body.account).address, body.enabled);
    } else {
      checkHash(body.hash);
      const writer = contract.connect(signer(body.account));
      if (action === "issue") {
        if (typeof body.code !== "string" || !body.code.trim() || Buffer.byteLength(body.code.trim()) > 32) {
          throw new InputError("Isi kode kegiatan sepanjang 1 sampai 32 byte.");
        }
        transaction = await writer.issue(body.hash, body.code.trim());
      } else if (action === "revoke") {
        transaction = await writer.revoke(body.hash);
      } else throw new InputError("Operasi tidak dikenal.");
    }
    const receipt = await transaction.wait();
    return { tx: receipt.hash, block: receipt.blockNumber, gas: receipt.gasUsed.toString() };
  }
  function errorMessage(error) {
    for (const raw of [error.data, error.info?.error?.data, error.error?.data]) {
      const data = typeof raw === "string" ? raw : raw?.data;
      if (!isHexString(data) || data.length < 10) continue;
      const name = contract.interface.parseError(data)?.name;
      if (errors[name]) return errors[name];
    }
    return error instanceof InputError ? error.message : null;
  }
  return { info, verify, write, errorMessage, close: () => provider.destroy() };
}
module.exports = { createRegistry, InputError };
