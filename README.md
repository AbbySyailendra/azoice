# AZoice Studio — AI Voice Generation Platform

Platform SaaS Text-to-Speech (TTS) dan manajemen Voice Persona berbahasa Indonesia bertenaga **Google Gemini 3.8 TTS** dan **FFmpeg**.

## Catatan Lingkungan Runtime

Aplikasi ini berjalan secara full-stack pada runtime **Node.js + Express + React (Vite) + SQLite (`node:sqlite`) + FFmpeg** karena lingkungan container ini tidak menyediakan PHP/Composer/MySQL. Seluruh arsitektur database relasional, autentikasi, peran (`admin` / `user`), ledger kredit atomik, antrean pemrosesan audio, serta integrasi **Google Gemini TTS** aktif dan dapat langsung dijalankan.

## Fitur Utama

1. **Autentikasi & RBAC**
   - Registrasi pengguna baru (otomatis mendapat bonus kredit awal).
   - Login dengan hash kata sandi `scrypt` dan token sesi SHA-256 di memori.
   - Formulir **Setup Admin Awal** satu kali (otomatis terkunci setelah administrator dibuat).
2. **TTS Studio & Modal Pengaturan Suara**
   - Pilihan 5 suara resmi terdokumentasi Google Gemini 3.8 TTS (`Kore`, `Zephyr`, `Puck`, `Charon`, `Fenrir`).
   - Pengurutan otomatis berdasarkan favorit dan frekuensi penggunaan per pengguna.
   - 8 gaya intonasi melalui `speech_metadata.style` native Gemini 3.8 TTS.
   - Pengatur kecepatan bicara `0.7× – 1.5×` menggunakan pemrosesan audio server **FFmpeg (`atempo`)**.
   - Arahan nuansa pitch (`Rendah`, `Normal`, `Tinggi`) melalui instruksi gaya vokal.
   - Ekspor **WAV (24kHz PCM)** dan **MP3 (128kbps)** melalui FFmpeg.
   - Antrean asinkron non-blocking dengan polling status langsung.
3. **Voice Library & Voice Personas**
   - Tab `Google Default Voices` dengan pencarian, filter gender, favorit, dan preview audio.
   - Tab `Extended Voice Library` berstatus transparan **Belum tersedia** (tanpa daftar palsu).
   - Tab `Suara Saya` untuk membuat Voice Persona aktif dan menyimpan rekaman referensi dengan bukti persetujuan pemilik suara (wajib konfirmasi hak & nama pemilik).
4. **Voice Presets & Credit Ledger**
   - Penyimpanan preset pribadi dari modal Pengaturan Suara.
   - Buku besar transaksi kredit atomik dengan `idempotency_key` untuk mencegah double charge dan pengembalian kredit otomatis apabila proses gagal.
5. **Panel Administrator**
   - Ringkasan metrik platform, manajemen pengguna & penyesuaian kredit.
   - Pemantauan kesehatan Google Gemini TTS, tombol **Uji Koneksi TTS** langsung, kebijakan retry/backoff/cooldown, dan log pemakaian API tanpa mengekspos API key ke browser.
   - Manajemen metadata suara, paket kredit, audit riwayat audio, dan pengaturan tarif.

## Konfigurasi Environment (`.env`)

- `GEMINI_API_KEY` — Kunci API Google Gemini yang dikelola di server (**Settings > Secrets**).
- `APP_URL` — URL hosting aplikasi.
- `ADMIN_BOOTSTRAP_PASSCODE` — Opsional. Kosongkan untuk memakai formulir Setup Admin Awal satu kali, atau isi untuk mengamankan endpoint pembuatan admin.

## Menjalankan Aplikasi

```bash
npm install
npm run dev
```

Build produksi:

```bash
npm run build
npm run start
```
