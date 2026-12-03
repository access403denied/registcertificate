# Registri Sertifikat Digital

Sistem lokal untuk memeriksa, menerbitkan, dan mencabut sertifikat kegiatan. Misalnya, HR menerima PDF dari peserta workshop. HR cukup memilih PDF tersebut di halaman **Pemeriksaan** untuk mengetahui apakah berkas cocok dengan catatan panitia dan masih berlaku. Browser menghitung sidik SHA-256 di perangkat pengguna. Yang dikirim ke server untuk pemeriksaan hanya sidik berkas.

<a href="docs/pemeriksaan.jpg"><img src="docs/pemeriksaan.jpg" alt="Halaman pemeriksaan sertifikat pada browser" height="200"></a>

## Menjalankan aplikasi

Gunakan Node.js seri 22 versi 22.13 atau lebih baru. Jika menggunakan ZIP, ekstrak seluruh isinya terlebih dahulu.

**Di Windows**, buka folder utama proyek dan klik dua kali berkas launcher berekstensi `.cmd`. Saat pertama kali dijalankan, launcher memasang dependensi dengan npm sehingga membutuhkan internet. Setelah registri siap, browser akan terbuka. Biarkan jendela launcher tetap terbuka selama memakai aplikasi.

**Melalui terminal:** buka folder yang berisi `package.json`, lalu jalankan:

```sh
npm ci
npm start
```

Buka [Registri Sertifikat Digital di browser](http://127.0.0.1:4173). Server otomatis membuat blockchain lokal, mengompilasi serta memasang kontrak, mengaktifkan akun panitia 1, dan menerbitkan satu sertifikat latihan. Untuk membuka aplikasi lagi selama server aktif, cukup buka kembali alamat tersebut. Port alternatif dapat diatur dengan variabel lingkungan `PORT`.

## Demo pertama

1. **Periksa contoh.** Di **Pemeriksaan**, klik **Periksa contoh**. Statusnya **Valid** dengan kode kegiatan `WORKSHOP-2026`. Buka **Riwayat sertifikat** untuk melihat transaksi penerbitan.

   <a href="docs/hasil-valid.jpg"><img src="docs/hasil-valid.jpg" alt="Hasil pemeriksaan sertifikat Workshop Teknologi Blockchain dengan status Valid" height="200"></a>

2. **Bandingkan dua berkas.** Pilih `examples/sertifikat-diubah.txt`, lalu klik **Periksa sertifikat**. Pada sesi baru hasilnya **Tidak terdaftar**. Nomor dokumennya berbeda satu digit dari sertifikat contoh. Anda juga bisa menyeret berkas ke area pilihan. Batas ukuran per berkas adalah 20 MiB.
3. **Terbitkan sertifikat sendiri.** Di **Kelola sertifikat → Terbitkan**, pilih akun 1, isi kode kegiatan, lalu pilih PDF final milik Anda. Klik **Terbitkan sertifikat**. Setelah transaksi terkonfirmasi, aplikasi menampilkan hash transaksi, blok, gas, dan status. Satu kontrak mengelola banyak sertifikat.
4. **Lihat dampak pencabutan.** Masuk ke **Kelola sertifikat → Cabut**, pilih akun panitia penerbit dan berkas yang sama. Periksa nama berkas lalu konfirmasi. Status menjadi **Dicabut**. Riwayat mencatat penerbitan dan pencabutan.

   <a href="docs/pencabutan.jpg"><img src="docs/pencabutan.jpg" alt="Status Dicabut beserta riwayat penerbitan dan pencabutan sertifikat" height="200"></a>

5. **Atur panitia lain.** Di **Akses panitia**, pilih akun 2 dan **Aktifkan penerbit**, lalu **Simpan izin**. Akun 2 kini bisa menerbitkan berkas baru. Menonaktifkan izin menghentikan penerbitan dan pencabutan oleh akun tersebut. Sertifikat yang telah diterbitkan tetap dapat diperiksa.

   <a href="docs/akses-panitia.jpg"><img src="docs/akses-panitia.jpg" alt="Halaman Akses panitia setelah admin memperbarui izin penerbit" height="200"></a>

| Status | Arti |
|---|---|
| Valid | Berkas persis sama dengan yang didaftarkan dan masih aktif. Identitas orang yang menyerahkan berkas perlu diperiksa tersendiri. |
| Tidak terdaftar | Sidik berkas belum tercatat di sesi ini. Periksa apakah PDF telah disunting atau diekspor ulang. |
| Dicabut | Sertifikat pernah diterbitkan. Admin atau penerbit asli yang masih aktif telah membatalkannya. |

## Stack dan alur data

| Komponen | Tanggung jawab |
|---|---|
| HTML, CSS, JavaScript, ikon SVG | Menampilkan antarmuka monokrom yang menyesuaikan ukuran layar. Web Crypto menghitung SHA-256 di browser. |
| Node.js, HTTP lokal | Menyajikan aset web dan API, memvalidasi permintaan, mengirim transaksi, serta mengembalikan status dan event. |
| ethers.js 6.15.0 | Menghubungkan API ke akun dan kontrak, membaca data, serta menunggu konfirmasi transaksi. |
| Hardhat Network 2.26.3 | Menjalankan EVM dan akun latihan di dalam proses server, dengan chain ID 31337. |
| Solidity dan solc 0.8.24 | Mendefinisikan serta mengompilasi kontrak registri menjadi ABI dan bytecode. |
| Node test runner | Menguji interaksi HTTP, kontrak, dan pembacaan event di jaringan uji terisolasi. |

```mermaid
flowchart LR
    A[Berkas peserta] --> B[Browser menghitung SHA-256]
    B -->|Hash| C[API lokal]
    C --> D[Kontrak di Hardhat Network]
    D -->|Status dan riwayat| C
    C -->|Hasil verifikasi| B
```

### Kontrak sertifikat dalam format .sol

Sumbernya ada di [contracts/CertificateRegistry.sol](contracts/CertificateRegistry.sol). Berkas Solidity menyimpan aturan untuk semua sertifikat. Panitia menyiapkan PDF peserta secara terpisah. Dalam kontrak, `setIssuer` mengelola izin, `issue` mendaftarkan hash, `verifyByHash` membaca status, dan `revoke` mencabut sertifikat. Rekaman menyimpan hash sebagai kunci, penerbit, kode kegiatan, waktu, dan status.

Untuk mengembangkan kontrak, edit sumber `.sol`, jalankan `npm run compile`, lalu `npm test`. Compiler menghasilkan `build/CertificateRegistry.json` berisi ABI dan bytecode. Saat server dimulai kembali, aplikasi mengompilasi dan memasang kontrak dari sumber terbaru.

## Pengujian dan batas demo

Jalankan `npm test` untuk mengulang 13 pengujian integrasi HTTP dan EVM. Cakupannya meliputi penerbitan, duplikasi, status berkas asing, batas kode kegiatan, perubahan akses, penolakan pencabutan oleh pihak lain, riwayat event, serta permintaan lintas origin. Setiap kasus memakai snapshot jaringan uji sendiri. Lihat [kode pengujian](tests/) dan [hasil JUnit](docs/junit.xml).

| Hal yang perlu diketahui | Dampaknya dalam demo |
|---|---|
| Akun dikelola oleh node latihan | Pemilihan akun mensimulasikan peran. Pengguna di komputer tersebut juga bisa membuka menu admin. Gunakan pada komputer tepercaya. |
| Node menyimpan state di memori | Memuat ulang browser mempertahankan catatan. Menghentikan proses server dengan Ctrl+C mengakhiri sesi. Saat dimulai lagi, hanya contoh awal yang diterbitkan otomatis. |
| Perubahan isi dokumen mengubah hash | Gunakan berkas final yang sama. Menyimpan ulang PDF dapat membuatnya berstatus tidak terdaftar. |
| Data kontrak bisa dibaca | Gunakan kode kegiatan umum. Nama peserta dan isi PDF tetap berada dalam berkas yang dibagikan peserta. |

## Kredit dan pembagian peran

| Anggota kelompok | NPM | Lingkup tanggung jawab proyek |
|---|---|---|
| Irfan Riyanto | 6623600070 | Kontrak Solidity, otorisasi, dan riwayat perubahan status. |
| Gusti Ayu | 6623600005 | Antarmuka aplikasi dan integrasi Web3 untuk operasi sertifikat. |
| Rizka Ni’matul Maula | 6625600119 | Pengujian fungsi, kontrol akses, dan analisis keamanan. |
| Nuno Rizki | 6626600056 | Deployment lokal, dokumentasi, dan panduan demo. |
