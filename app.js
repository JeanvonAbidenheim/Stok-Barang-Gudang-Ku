import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, setPersistence, browserSessionPersistence, signInWithEmailAndPassword, signOut, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, collection, doc, getDocs, query, where, orderBy, limit, onSnapshot, runTransaction, writeBatch, addDoc, serverTimestamp, Timestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";

const ROLES = { admin: "Admin", kepalaproduksi: "Kepala Produksi", manager: "Manager" };
const DOM = "@stok.local", DIV = ["Operasional", "Gudang"];
const app = initializeApp(firebaseConfig);
const auth = getAuth(app), db = getFirestore(app);

const $ = s => document.querySelector(s);
const h = (t, a = {}, ...k) => { const n = document.createElement(t); for (const [x, v] of Object.entries(a)) { if (x === "class") n.className = v; else if (x.startsWith("on")) n[x] = v; else if (v !== false && v != null) n.setAttribute(x, v === true ? "" : v); } n.append(...k.flat().filter(c => c != null && c !== false)); return n; };
const rp = n => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n || 0);
const nf = n => new Intl.NumberFormat("id-ID").format(n || 0);
const pad = n => String(n).padStart(2, "0");
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const toast = (m, err) => { const t = $("#toast"); t.textContent = m; t.className = "toast show" + (err ? " err" : ""); clearTimeout(toast.t); toast.t = setTimeout(() => t.className = "toast", 4500); };
const fail = e => { console.error(e); toast(e.code === "permission-denied" ? "Ditolak oleh aturan keamanan. Periksa hak akses Anda." : (e.message || "Terjadi kesalahan."), true); };

const srv = p => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error("Server tidak merespons. Pastikan Firestore Database sudah dibuat dan Rules sudah dipublish.")), 10000))]);
let me = null, items = [], txs = [], unsubs = [], view = "beranda", notified = new Set();
const isAdmin = () => me === "admin";
const lowItems = () => items.filter(i => i.aktif && i.stok <= i.stokMin);
const ICON = { box: "M21 8l-9-5-9 5v8l9 5 9-5V8zM3.3 8L12 13l8.7-5M12 13v8", swap: "M7 4L3 8l4 4M3 8h14M17 20l4-4-4-4M21 16H7", chart: "M4 20V10M10 20V4M16 20v-7M22 20H2" };
const icon = n => { const s = h("span", { class: "ico" }); s.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${ICON[n]}"/></svg>`; return s; };
function countUp() { document.querySelectorAll("[data-n]").forEach(el => { const to = +el.dataset.n, t0 = performance.now(); const step = t => { const p = Math.min(1, (t - t0) / 700); el.textContent = nf(Math.round(to * p)); if (p < 1) requestAnimationFrame(step); }; requestAnimationFrame(step); }); }
const NAV = [["beranda", "Beranda"], ["barang", "Barang"], ["transaksi", "Transaksi"], ["riwayat", "Riwayat"], ["laporan", "Laporan"], ["cadangan", "Cadangan"]];

// ---------- login (alur sama seperti Agenda Berdua) ----------
$("#loginForm").onsubmit = async e => {
  e.preventDefault();
  try {
    await setPersistence(auth, browserSessionPersistence);
    await signInWithEmailAndPassword(auth, $("#username").value.trim().toLowerCase() + DOM, $("#password").value);
    e.target.reset();
  } catch (err) { console.error(err); toast("Login gagal. Cek username dan password.", true); }
};
onAuthStateChanged(auth, user => {
  unsubs.forEach(u => u()); unsubs = []; items = []; txs = [];
  me = user ? user.email.split("@")[0] : null;
  $("#login").hidden = !!me; $("#nav").hidden = !me;
  $("#who").replaceChildren(...(me ? [`${ROLES[me] || me} `, h("a", { href: "#", class: "out", onclick: e => { e.preventDefault(); signOut(auth); } }, "Keluar")] : []));
  if (!me) { $("#view").replaceChildren(); return; }
  view = location.hash.slice(1) || "beranda";
  unsubs.push(onSnapshot(collection(db, "items"), s => { items = s.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => a.nama.localeCompare(b.nama)); refresh(); alertLow(); }, fail));
  unsubs.push(onSnapshot(query(collection(db, "transactions"), orderBy("createdAt", "desc"), limit(300)), s => { txs = s.docs.map(d => ({ id: d.id, ...d.data() })); refresh(); }, fail));
});
addEventListener("hashchange", () => { if (me) { view = location.hash.slice(1) || "beranda"; render(); } });

function refresh() { navBar(); if (view === "barang" && $("#panel")?.children.length) return; if (["beranda", "barang", "riwayat"].includes(view)) render(); }
function navBar() {
  const n = lowItems().length;
  $("#nav").replaceChildren(...NAV.filter(([k]) => k !== "cadangan" || isAdmin()).map(([k, t]) => h("a", { class: k === view ? "on" : "", href: "#" + k }, t, k === "beranda" && n ? h("span", { class: "badge" }, n) : null)));
}
function render() { navBar(); const v = V[view] || V.beranda; $("#view").replaceChildren(...[].concat(v())); countUp(); scrollTo(0, 0); }

// notifikasi stok menipis (banner + notifikasi browser selama tab terbuka)
function alertLow() {
  for (const i of lowItems()) if (!notified.has(i.id)) {
    notified.add(i.id);
    if ("Notification" in window && Notification.permission === "granted") new Notification("Stok menipis", { body: `${i.nama}: sisa ${nf(i.stok)} ${i.satuan} (minimum ${nf(i.stokMin)})` });
  }
  for (const id of [...notified]) if (!lowItems().some(i => i.id === id)) notified.delete(id);
}

const table = (head, rows, nums = []) => h("div", { class: "scroll" }, h("table", {}, h("thead", {}, h("tr", {}, head.map((t, i) => h("th", { class: nums.includes(i) ? "n" : "" }, t)))), h("tbody", {}, rows.length ? rows : h("tr", {}, h("td", { colspan: head.length }, "Belum ada data.")))));
const txRow = t => h("tr", {}, h("td", {}, t.tanggal), h("td", {}, `${t.kode} · ${t.itemNama}`), h("td", {}, h("span", { class: "tag" + (t.tipe === "keluar" ? " k" : "") }, t.tipe)), h("td", { class: "n" }, nf(t.jumlah)), h("td", { class: "n" }, rp(t.harga)), h("td", {}, t.divisi), h("td", {}, t.oleh), h("td", { class: "n" }, nf(t.stokSetelah)), h("td", {}, t.catatan || ""));
const TXH = ["Tanggal", "Barang", "Tipe", "Jumlah", "Harga", "Divisi", "Oleh", "Stok setelah", "Catatan"];

const V = {
  beranda() {
    const act = items.filter(i => i.aktif), low = lowItems(), ym = today().slice(0, 7);
    const val = act.reduce((s, i) => s + i.stok * i.harga, 0), bulan = txs.filter(t => t.tanggal.startsWith(ym)).length;
    const perm = "Notification" in window && Notification.permission === "default";
    return [h("section", { class: "hero" }, h("div", { class: "hero-in" }, h("small", {}, "GUDANG & KANTOR"), h("h1", {}, "Sistem Stok Barang"), h("p", {}, "Pantau stok, catat barang masuk dan keluar, dan unduh laporan bulanan dalam satu tempat."), h("div", { class: "cta" }, h("a", { class: "btn gold", href: "#transaksi" }, "Input Transaksi"), h("a", { class: "btn ghost", href: "#barang" }, "Lihat Barang")))),
      h("div", { class: "grid tiles up" }, [["transaksi", "swap", "Input Transaksi", "Catat barang masuk dan keluar"], ["barang", "box", "Data Barang", "Stok, harga, dan riwayat harga"], ["laporan", "chart", "Laporan Bulanan", "Unduh Excel atau PDF"]].map(([k, ic, t, d]) => h("a", { class: "tile", href: "#" + k }, icon(ic), h("b", {}, t), d))),
      h("h2", { class: "sec" }, "Ringkasan"),
      low.length ? h("div", { class: "alert" }, h("b", {}, `${low.length} barang stok menipis: `), low.map(i => `${i.nama} (${nf(i.stok)}/${nf(i.stokMin)} ${i.satuan})`).join(", "), perm ? [" ", h("button", { class: "btn sm", onclick: async () => { await Notification.requestPermission(); render(); } }, "Aktifkan notifikasi browser")] : null) : null,
      h("div", { class: "grid" }, [["Jenis barang aktif", act.length], ["Nilai persediaan", rp(val)], ["Stok menipis", low.length, low.length], ["Transaksi bulan ini", bulan]].map(([a, b, w]) => h("div", { class: "card stat" + (w ? " warn" : "") }, a, typeof b === "number" ? h("b", { "data-n": b }, "0") : h("b", {}, b)))),
      h("h2", { class: "sec" }, "Stok menipis"), table(["Kode", "Barang", "Lokasi", "Stok", "Minimum"], low.map(i => h("tr", { class: "warn" }, h("td", {}, i.kode), h("td", {}, i.nama), h("td", {}, i.lokasi), h("td", { class: "n" }, `${nf(i.stok)} ${i.satuan}`), h("td", { class: "n" }, nf(i.stokMin)))), [3, 4]),
      h("h2", { class: "sec" }, "Transaksi terakhir"), table(TXH, txs.slice(0, 8).map(txRow), [3, 4, 7])];
  },
  barang() {
    const q = h("input", { placeholder: "Cari kode, nama, atau kategori", value: V.barang.q || "", oninput: e => { V.barang.q = e.target.value; render(); const i = $("#view input"); i.focus(); i.setSelectionRange(99, 99); } });
    const f = (V.barang.q || "").toLowerCase();
    const list = items.filter(i => (i.kode + i.nama + i.kategori).toLowerCase().includes(f));
    return [h("h1", {}, "Barang"), h("div", { class: "row" }, h("label", {}, "Cari", q), isAdmin() ? h("button", { class: "btn", onclick: () => form() }, "Tambah barang") : null), h("div", { id: "panel" }),
      table(["Kode", "Barang", "Kategori", "Lokasi", "Stok", "Minimum", "Harga", "Nilai", "", ""], list.map(i => h("tr", { class: i.aktif && i.stok <= i.stokMin ? "warn" : "" }, h("td", {}, i.kode), h("td", {}, i.nama + (i.aktif ? "" : " (arsip)")), h("td", {}, i.kategori), h("td", {}, i.lokasi), h("td", { class: "n" }, `${nf(i.stok)} ${i.satuan}`), h("td", { class: "n" }, nf(i.stokMin)), h("td", { class: "n" }, rp(i.harga)), h("td", { class: "n" }, rp(i.stok * i.harga)), h("td", {}, h("button", { class: "btn alt sm", onclick: () => hist(i) }, "Riwayat harga")), h("td", {}, isAdmin() ? h("button", { class: "btn sm", onclick: () => form(i) }, "Ubah") : null))), [4, 5, 6, 7])];
  },
  transaksi() {
    const act = items.filter(i => i.aktif);
    const tipe = h("select", { id: "tipe", onchange: () => $("#divw").hidden = $("#tipe").value !== "keluar" }, h("option", { value: "masuk" }, "Barang masuk"), h("option", { value: "keluar" }, "Barang keluar (pemakaian)"));
    const f = h("form", { class: "f", onsubmit: submitTx }, h("label", {}, "Jenis", tipe),
      h("label", {}, "Barang", h("select", { id: "item", required: true }, h("option", { value: "" }, "Pilih barang"), act.map(i => h("option", { value: i.id }, `${i.kode} · ${i.nama} (stok ${nf(i.stok)} ${i.satuan})`)))),
      h("label", {}, "Jumlah", h("input", { id: "jml", type: "number", min: "1", step: "1", required: true })),
      h("label", { id: "divw", hidden: true }, "Divisi pengguna", h("select", { id: "div" }, DIV.map(d => h("option", {}, d)))),
      h("label", {}, "Tanggal", h("input", { id: "tgl", type: "date", value: today(), required: true })),
      h("label", {}, "Catatan", h("input", { id: "cat", maxlength: "200" })), h("button", { class: "btn" }, "Simpan transaksi"));
    return [h("h1", {}, "Input Transaksi"), h("div", { class: "card" }, f), h("p", {}, "Harga dicatat sesuai harga barang saat ini. Perubahan harga dilakukan Admin di menu Barang.")];
  },
  riwayat() {
    const t = V.riwayat.t || "", q = (V.riwayat.q || "").toLowerCase();
    const list = txs.filter(x => (!t || x.tipe === t) && (x.kode + x.itemNama + x.oleh + x.divisi + x.catatan).toLowerCase().includes(q));
    return [h("h1", {}, "Riwayat Transaksi"), h("div", { class: "row" }, h("label", {}, "Jenis", h("select", { onchange: e => { V.riwayat.t = e.target.value; render(); } }, [["", "Semua"], ["masuk", "Masuk"], ["keluar", "Keluar"]].map(([v, l]) => h("option", { value: v, selected: v === t }, l)))), h("label", {}, "Cari", h("input", { value: V.riwayat.q || "", oninput: e => { V.riwayat.q = e.target.value; render(); const i = $("#view .row input"); i.focus(); i.setSelectionRange(99, 99); } }))),
      table(TXH, list.map(txRow), [3, 4, 7]), h("p", {}, "Menampilkan hingga 300 transaksi terbaru. Riwayat lengkap ada di laporan bulanan dan cadangan.")];
  },
  laporan() {
    const m = h("input", { id: "bln", type: "month", value: today().slice(0, 7) });
    const out = h("div", { id: "rep" });
    const go = async fmt => { try { const r = await report(m.value); if (fmt === "xlsx") xlsx(r); else if (fmt === "pdf") pdf(r); else out.replaceChildren(table(["Kode", "Barang", "Awal", "Masuk", "Keluar", "Akhir", "Nilai akhir"], r.rows.map(x => h("tr", {}, h("td", {}, x[0]), h("td", {}, x[1]), ...x.slice(3, 7).map(v => h("td", { class: "n" }, nf(v))), h("td", { class: "n" }, rp(x[8])))), [2, 3, 4, 5, 6]), h("p", {}, `Masuk: ${rp(r.nilaiMasuk)} · Keluar: ${rp(r.nilaiKeluar)} · Persediaan akhir: ${rp(r.nilaiAkhir)}`)); } catch (e) { fail(e); } };
    return [h("h1", {}, "Laporan Bulanan"), h("div", { class: "row" }, h("label", {}, "Bulan", m), h("button", { class: "btn alt", onclick: () => go("lihat") }, "Tampilkan"), h("button", { class: "btn", onclick: () => go("xlsx") }, "Unduh Excel"), h("button", { class: "btn", onclick: () => go("pdf") }, "Unduh PDF")), out, h("p", {}, "Nilai persediaan dihitung memakai harga barang saat ini.")];
  },
  cadangan() {
    if (!isAdmin()) return [h("h1", {}, "Cadangan"), h("p", {}, "Hanya Admin yang dapat mengakses menu ini.")];
    const file = h("input", { type: "file", accept: "application/json" });
    return [h("h1", {}, "Cadangan dan Pemulihan"), h("div", { class: "card" }, h("h2", {}, "Unduh cadangan"), h("p", {}, "Berisi seluruh barang, transaksi, dan riwayat harga dalam satu berkas JSON."), h("button", { class: "btn", onclick: backup }, "Unduh cadangan")),
      h("div", { class: "card" }, h("h2", {}, "Pulihkan data"), h("p", {}, "Barang ditimpa sesuai cadangan. Transaksi dan riwayat harga yang hilang ditambahkan kembali; yang sudah ada tidak diubah."), file, h("p", {}, h("button", { class: "btn bad", onclick: () => restore(file.files[0]) }, "Pulihkan")))];
  }
};

// ---------- barang ----------
function form(i) {
  const v = k => i ? i[k] : "";
  const f = h("form", { class: "f", onsubmit: e => saveItem(e, i) },
    h("label", {}, "Kode", h("input", { name: "kode", value: v("kode"), maxlength: "30", required: true })), h("label", {}, "Nama", h("input", { name: "nama", value: v("nama"), maxlength: "100", required: true })),
    h("label", {}, "Kategori", h("input", { name: "kategori", value: v("kategori"), maxlength: "50" })), h("label", {}, "Satuan", h("input", { name: "satuan", value: v("satuan"), maxlength: "20", required: true })),
    h("label", {}, "Lokasi", h("select", { name: "lokasi" }, ["Gudang", "Kantor"].map(x => h("option", { selected: v("lokasi") === x }, x)))),
    h("label", {}, "Stok minimum", h("input", { name: "stokMin", type: "number", min: "0", value: v("stokMin") || 0, required: true })),
    h("label", {}, "Harga satuan (Rp)", h("input", { name: "harga", type: "number", min: "0", value: v("harga") || 0, required: true })),
    i ? h("label", {}, "Status", h("select", { name: "aktif" }, h("option", { value: "1", selected: i.aktif }, "Aktif"), h("option", { value: "0", selected: !i.aktif }, "Arsip"))) : h("label", {}, "Stok awal", h("input", { name: "stok", type: "number", min: "0", value: "0", required: true })),
    h("button", { class: "btn" }, "Simpan"), h("button", { class: "btn alt", type: "button", onclick: () => $("#panel").replaceChildren() }, "Batal"));
  $("#panel").replaceChildren(h("div", { class: "card" }, h("h2", {}, i ? "Ubah barang" : "Tambah barang"), f));
  $("#panel").scrollIntoView({ behavior: "smooth" });
}
async function saveItem(e, i) {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target)), harga = Number(d.harga), now = serverTimestamp();
  if (!i && items.some(x => x.kode.toLowerCase() === d.kode.trim().toLowerCase())) return toast("Kode barang sudah dipakai.", true);
  try {
    const data = { kode: d.kode.trim(), nama: d.nama.trim(), kategori: d.kategori.trim(), satuan: d.satuan.trim(), lokasi: d.lokasi, stokMin: Number(d.stokMin), harga, updatedAt: now };
    const b = writeBatch(db);
    if (i) {
      b.update(doc(db, "items", i.id), { ...data, aktif: d.aktif === "1" });
      if (harga !== i.harga) b.set(doc(collection(db, "priceHistory")), { itemId: i.id, itemNama: i.nama, hargaLama: i.harga, hargaBaru: harga, oleh: me, createdAt: now });
    } else b.set(doc(collection(db, "items")), { ...data, stok: Number(d.stok), aktif: true, createdAt: now });
    await srv(b.commit()); $("#panel").replaceChildren(); render(); toast("Barang tersimpan di server.");
  } catch (err) { fail(err); }
}
async function hist(i) {
  try {
    const s = await getDocs(query(collection(db, "priceHistory"), where("itemId", "==", i.id)));
    const r = s.docs.map(d => d.data()).sort((a, b) => b.createdAt.toMillis() - a.createdAt.toMillis());
    $("#panel").replaceChildren(h("div", { class: "card" }, h("h2", {}, `Riwayat harga: ${i.nama}`), h("p", {}, `Harga sekarang ${rp(i.harga)}`), table(["Waktu", "Harga lama", "Harga baru", "Oleh"], r.map(x => h("tr", {}, h("td", {}, x.createdAt.toDate().toLocaleString("id-ID")), h("td", { class: "n" }, rp(x.hargaLama)), h("td", { class: "n" }, rp(x.hargaBaru)), h("td", {}, x.oleh))), [1, 2])));
    $("#panel").scrollIntoView({ behavior: "smooth" });
  } catch (err) { fail(err); }
}

// ---------- transaksi ----------
async function submitTx(e) {
  e.preventDefault();
  const tipe = $("#tipe").value, id = $("#item").value, jml = Number($("#jml").value);
  if (!id || !Number.isInteger(jml) || jml < 1) return toast("Lengkapi barang dan jumlah (bilangan bulat).", true);
  try {
    await srv(runTransaction(db, async t => {
      const ref = doc(db, "items", id), s = await t.get(ref), it = s.data();
      if (!it || !it.aktif) throw new Error("Barang tidak tersedia.");
      const after = tipe === "masuk" ? it.stok + jml : it.stok - jml;
      if (after < 0) throw new Error(`Stok tidak cukup. Sisa ${nf(it.stok)} ${it.satuan}.`);
      t.update(ref, { stok: after, updatedAt: serverTimestamp() });
      t.set(doc(collection(db, "transactions")), { itemId: id, itemNama: it.nama, kode: it.kode, tipe, jumlah: jml, harga: it.harga, divisi: tipe === "keluar" ? $("#div").value : "-", catatan: $("#cat").value.trim(), oleh: me, tanggal: $("#tgl").value, stokSetelah: after, createdAt: serverTimestamp() });
    }));
    toast("Transaksi tersimpan di server."); render();
  } catch (err) { fail(err); }
}

// ---------- laporan ----------
async function report(bln) {
  if (!/^\d{4}-\d{2}$/.test(bln)) throw new Error("Pilih bulan terlebih dahulu.");
  const s = await getDocs(query(collection(db, "transactions"), where("tanggal", ">=", bln + "-01")));
  const all = s.docs.map(d => d.data()), end = bln + "-31", inM = all.filter(t => t.tanggal <= end).sort((a, b) => a.tanggal.localeCompare(b.tanggal));
  const sign = t => t.tipe === "masuk" ? t.jumlah : -t.jumlah;
  const rows = items.map(i => {
    const mine = inM.filter(t => t.itemId === i.id), masuk = mine.filter(t => t.tipe === "masuk").reduce((a, t) => a + t.jumlah, 0), keluar = mine.filter(t => t.tipe === "keluar").reduce((a, t) => a + t.jumlah, 0);
    const akhir = i.stok - all.filter(t => t.itemId === i.id && t.tanggal > end).reduce((a, t) => a + sign(t), 0);
    return [i.kode, i.nama, i.satuan, akhir - masuk + keluar, masuk, keluar, akhir, i.harga, akhir * i.harga];
  }).filter(r => r[3] || r[4] || r[5] || r[6]);
  const nilai = tp => inM.filter(t => t.tipe === tp).reduce((a, t) => a + t.jumlah * t.harga, 0);
  const perDiv = DIV.map(d => [d, inM.filter(t => t.tipe === "keluar" && t.divisi === d).reduce((a, t) => a + t.jumlah * t.harga, 0)]);
  return { bln, rows, tx: inM.map(t => [t.tanggal, t.kode, t.itemNama, t.tipe, t.jumlah, t.harga, t.divisi, t.oleh, t.catatan]), nilaiMasuk: nilai("masuk"), nilaiKeluar: nilai("keluar"), nilaiAkhir: rows.reduce((a, r) => a + r[8], 0), perDiv };
}
const HR = ["Kode", "Barang", "Satuan", "Stok awal", "Masuk", "Keluar", "Stok akhir", "Harga", "Nilai akhir"], HT = ["Tanggal", "Kode", "Barang", "Tipe", "Jumlah", "Harga", "Divisi", "Oleh", "Catatan"];
function xlsx(r) {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([[`Laporan Stok Bulanan ${r.bln}`], ["Nilai masuk", r.nilaiMasuk], ["Nilai keluar", r.nilaiKeluar], ...r.perDiv.map(d => [`Pemakaian divisi ${d[0]}`, d[1]]), ["Nilai persediaan akhir", r.nilaiAkhir], [], HR, ...r.rows]), "Ringkasan");
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([HT, ...r.tx]), "Transaksi");
  XLSX.writeFile(wb, `laporan-stok-${r.bln}.xlsx`);
}
function pdf(r) {
  const d = new jspdf.jsPDF({ orientation: "landscape", format: "a4" });
  d.setFontSize(14); d.text(`Laporan Stok Bulanan ${r.bln}`, 14, 14); d.setFontSize(10);
  d.text(`Nilai masuk: ${rp(r.nilaiMasuk)}   Nilai keluar: ${rp(r.nilaiKeluar)}   ${r.perDiv.map(x => `Divisi ${x[0]}: ${rp(x[1])}`).join("   ")}   Persediaan akhir: ${rp(r.nilaiAkhir)}`, 14, 21);
  d.autoTable({ startY: 26, head: [HR], body: r.rows.map(x => [...x.slice(0, 7).map((v, i) => i > 2 ? nf(v) : v), rp(x[7]), rp(x[8])]), styles: { fontSize: 8 }, headStyles: { fillColor: [11, 42, 91] } });
  d.autoTable({ head: [HT], body: r.tx.map(x => [...x.slice(0, 5), rp(x[5]), ...x.slice(6)]), styles: { fontSize: 8 }, headStyles: { fillColor: [11, 42, 91] } });
  d.save(`laporan-stok-${r.bln}.pdf`);
}

// ---------- cadangan ----------
const KOL = ["items", "transactions", "priceHistory"];
const conv = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v instanceof Timestamp ? { __ts: v.toMillis() } : v]));
const back = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v && typeof v === "object" && "__ts" in v ? Timestamp.fromMillis(v.__ts) : v]));
async function backup() {
  try {
    const data = { versi: 1, dibuat: new Date().toISOString() };
    for (const k of KOL) data[k] = (await getDocs(collection(db, k))).docs.map(d => ({ id: d.id, ...conv(d.data()) }));
    const a = h("a", { href: URL.createObjectURL(new Blob([JSON.stringify(data)], { type: "application/json" })), download: `cadangan-stok-${today()}.json` });
    a.click(); URL.revokeObjectURL(a.href); toast("Cadangan diunduh.");
  } catch (e) { fail(e); }
}
async function restore(f) {
  if (!f) return toast("Pilih berkas cadangan terlebih dahulu.", true);
  try {
    const data = JSON.parse(await f.text());
    if (data.versi !== 1 || KOL.some(k => !Array.isArray(data[k]) || data[k].some(x => typeof x.id !== "string" || x.id.includes("/")))) throw new Error("Berkas cadangan tidak valid.");
    if (!confirm(`Pulihkan ${data.items.length} barang, ${data.transactions.length} transaksi, dan ${data.priceHistory.length} riwayat harga?`)) return;
    const ops = [];
    for (const x of data.items) ops.push(["items", x]);
    for (const k of ["transactions", "priceHistory"]) { const have = new Set((await getDocs(collection(db, k))).docs.map(d => d.id)); for (const x of data[k]) if (!have.has(x.id)) ops.push([k, x]); }
    for (let n = 0; n < ops.length; n += 400) { const b = writeBatch(db); for (const [k, { id, ...rest }] of ops.slice(n, n + 400)) b.set(doc(db, k, id), back(rest)); await b.commit(); }
    toast(`Pemulihan selesai (${ops.length} dokumen).`);
  } catch (e) { fail(e); }
}
