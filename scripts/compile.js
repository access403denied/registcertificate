const fs = require("node:fs");
const path = require("node:path");
const solc = require("solc");

const root = path.resolve(__dirname, "..");
const sourcePath = path.join(root, "contracts", "CertificateRegistry.sol");

function compile(source = fs.readFileSync(sourcePath, "utf8")) {
  const input = {
    language: "Solidity",
    sources: { "CertificateRegistry.sol": { content: source } },
    settings: {
      optimizer: { enabled: true, runs: 200 },
      evmVersion: "shanghai",
      outputSelection: { "*": { "*": ["abi", "evm.bytecode.object"] } }
    }
  };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  for (const diagnostic of output.errors || []) {
    if (diagnostic.severity === "error") throw new Error(diagnostic.formattedMessage);
    console.warn(diagnostic.formattedMessage);
  }
  const compiled = output.contracts["CertificateRegistry.sol"].CertificateRegistry;
  return { abi: compiled.abi, bytecode: "0x" + compiled.evm.bytecode.object, compiler: solc.version() };
}

if (require.main === module) {
  const artifact = compile();
  fs.mkdirSync(path.join(root, "build"), { recursive: true });
  fs.writeFileSync(path.join(root, "build", "CertificateRegistry.json"), JSON.stringify(artifact, null, 2));
  console.log("CertificateRegistry berhasil dikompilasi dengan solc", artifact.compiler);
}
module.exports = { compile, root, sourcePath };
