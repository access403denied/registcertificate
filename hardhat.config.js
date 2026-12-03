const { Wallet } = require("ethers");

module.exports = {
  solidity: "0.8.24",
  networks: {
    hardhat: {
      chainId: 31337,
      throwOnTransactionFailures: false,
      // Akun latihan baru untuk setiap node. Seed hanya hidup di memori proses.
      accounts: { mnemonic: Wallet.createRandom().mnemonic.phrase, count: 5 }
    }
  }
};
