# Deployment uji Rp0 — Vercel dan Railway

Panduan ini untuk pengujian pribadi nonkomersial. Buat database Railway baru yang kosong. Jangan arahkan skrip setup E2E atau `db:seed -- --force` ke database yang berisi transaksi.

## 1. Railway — MySQL dan API

1. Buat proyek Railway Free, tambahkan layanan MySQL dengan volume persisten, lalu tambahkan layanan backend dari repo `warkop-mie-bara-backend`. Paket Free memiliki batas kredit bulanan. Periksa pemakaian sebelum setiap uji.
2. Pada MySQL Railway, buat akun aplikasi tersendiri untuk database yang diberikan Railway. Beri akun itu hak pada database tersebut, termasuk hak membuat dan mengubah tabel untuk migrasi. Simpan password di Railway Variables, bukan di repo. Akun MySQL bawaan Railway dapat digunakan untuk membuat akun aplikasi melalui `railway connect` atau klien MySQL. Backend dengan `NODE_ENV=production` menolak akun `root`.
3. Atur variables backend berikut. Gunakan *reference variables* Railway untuk `MYSQL_HOST=${{MySQL.MYSQLHOST}}`, `MYSQL_PORT=${{MySQL.MYSQLPORT}}`, dan `MYSQL_DATABASE=${{MySQL.MYSQLDATABASE}}`. Isi `MYSQL_USER` dan `MYSQL_PASSWORD` dari akun aplikasi. Isi `JWT_SECRET` acak minimal 32 karakter, `FRONTEND_ORIGIN` dengan origin Vercel yang tepat tanpa `/` di belakang, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `NODE_ENV=production`, dan `TRUST_PROXY=1`. Railway menyediakan `PORT` otomatis.
4. Set *pre-deploy command* `npm run db:migrate`, *start command* `npm start`, dan *healthcheck path* `/api/health`. Migrasi membuat skema sebelum healthcheck dijalankan. Buat domain publik HTTPS untuk backend. Respons sehat berisi `status: ok` dan `database: connected`.
5. Isi menu dan akun pertama melalui shell backend Railway (`railway ssh --service <nama-backend>`), lalu jalankan `npm run db:seed`, `npm run db:note-only`, dan `npm run staff:create`. Perintah `staff:create` meminta password secara interaktif. Jalankan `npm run db:migrate:status` untuk memastikan seluruh migrasi tercatat. Pada deployment berikutnya, migrasi hanya menerapkan perubahan yang belum tercatat. `db:seed` tanpa `--force` mempertahankan harga dan ketersediaan item lama. Jangan gunakan `db:test:setup`, karena skrip itu menghapus database uji yang ditunjuk.

## 2. Vercel — frontend

1. Impor repo `warkop-mie-bara-frontend` sebagai proyek Vite. Build command `npm run build`, output directory `dist`, Node.js 22. File `vercel.json` mengarahkan rute SPA seperti `/admin/login` dan `/status/...` ke `index.html`; berkas gambar statis tetap tersedia di `/images/menu/...`.
2. Atur `VITE_API_URL=https://<domain-backend-railway>/api` untuk environment yang dipakai. Nilai ini masuk ke bundle browser saat build, jadi deploy ulang setelah menggantinya. `VITE_PUBLIC_URL` boleh diisi origin Vercel yang akan dicetak pada QR.
3. Setelah URL Vercel tersedia, isi `FRONTEND_ORIGIN` backend dengan origin tersebut lalu redeploy backend. Buka `/api/health`, menu pelanggan, login staf, dan satu rute SPA langsung melalui refresh. Uji login pada browser target. Cookie lintas situs memakai `SameSite=None; Secure`, tetapi sebagian browser membatasi cookie pihak ketiga. Jika login tidak bertahan, gunakan domain bersama atau proxy `/api` satu origin sebelum melanjutkan uji staf.

Railway Free saat ini memberi kredit berulang $1 per bulan, 0,5 GB volume MySQL, dan layanan yang tidur saat tidak aktif. Setelah masa percobaan akun baru berakhir, pilih paket Free secara eksplisit agar tidak berpindah ke paket berbayar. Kredit habis menghentikan layanan sampai siklus berikutnya. Vercel Hobby hanya untuk penggunaan pribadi nonkomersial. Uji dengan data fiktif dan siapkan ekspor database sebelum masa percobaan/kredit habis.

Rujukan resmi, diperiksa 21 November 2026. [Railway Free](https://docs.railway.com/pricing/free-plan), [Railway MySQL](https://docs.railway.com/databases/mysql), [Railway SSH](https://docs.railway.com/cli/ssh), [Railway healthcheck](https://docs.railway.com/deployments/healthchecks), [Vercel rewrites](https://vercel.com/docs/routing/rewrites), [Vercel Hobby](https://vercel.com/docs/limits/fair-use-guidelines).
