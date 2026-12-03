// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/// @notice Registri sidik SHA-256 sertifikat kegiatan. Berkas asli disimpan pemegang.
contract CertificateRegistry {
    enum Status { Unknown, Valid, Revoked }

    struct Certificate {
        address issuer;
        uint64 issuedAt;
        Status status;
        uint64 revokedAt;
        string activityCode;
    }

    address public immutable admin;
    mapping(address => bool) public issuers;
    mapping(bytes32 => Certificate) private certificates;

    event IssuerChanged(address indexed issuer, bool enabled);
    event Issued(bytes32 indexed digest, address indexed issuer, string activityCode);
    event Revoked(bytes32 indexed digest, address indexed actor);

    error AdminOnly();
    error IssuerOnly();
    error InvalidAddress();
    error UnchangedRole();
    error EmptyDigest();
    error InvalidCodeLength();
    error AlreadyRegistered();
    error UnknownCertificate();
    error AlreadyRevoked();
    error CannotRevoke();

    constructor() {
        admin = msg.sender;
    }

    /// @notice Admin mengaktifkan atau menonaktifkan panitia.
    function setIssuer(address account, bool enabled) external {
        if (msg.sender != admin) revert AdminOnly();
        if (account == address(0)) revert InvalidAddress();
        if (issuers[account] == enabled) revert UnchangedRole();
        issuers[account] = enabled;
        emit IssuerChanged(account, enabled);
    }

    /// @param activityCode Kode kegiatan publik, 1 sampai 32 byte UTF-8.
    function issue(bytes32 digest, string calldata activityCode) external {
        if (!issuers[msg.sender]) revert IssuerOnly();
        if (digest == bytes32(0)) revert EmptyDigest();
        uint256 length = bytes(activityCode).length;
        if (length == 0 || length > 32) revert InvalidCodeLength();
        if (certificates[digest].status != Status.Unknown) revert AlreadyRegistered();
        certificates[digest] = Certificate(msg.sender, uint64(block.timestamp), Status.Valid, 0, activityCode);
        emit Issued(digest, msg.sender, activityCode);
    }

    /// @notice Admin atau penerbit asli yang masih aktif dapat mencabut satu kali.
    function revoke(bytes32 digest) external {
        Certificate storage record = certificates[digest];
        if (record.status == Status.Unknown) revert UnknownCertificate();
        if (msg.sender != admin && (msg.sender != record.issuer || !issuers[msg.sender])) revert CannotRevoke();
        if (record.status == Status.Revoked) revert AlreadyRevoked();
        record.status = Status.Revoked;
        record.revokedAt = uint64(block.timestamp);
        emit Revoked(digest, msg.sender);
    }

    /// @notice Siapa pun dapat membaca status; hash asing menghasilkan Unknown.
    function verifyByHash(bytes32 digest) external view returns (Certificate memory) {
        if (digest == bytes32(0)) revert EmptyDigest();
        return certificates[digest];
    }
}
