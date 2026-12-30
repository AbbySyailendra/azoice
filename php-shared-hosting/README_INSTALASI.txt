======================================================================
AZOICE STUDIO — PANDUAN INSTALASI SHARED HOSTING (PHP 8.0+ & MySQL)
======================================================================

Paket ini dirancang TANPA Composer, TANPA Node.js, dan TANPA FFmpeg,
sehingga siap diunggah langsung ke shared hosting (cPanel / Plesk / DirectAdmin).

PERSYARATAN HOSTING:
- PHP versi 8.0 atau lebih baru
- Ekstensi PHP: pdo_mysql, curl, mbstring, json (umumnya aktif default)
- Database MySQL 5.7+ / 8.0+ atau MariaDB 10.3+
- SSL/HTTPS aktif (disarankan untuk keamanan cookie sesi)

LANGKAH INSTALASI DI CPANEL:
1. Buat database MySQL baru di menu "MySQL Databases":
   - Catat Nama Database, Username Database, dan Password.
   - Pastikan user memiliki hak "ALL PRIVILEGES" ke database tersebut.

2. Import database via phpMyAdmin:
   - Buka phpMyAdmin, pilih database yang baru dibuat.
   - Masuk ke tab "Import", pilih file `schema.sql`, lalu klik Go/Import.
   - Otomatis membuat semua tabel + 35 suara resmi Google Gemini TTS
     (19 pria, 16 wanita, 16 berwibawa, 6 Indonesia Asli id-ID).

3. Upload semua isi folder `php-shared-hosting/` ke `public_html/`
   (atau folder subdomain Anda, misal `public_html/azoice/`).
   - Pastikan file `.htaccess` dan `storage/.htaccess` ikut terunggah.
   - Pastikan folder `storage/` memiliki permission writable (750 atau 755).

4. Edit file `config.php`:
   - Isi `host`, `name`, `user`, `pass` sesuai database cPanel Anda.
   - Opsional: isi `gemini_api_key` di `config.php`, atau isi nanti
     melalui menu Panel Admin setelah Anda login.

5. Buka domain Anda di browser:
   - Akun PERTAMA yang mendaftar otomatis menjadi ADMINISTRATOR.
   - Masuk ke menu "Admin" untuk mengisi/memperbarui Google Gemini API Key,
     mengatur bonus kredit, batas karakter, dan melihat log penggunaan API.

CATATAN PENTING:
- Kecepatan bicara (0.7x–1.5x) diterapkan saat pemutaran di browser
  (HTML5 audio playbackRate) karena shared hosting umumnya tidak menyediakan FFmpeg.
- File audio hasil generate disimpan privat di `storage/audio/files/`
  dan hanya dapat diputar/diunduh oleh pemiliknya atau Admin melalui `api.php`.
- Pastikan Google Gemini API Key Anda memiliki kuota aktif di Google AI Studio
  (https://aistudio.google.com/apikey).
