# Market Psychology Society (MPS) — Website Publik

Website publik MPS menggunakan HTML, CSS, dan JavaScript statis serta dipublikasikan melalui GitHub Pages. Signal Bot Telegram, signal, dan analisa pasar diposisikan sebagai materi edukasi dan referensi, bukan ajakan atau saran investasi. Portal pendaftaran, layanan member, dan administrasi berjalan pada Google Apps Script Web App yang terpisah.

## URL resmi aktif

- Website MPS: https://marketpsychologysociety.github.io/mps-website/index.html
- Member Portal: https://marketpsychologysociety.github.io/mps-website/member-portal.html

## Halaman publik

- Beranda, About, Core System, Education
- Membership, Rewards, Rebate
- Join dan Konfirmasi Deposit (halaman informasi yang mengarahkan ke Portal Resmi)
- Market Pulse (preview statis; bukan dataset aktual)
- Announcement Center (prototipe publik; data demo, belum terhubung backend)
- Member Portal, Contact, Syarat & Ketentuan, dan Kebijakan Privasi

## Alur pendaftaran dan keanggotaan

1. Calon anggota mengirim pendaftaran melalui Portal Resmi MPS.
2. Sistem membuat Application Ref. Member ID belum diterbitkan pada tahap ini.
3. Calon anggota mengirim konfirmasi deposit dan bukti melalui portal. Data deposit disimpan terpisah dari sheet Database Member selama proses pemeriksaan.
4. Calon anggota menyelesaikan verifikasi Telegram.
5. Admin memeriksa data dan dapat menyetujui atau menolak pengajuan.
6. Member ID diterbitkan setelah persetujuan admin. Status member menjadi Berhasil setelah proses pengiriman dan penyimpanan PIN terkonfirmasi.

Keanggotaan memiliki dua jalur: Reguler Rp100.000 per bulan melalui QRIS MPS; atau Active IB Exness tanpa iuran bulanan selama status IB aktif dan memenuhi ketentuan MPS. Jalur Active IB mensyaratkan deposit pertama minimal Rp500.000 ke akun Exness milik anggota. Deposit bukan biaya atau pembayaran kepada MPS. Tidak ada trial gratis; pengunjung memperoleh preview publik.

## Integrasi portal

- Endpoint Google Apps Script pada `config.js` adalah alamat routing publik, bukan kredensial rahasia.
- Jangan mengubah endpoint tanpa mencocokkan URL pada Apps Script > Deploy > Manage deployments.
- Portal menggunakan `google.script.run`; halaman portal harus dibuka melalui URL Web App Apps Script.
- Pesan berhasil pada browser tidak menggantikan pemeriksaan status pada backend dan administrasi MPS.
- Website statis tidak boleh mengumpulkan password trading, password investor, OTP, PIN, token bot, atau kredensial admin.

## Keamanan dan privasi

- Data privat harus dilindungi di backend, bukan hanya dengan menyembunyikan panel pada frontend.
- Dashboard, Learning, Market Pulse, dan fungsi Admin harus memvalidasi sesi serta role di backend pada setiap permintaan.
- Bukti deposit dan materi Learning harus berada pada folder/file privat; jangan memakai tautan Drive publik.
- Tautan eksternal dengan `target="_blank"` wajib memakai `rel="noopener noreferrer"`.
- Ticker publik MPS boleh menampilkan nama asli/identitas member sesuai keputusan produk; jangan menyamarkan nama sebagai default dan jangan membuat aktivitas sosial palsu. Tampilkan hanya nama dan teks aktivitas yang aman. Jangan tampilkan nomor telepon, email, Telegram ID/username, MT5, nominal/tanggal deposit, bukti, PIN, token, atau referensi internal.
- Announcement Center saat ini adalah prototipe UI dengan data demonstrasi; tidak ada feed pengumuman, status layanan, pemenang, atau undian resmi yang terhubung. Roulette hanya animasi presentasi dan tidak menentukan hasil.
- File `google-apps-script/Code.gs` dan `google-apps-script-v2/Code.gs` adalah sumber historis/legacy di repository, bukan bukti versi backend yang sedang terpasang. Jangan deploy keduanya untuk menggantikan backend aktif tanpa audit dan persetujuan.
- Jangan menganggap file backend lokal atau isi repository sama dengan deployment Apps Script yang sedang berjalan. Verifikasi versi dari deployment dan pengujian runtime.

## Status pemeriksaan

Pemeriksaan statis dapat memastikan struktur file, sintaks, rute, dan konsistensi referensi kode. Pemeriksaan tersebut tidak membuktikan integrasi runtime Google Apps Script, Google Sheets, Google Drive, Telegram, atau perangkat Android.

Sebelum rilis produksi, lakukan:
1. Cocokkan URL dan versi deployment Apps Script.
2. Uji akses langsung tanpa sesi untuk Dashboard, Learning, dan Market Pulse; pastikan API privat menolak akses.
3. Uji pendaftaran → konfirmasi deposit → verifikasi Telegram → approval admin → penerbitan Member ID → pengiriman PIN → aktivasi.
4. Periksa izin privat spreadsheet, folder bukti, file bukti, folder Learning, file Learning, dan dataset Market Pulse.
5. Uji backup dan pemulihan, bukan hanya pembuatan salinan spreadsheet.
6. Uji navigasi, upload bukti, login, Learning, dan Market Pulse pada Android.

**Penting:** Audit statis bukan sertifikasi keamanan dan tidak boleh dilaporkan sebagai pengujian produksi yang telah berhasil.

## Status kandidat rilis MPS v4.8.2 — 1 Desember 2026

- Kandidat backend: `candidates/Code.gs`, versi internal `4.8.2`.
- Kandidat portal Apps Script: `candidates/Index.html`, penanda frontend `4.8.2`.
- Konfigurasi publik `config.js` menargetkan backend v4.8.2. Mode pratinjau masih aktif (`previewMode: true`), Public Center nonaktif, dan endpoint formulir serta deposit masih kosong.
- URL pada `webApp.endpoint` belum dinyatakan terverifikasi oleh pemilik melalui pemeriksaan `/exec?health=1`. Jangan menonaktifkan mode pratinjau atau mengaktifkan formulir sebelum pemilik memverifikasi endpoint tersebut.
- Trading Journal khusus VIP; endpoint baca dan simpan jurnal pada kandidat backend sama-sama memeriksa hak akses VIP di server.
- Kandidat belum digabung ke `main` dan belum dipasang ke deployment Apps Script produksi. Uji runtime Apps Script, Google Sheets/Drive, Telegram, dan penerimaan alur Android masih **BELUM DIUJI**.
- Netlify menggunakan branch produksi `main`; perubahan kandidat di folder backend bukan konten publik Netlify. Deploy Preview PR hanya memvalidasi hasil build situs statis, bukan menjalankan Apps Script.
- News & Review bersifat publik tanpa pengecualian akses: semua item berstatus `Published` ditampilkan ke publik tanpa memeriksa kolom `Access`. Sumber resmi disimpan sebagai `PUBLIC`; item GDELT masuk antrean `Review` (belum tampil sampai ditinjau dan dipublikasikan), dengan `Access` `PUBLIC`. Analisis premium dan VIP Briefing tetap tidak disertakan dalam endpoint News publik.
- Wheel dirilis sebagai **tahap awal v4.8.2**: undian bulanan oleh Super Admin, hasil tercatat dan tidak dapat diulang. Pengelolaan hadiah/periode/syarat/status/batas partisipasi yang lebih lengkap ditunda ke v4.8.3. Jangan menyebut fitur Wheel sudah lengkap.
