# Sistem Stok Barang (Gudang & Kantor)
HTML/CSS/Vanilla JS + Firebase (Auth + Firestore), siap deploy ke Netlify. Pustaka Excel/PDF sudah disertakan di `vendor/` (tanpa CDN).

## Akun dan hak akses
Login memakai username (sama seperti Agenda Berdua). Buat 3 akun di Firebase Authentication > Users (Email/Password):
| Username | Email di Firebase | Hak akses |
|---|---|---|
| admin | admin@stok.local | Semua, plus kelola barang, harga, cadangan/pemulihan |
| kepalaproduksi | kepalaproduksi@stok.local | Input barang masuk/keluar, lihat riwayat dan laporan |
| manager | manager@stok.local | Sama dengan kepala produksi |

## Setup
1. Firebase Console: buat project, aktifkan **Email/Password**, buat 3 akun di atas, matikan **Enable create (sign-up)** di Authentication > Settings > User actions.
2. Buat **Firestore Database**, tab Rules: tempel `firestore.rules`, Publish.
3. Salin config web app ke `firebase-config.js`.
4. Push ke GitHub, lalu di Netlify: lihat panduan di chat (tanpa build command, publish directory titik).
5. (Disarankan) Opsional: pembatasan API key di Google Cloud Console.

## Catatan
- Notifikasi stok menipis: banner dan lencana di menu, plus notifikasi browser **selama tab terbuka** (push saat aplikasi tertutup butuh server/Cloud Functions berbayar).
- Transaksi dan riwayat harga tidak bisa diubah atau dihapus (jejak audit). Barang hanya bisa diarsipkan.
- Kode barang diisi manual saat tambah barang. Stok awal hanya saat barang dibuat; selanjutnya lewat transaksi.
