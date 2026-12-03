const $ = selector => document.querySelector(selector);
const icon = name => `<svg aria-hidden="true"><use href="/icons.svg#${name}"/></svg>`;
const safe = value => String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const panels = {
  periksa: ["Pemeriksaan", "Pemeriksaan sertifikat", "Pilih berkas asli untuk melihat status dan riwayat sertifikat."],
  kelola: ["Kelola sertifikat", "Kelola sertifikat", "Daftarkan berkas final atau cabut sertifikat yang sudah diterbitkan."],
  akses: ["Akses panitia", "Akses panitia", "Atur akun latihan yang diizinkan menerbitkan sertifikat."]
};
const statuses = {
  "VALID": ["check", "Valid", "Berkas sesuai dengan catatan penerbit dan sertifikat masih berlaku."],
  "TIDAK TERDAFTAR": ["minus", "Tidak terdaftar", "Sidik berkas ini belum ditemukan dalam registri."],
  "DICABUT": ["ban", "Dicabut", "Penerbitan tercatat, tetapi sertifikat sudah dibatalkan."]
};
const documentArt = `<svg class="doc-art" viewBox="0 0 108 86" fill="none" aria-hidden="true">
  <g transform="rotate(-10 51 44)"><rect x="20" y="16" width="58" height="58" rx="4" fill="#e5e5e5" stroke="#b9b9b9"/></g>
  <g transform="rotate(5 57 43)"><rect x="29" y="7" width="58" height="64" rx="4" fill="white" stroke="#3a3a3a" stroke-width="1.8"/>
  <path d="M39 20h20m-20 7h35m-35 6h30m-30 8h17" stroke="#9a9a9a" stroke-width="2.2" stroke-linecap="round"/>
  <path d="m65 56-2 17 8-5 7 4-2-16" fill="#ededed" stroke="#292929" stroke-width="1.6"/>
  <circle cx="71" cy="52" r="11" fill="#fff" stroke="#292929" stroke-width="1.8"/><circle cx="71" cy="52" r="7.8" stroke="#aaa"/><path d="m67 52 3 3 5-6" stroke="#222" stroke-width="1.8"/></g></svg>`;
let info, page, epoch = 0, mode = "issue", selected, busy = false;

async function api(action, body) {
  const response = await fetch("/api/" + action, body === undefined ? {} : {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Permintaan gagal.");
  return data;
}
function card(title, body, symbol) {
  return `<section class="card"><h2 class="card-head">${icon(symbol)}${title}</h2>${body}</section>`;
}
function guide(symbol, title, description) {
  return `<div class="guide"><span class="icon-box">${icon(symbol)}</span><div><h3>${title}</h3><p>${description}</p></div></div>`;
}
function fileBox() {
  return `<label class="drop" id="drop">${documentArt}<strong id="filename">Letakkan berkas di sini</strong><span class="hint" id="filehint">PDF atau berkas asli lainnya · Maks. 20 MB</span>
    <span class="pick">${icon("upload")}<span id="pick-text">Pilih berkas</span></span><input id="file" type="file" aria-label="Pilih berkas sertifikat"></label>`;
}
function button(id, label, symbol) {
  return `<button type="submit" class="primary submit" id="${id}">${icon(symbol)}${label}</button>`;
}
function privacy() {
  return `<p class="privacy">${icon("lock")}Berkas tetap di perangkat Anda.</p>`;
}
function options(index, includeAdmin = true) {
  return info.accounts.filter(a => includeAdmin || !a.admin).map(a =>
    `<option value="${a.index}" ${a.index === index ? "selected" : ""}>Akun ${a.index} · ${a.admin ? "Admin" : a.issuer ? "Panitia aktif" : "Tanpa izin penerbit"}</option>`).join("");
}
function verifyPage() {
  return `<div class="grid"><div class="stack">${card("Berkas sertifikat", `<form id="work">${fileBox()}${button("submit","Periksa sertifikat","scan")}${privacy()}</form><div id="message" role="status"></div>`, "file")}
    <div id="result" aria-live="polite"></div></div><div class="stack">${card("Panduan status", Object.values(statuses).map(s => guide(...s)).join(""), "info")}
    <section class="card sample"><div><h3>Coba sertifikat contoh</h3><p>Sertifikat Workshop Teknologi Blockchain.</p><button class="text-btn" id="sample">Periksa contoh</button></div></section></div></div>`;
}
function managePage() {
  const issue = mode === "issue";
  return `<div class="grid"><div class="stack">${card("Operasi sertifikat", `<div class="tabs" aria-label="Jenis operasi">
    <button id="issue-tab" aria-pressed="${issue}">Terbitkan</button><button id="revoke-tab" aria-pressed="${!issue}">Cabut</button></div>
    <form id="work"><label class="field">Akun pelaksana<select id="account">${options(1)}</select></label>
    ${issue ? '<label class="field">Kode kegiatan<input id="code" required maxlength="32" placeholder="Contoh: WORKSHOP-2026"></label>' : ""}
    ${fileBox()}${button("submit",issue ? "Terbitkan sertifikat" : "Cabut sertifikat",issue ? "award" : "ban")}${privacy()}</form><div id="message" role="status"></div>`, "folder")}
    <div id="result" aria-live="polite"></div></div><aside class="stack">${card("Ketentuan",issue ?
      guide("users","Panitia aktif","Gunakan akun yang memiliki izin penerbit.") + guide("file","Berkas final","Satu berkas hanya dapat didaftarkan sekali. Kode kegiatan akan terlihat oleh pemeriksa.") :
      guide("lock","Wewenang pencabutan","Gunakan akun penerbit asli yang masih aktif atau akun admin.") + guide("ban","Pencabutan permanen","Berkas yang dicabut tetap tercatat dalam riwayat."),"info")}</aside></div>`;
}
function accessPage() {
  return `<div class="grid"><div>${card("Izin penerbit", `<form id="work"><label class="field">Akun panitia<select id="account">${options(1,false)}</select></label>
    <label class="field">Izin yang diberikan<select id="enabled"><option value="true">Aktifkan penerbit</option><option value="false">Nonaktifkan penerbit</option></select></label>
    <p class="muted">Perubahan izin ditandatangani oleh akun admin 0 pada sesi latihan ini.</p>${button("submit","Simpan izin","users")}</form><div id="message" role="status"></div>`,"lock")}</div>
    <aside>${card("Daftar akun",info.accounts.map(a => `<div class="account-row"><div><strong>Akun ${a.index}</strong><small class="mono">${a.address.slice(0,8)}…${a.address.slice(-6)}</small></div><span class="pill">${a.admin ? "Admin" : a.issuer ? "Panitia aktif" : "Tanpa izin"}</span></div>`).join(""),"users")}</aside></div>`;
}
function note(message) {
  $("#message").innerHTML = `<div class="notice">${safe(message)}</div>`;
}
function receipt(label, tx) {
  $("#message").innerHTML = `<div class="notice"><strong>${label}</strong><br>Blok ${tx.block} · Gas ${safe(tx.gas)}<br><span class="mono">${safe(tx.tx)}</span></div>`;
}
function date(seconds) {
  return new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "medium" }).format(new Date(seconds * 1000));
}
function item(key, value, mono = false) {
  return `<div><dt>${key}</dt><dd${mono ? ' class="mono"' : ""}>${safe(value)}</dd></div>`;
}
function showResult(data) {
  const [symbol, label, description] = statuses[data.status];
  const log = data.history.map(e => `<div class="event"><strong>${e.event === "Issued" ? "Diterbitkan" : "Dicabut"} · Blok ${e.block}</strong>
    <span class="mono">Aktor: ${safe(e.actor)}</span><span class="mono">Transaksi: ${safe(e.tx)}</span></div>`).join("");
  $("#result").innerHTML = `<section class="card result"><h2>${icon(symbol)}${label}</h2><p class="muted">${description}</p><dl>
    ${data.issued ? item("Kegiatan",data.activity)+item("Terbit",date(data.issued))+item("Penerbit",data.issuer,true) : ""}
    ${data.revoked ? item("Dicabut",date(data.revoked)) : ""}${item("SHA-256",data.hash,true)}</dl>
    ${log ? `<details><summary>Riwayat sertifikat (${data.history.length})</summary>${log}</details>` : ""}</section>`;
}
function selectFile(file) {
  selected = undefined;
  $("#result").replaceChildren();
  $("#message").replaceChildren();
  if (file && file.size > 0 && file.size <= 20 * 1024 * 1024) selected = file;
  else note("Pilih berkas berisi data dengan ukuran maksimal 20 MB.");
  $("#filename").textContent = selected ? selected.name : "Letakkan berkas di sini";
  $("#pick-text").textContent = selected ? "Ganti berkas" : "Pilih berkas";
  $("#filehint").textContent = selected ? new Intl.NumberFormat("id-ID").format(selected.size) + " byte" : "PDF atau berkas asli lainnya · Maks. 20 MB";
}
async function digest(file) {
  const bytes = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return "0x"+Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2,"0")).join("");
}
function confirmAction(title, text) {
  const dialog = $("#confirm-dialog");
  $("#confirm-title").textContent = title;
  $("#confirm-text").textContent = text;
  dialog.returnValue = "no";
  return new Promise(resolve => {
    dialog.addEventListener("close", () => resolve(dialog.returnValue === "yes"), { once: true });
    dialog.showModal();
  });
}
function lockForm(lock) {
  busy = lock;
  for (const el of document.querySelectorAll("#page button,#page select,#page input")) el.disabled = lock;
}
async function submit(event) {
  event?.preventDefault();
  if (busy) return;
  const view = epoch;
  const target = page;
  const file = selected;
  const op = mode;
  const account = Number($("#account")?.value);
  const code = $("#code")?.value.trim();
  const enabled = $("#enabled")?.value === "true";
  if (target !== "akses" && !file) return note("Pilih berkas sertifikat terlebih dahulu.");
  if (target === "kelola" && op === "issue" && (!code || new TextEncoder().encode(code).length > 32)) return note("Isi kode kegiatan sepanjang 1 sampai 32 byte.");
  if (target === "kelola" && op === "revoke" && !await confirmAction("Cabut sertifikat?",file.name + " akan ditandai dicabut secara permanen.")) return;
  if (target === "akses" && !enabled && !await confirmAction("Nonaktifkan penerbit?","Akun " + account + " akan kehilangan izin menerbitkan dan mencabut sertifikat.")) return;
  if (view !== epoch) return;
  lockForm(true);
  $("#result")?.replaceChildren();
  note(target === "periksa" ? "Memeriksa sidik berkas…" : "Menunggu konfirmasi transaksi…");
  try {
    if (target === "akses") {
      const tx = await api("access",{ account, enabled });
      const updated = await api("info");
      info = updated;
      if (view !== epoch) return;
      render();
      $("#account").value = String(account);
      updatePermissionChoice();
      receipt("Izin panitia diperbarui.",tx);
      return;
    }
    const hash = await digest(file);
    let tx;
    if (target === "kelola") tx = await api(op,{account,hash,code});
    if (view !== epoch) return;
    if (tx) receipt(op === "issue" ? "Sertifikat diterbitkan." : "Sertifikat dicabut.",tx);
    const record = await api("verify",{hash});
    if (view !== epoch) return;
    if (!tx) $("#message").replaceChildren();
    showResult(record);
    $("#result").scrollIntoView({block:"nearest"});
  } catch (error) {
    if (view === epoch) {
      if ($("#message .notice strong")) $("#message").append(document.createTextNode("Pencatatan selesai. Periksa berkas kembali untuk membaca status."));
      else note(error.message);
    }
  } finally { if (view === epoch) lockForm(false); }
}
function updatePermissionChoice() {
  const a = info.accounts[Number($("#account").value)];
  $("#enabled").value = String(!a.issuer);
}
function render() {
  ++epoch;
  selected = undefined;
  busy = false;
  page = location.hash.slice(1);
  if (!Object.hasOwn(panels,page)) page = "periksa";
  const [name,title,lead] = panels[page];
  $("#crumb").textContent = name;
  $("#title").textContent = title;
  $("#lead").textContent = lead;
  document.title = name + " · Registri Sertifikat";
  document.querySelectorAll("[data-page]").forEach(a => {
    if (a.dataset.page === page) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current");
  });
  if (!info) return;
  $("#page").innerHTML = page === "periksa" ? verifyPage() : page === "kelola" ? managePage() : accessPage();
  $("#work").addEventListener("submit",submit);
  if (page === "akses") {
    $("#account").addEventListener("change",updatePermissionChoice);
    updatePermissionChoice();
    return;
  }
  $("#file").addEventListener("change", e => { if (e.target.files.length) selectFile(e.target.files[0]); });
  const drop = $("#drop");
  drop.addEventListener("dragover", e => {e.preventDefault(); if (!busy) drop.classList.add("drag");});
  drop.addEventListener("dragleave", () => drop.classList.remove("drag"));
  drop.addEventListener("drop",e => { e.preventDefault(); drop.classList.remove("drag"); if (!busy) selectFile(e.dataTransfer.files[0]); });
  if (page === "kelola") {
    for (const op of ["issue","revoke"]) $("#" + op + "-tab").onclick = () => { mode = op; render(); };
  } else {
    $("#sample").onclick = async () => {
      const view = epoch;
      lockForm(true);
      try {
        const response = await fetch("/contoh/sertifikat.txt");
        if (!response.ok) throw new Error("Berkas contoh belum tersedia.");
        const blob = await response.blob();
        if (view !== epoch) return;
        selectFile(new File([blob],"sertifikat.txt"));
        lockForm(false);
        await submit();
      } catch (error) { if (view === epoch) { lockForm(false); note(error.message); } }
    };
  }
}
async function init() {
  render();
  try {
    info = await api("info");
    $("#connection").textContent = "Terhubung";
    $("#connection").classList.add("online");
    $("#network-id").textContent = "Chain ID " + info.chainId;
    render();
  } catch {
    $("#connection").textContent = "Terputus";
    $("#page").innerHTML = '<section class="card"><h2>Registri belum terhubung</h2><p class="muted">Pastikan aplikasi lokal berjalan, lalu hubungkan kembali.</p><button id="retry">Hubungkan kembali</button></section>';
    $("#retry").onclick = init;
  }
}
window.addEventListener("hashchange", render);
$(".skip").onclick = event => { event.preventDefault(); $("#main").focus(); };
init();
