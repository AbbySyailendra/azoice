<?php
declare(strict_types=1);

/**
 * AZoice Studio — Konfigurasi Shared Hosting (PHP 8.0+ & MySQL)
 *
 * Isi kredensial database MySQL dari cPanel Anda dan masukkan
 * Google Gemini API Key yang didapat dari https://aistudio.google.com/apikey
 *
 * PENTING: Jangan membagikan file ini atau mengunggahnya ke repositori publik.
 */

return [
    'app_name' => 'AZoice Studio',
    'app_tagline' => 'AI Voice Generation Platform',

    // Kredensial MySQL cPanel
    'db' => [
        'host' => getenv('DB_HOST') ?: 'localhost',
        'port' => (int) (getenv('DB_PORT') ?: 3306),
        'name' => getenv('DB_NAME') ?: 'nama_database_anda',
        'user' => getenv('DB_USER') ?: 'user_database_anda',
        'pass' => getenv('DB_PASS') ?: 'password_database_anda',
        'charset' => 'utf8mb4',
    ],

    // Google Gemini API Key (server-side only, tidak pernah dikirim ke browser)
    // Bisa juga diisi melalui Panel Admin setelah login.
    'gemini_api_key' => getenv('GEMINI_API_KEY') ?: '',

    // Direktori penyimpanan file audio privat (relatif terhadap root aplikasi)
    'storage_dir' => __DIR__ . '/storage/audio',

    // Default kredit bonus untuk pendaftar baru
    'signup_bonus_credits' => 5000,
    'credits_per_char' => 1,
    'min_credits_per_gen' => 10,
    'max_chars_per_gen' => 3000,
];
