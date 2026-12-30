-- =====================================================================
-- AZoice Studio — Skema Database MySQL (Shared Hosting / phpMyAdmin)
-- Kompatibel: MySQL 5.7+ / MySQL 8.0+ / MariaDB 10.3+
-- =====================================================================

SET NAMES utf8mb4;
SET time_zone = '+07:00';

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  name VARCHAR(120) NOT NULL,
  email VARCHAR(190) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  credits_balance INT NOT NULL DEFAULT 0,
  total_chars_used BIGINT NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS voices (
  id VARCHAR(60) NOT NULL PRIMARY KEY,
  provider VARCHAR(40) NOT NULL DEFAULT 'google_gemini_tts',
  voice_key VARCHAR(80) NOT NULL UNIQUE,
  display_name VARCHAR(120) NOT NULL,
  gender ENUM('female', 'male') NOT NULL,
  description TEXT NOT NULL,
  recommended_style VARCHAR(40) NOT NULL DEFAULT 'Natural',
  language_support VARCHAR(60) NOT NULL DEFAULT 'id-ID, en-US',
  accent_note VARCHAR(120) NOT NULL DEFAULT '',
  model_compatibility VARCHAR(120) NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 100,
  created_at DATETIME NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_favorite_voices (
  user_id VARCHAR(40) NOT NULL,
  voice_id VARCHAR(60) NOT NULL,
  created_at DATETIME NOT NULL,
  PRIMARY KEY (user_id, voice_id),
  CONSTRAINT fk_fav_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_fav_voice FOREIGN KEY (voice_id) REFERENCES voices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS user_voice_usage (
  user_id VARCHAR(40) NOT NULL,
  voice_id VARCHAR(60) NOT NULL,
  use_count INT NOT NULL DEFAULT 0,
  last_used_at DATETIME NOT NULL,
  PRIMARY KEY (user_id, voice_id),
  CONSTRAINT fk_usage_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_usage_voice FOREIGN KEY (voice_id) REFERENCES voices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS voice_presets (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  name VARCHAR(100) NOT NULL,
  voice_id VARCHAR(60) NOT NULL,
  speaking_style VARCHAR(40) NOT NULL DEFAULT 'Natural',
  speaking_speed DECIMAL(3,1) NOT NULL DEFAULT 1.0,
  pitch_mode ENUM('low', 'normal', 'high') NOT NULL DEFAULT 'normal',
  model_id VARCHAR(60) NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts',
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_preset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_preset_voice FOREIGN KEY (voice_id) REFERENCES voices(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS generated_audios (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  voice_id VARCHAR(60) NULL,
  voice_name VARCHAR(120) NOT NULL,
  voice_key VARCHAR(80) NOT NULL,
  text_content MEDIUMTEXT NOT NULL,
  text_excerpt VARCHAR(200) NOT NULL,
  character_count INT NOT NULL,
  credits_charged INT NOT NULL,
  speaking_style VARCHAR(40) NOT NULL DEFAULT 'Natural',
  speaking_speed DECIMAL(3,1) NOT NULL DEFAULT 1.0,
  pitch_mode ENUM('low', 'normal', 'high') NOT NULL DEFAULT 'normal',
  language_code VARCHAR(16) NOT NULL DEFAULT 'id-ID',
  model_id VARCHAR(60) NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts',
  file_name VARCHAR(160) NOT NULL,
  file_size INT NOT NULL DEFAULT 0,
  duration_seconds DECIMAL(8,2) NOT NULL DEFAULT 0,
  status ENUM('completed', 'failed') NOT NULL DEFAULT 'completed',
  error_message VARCHAR(255) NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_audios_user_created (user_id, created_at),
  CONSTRAINT fk_audio_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  CONSTRAINT fk_audio_voice FOREIGN KEY (voice_id) REFERENCES voices(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS credit_transactions (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id VARCHAR(40) NOT NULL,
  tx_type ENUM('bonus', 'charge', 'refund', 'admin_add', 'admin_deduct') NOT NULL,
  amount INT NOT NULL,
  balance_after INT NOT NULL,
  reference_id VARCHAR(60) NULL,
  description VARCHAR(255) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_tx_user_created (user_id, created_at),
  CONSTRAINT fk_tx_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subscription_plans (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  name VARCHAR(80) NOT NULL,
  audience_label VARCHAR(120) NOT NULL,
  price_idr INT NOT NULL,
  credits_amount INT NOT NULL,
  max_chars_per_gen INT NOT NULL,
  duration_days INT NOT NULL,
  description TEXT NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS application_settings (
  setting_key VARCHAR(80) NOT NULL PRIMARY KEY,
  setting_value TEXT NOT NULL,
  updated_at DATETIME NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS google_api_usage_logs (
  id VARCHAR(40) NOT NULL PRIMARY KEY,
  user_id VARCHAR(40) NULL,
  generated_audio_id VARCHAR(40) NULL,
  model_id VARCHAR(60) NOT NULL,
  operation VARCHAR(40) NOT NULL,
  http_status INT NULL,
  latency_ms INT NOT NULL DEFAULT 0,
  characters_processed INT NOT NULL DEFAULT 0,
  status ENUM('success', 'error', 'rate_limited') NOT NULL,
  error_summary VARCHAR(260) NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_logs_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ---------------------------------------------------------------------
-- Data Awal: 35 Suara Resmi Google Gemini 3.8 TTS (Terverifikasi Live)
-- (19 Pria, 16 Wanita · 16 Berwibawa · 6 Indonesia Asli id-ID)
-- ---------------------------------------------------------------------
INSERT INTO voices (id, provider, voice_key, display_name, gender, description, recommended_style, language_support, accent_note, is_active, is_default, sort_order, created_at, updated_at) VALUES
('voice_gacrux','google_gemini_tts','gacrux','Gacrux','female','Suara wanita dewasa yang sangat berwibawa, matang, dan profesional. Pilihan utama untuk narasi eksekutif, laporan tahunan, dan berita utama.','Formal','id-ID, en-US','Berwibawa · Dewasa & Eksekutif',1,0,1,NOW(),NOW()),
('voice_kore','google_gemini_tts','Kore','Kore','female','Suara wanita tegas, lugas, dan profesional. Ideal untuk siaran berita, e-learning korporat, dan presenter podcast resmi.','Professional','id-ID, en-US','Berwibawa · Tegas & Jernih',1,1,2,NOW(),NOW()),
('voice_erinome','google_gemini_tts','erinome','Erinome','female','Suara wanita jernih, presisi, dan artikulatif. Unggul untuk pembacaan kebijakan, instruksi teknis, dan materi edukasi formal.','Professional','id-ID, en-US','Berwibawa · Artikulatif & Presisi',1,0,3,NOW(),NOW()),
('voice_despina','google_gemini_tts','despina','Despina','female','Suara wanita halus, matang, dan elegan. Cocok untuk profil perusahaan, narasi budaya, dan iklan merek premium.','Formal','id-ID, en-US','Berwibawa · Elegan & Matang',1,0,4,NOW(),NOW()),
('voice_sulafat','google_gemini_tts','sulafat','Sulafat','female','Suara wanita hangat, dewasa, dan menenangkan dengan wibawa lembut. Tepat untuk komunikasi publik, layanan kesehatan, dan audiobook.','Natural','id-ID, en-US','Berwibawa · Hangat & Terpercaya',1,0,5,NOW(),NOW()),
('voice_id_tutor_1','google_gemini_tts','id-id-tutor-1','Tutor 1 (ID)','female','Suara wanita dewasa 55 tahun asal Jakarta dengan nada rendah, hangat, bijak, dan berwibawa. Ideal untuk bimbingan, edukasi, dan narasi reflektif.','Professional','id-ID','Indonesia Asli · Berwibawa · Jakarta',1,0,6,NOW(),NOW()),
('voice_id_podcaster_2','google_gemini_tts','id-id-podcaster-2','Podcaster 2 (ID)','female','Suara wanita jurnalis asal Madura dengan pembawaan hangat, empatik, tenang, dan profesional. Cocok untuk liputan humaniora dan podcast berita.','Storytelling','id-ID','Indonesia Asli · Jurnalis Madura',1,0,7,NOW(),NOW()),
('voice_id_storyteller_1','google_gemini_tts','id-id-storyteller-1','Storyteller 1 (ID)','female','Suara wanita dewasa muda pencerita asal Jakarta yang tenang, santai, dan natural untuk dongeng, narasi sastra, maupun konten kreatif.','Storytelling','id-ID','Indonesia Asli · Jakarta',1,0,8,NOW(),NOW()),
('voice_alnilam','google_gemini_tts','alnilam','Alnilam','male','Suara pria tegas, lugas, dan penuh otoritas. Sangat ideal untuk pidato resmi, pengumuman eksekutif, narasi korporat, dan dokumenter kepemimpinan.','Formal','id-ID, en-US','Berwibawa · Tegas & Penuh Otoritas',1,0,9,NOW(),NOW()),
('voice_orus','google_gemini_tts','orus','Orus','male','Suara pria serius, tegas, dan berkarakter kuat tanpa basa-basi. Cocok untuk berita penting, laporan investigasi, dan materi hukum atau finansial.','Formal','id-ID, en-US','Berwibawa · Serius & Tegas',1,0,10,NOW(),NOW()),
('voice_algieba','google_gemini_tts','algieba','Algieba','male','Suara pria halus, matang, dan sangat berkelas. Tepat untuk presentasi direksi, profil perusahaan, dan narasi merek mewah.','Professional','id-ID, en-US','Berwibawa · Halus & Eksekutif',1,0,11,NOW(),NOW()),
('voice_charon','google_gemini_tts','Charon','Charon','male','Suara pria berkarakter dalam, tenang, informatif, dan berwibawa. Pilihan klasik untuk dokumenter, audiobook, dan pernyataan resmi.','Formal','id-ID, en-US','Berwibawa · Dalam & Tenang',1,0,12,NOW(),NOW()),
('voice_algenib','google_gemini_tts','algenib','Algenib','male','Suara pria berat, rendah, dan berakar kuat. Sangat cocok untuk trailer epik, narasi sejarah, dan iklan berkarakter tegas.','Dramatic','id-ID, en-US','Berwibawa · Berat & Rendah',1,0,13,NOW(),NOW()),
('voice_rasalgethi','google_gemini_tts','rasalgethi','Rasalgethi','male','Suara pria informatif, terukur, dan meyakinkan. Unggul untuk analisis kebijakan, edukasi eksekutif, dan pembacaan laporan riset.','Professional','id-ID, en-US','Berwibawa · Informatif & Terukur',1,0,14,NOW(),NOW()),
('voice_sadaltager','google_gemini_tts','sadaltager','Sadaltager','male','Suara pria berpengetahuan, stabil, dan terpercaya. Tepat untuk kuliah umum, panduan profesional, dan narasi ilmiah.','Professional','id-ID, en-US','Berwibawa · Akademis & Stabil',1,0,15,NOW(),NOW()),
('voice_iapetus','google_gemini_tts','iapetus','Iapetus','male','Suara pria jernih, artikulatif, dan mantap. Sangat jelas untuk siaran berita, pembacaan naskah formal, dan video edukasi.','Professional','id-ID, en-US','Berwibawa · Jernih & Artikulatif',1,0,16,NOW(),NOW()),
('voice_schedar','google_gemini_tts','schedar','Schedar','male','Suara pria seimbang, konsisten, dan terkendali. Ideal untuk layanan IVR resmi, SOP perusahaan, dan narasi berdurasi panjang.','Natural','id-ID, en-US','Berwibawa · Seimbang & Mantap',1,0,17,NOW(),NOW()),
('voice_id_podcaster_1','google_gemini_tts','id-id-podcaster-1','Podcaster 1 (ID)','male','Suara pria 28 tahun penyiar berita radio asal Jakarta. Pelafalan bahasa Indonesia standar yang jernih, percaya diri, berwibawa, dan natural.','Professional','id-ID','Indonesia Asli · Berwibawa · Jakarta',1,0,18,NOW(),NOW()),
('voice_id_podcaster_3','google_gemini_tts','id-id-podcaster-3','Podcaster 3 (ID)','male','Suara pria jurnalis asal Madura dengan nada rendah, tenang, dan santai. Cocok untuk wawancara mendalam dan dokumenter lokal.','Storytelling','id-ID','Indonesia Asli · Jurnalis Madura',1,0,19,NOW(),NOW()),
('voice_id_assistant_1','google_gemini_tts','id-id-assistant-1','Digital Assistant 1 (ID)','male','Suara pria dewasa asal Jakarta dengan gaya santai, hangat, dan bersahabat untuk asisten digital atau panduan sehari-hari.','Friendly','id-ID','Indonesia Asli · Jakarta',1,0,20,NOW(),NOW()),
('voice_zephyr','google_gemini_tts','Zephyr','Zephyr','female','Suara wanita cerah, positif, dan bersahabat. Sangat cocok untuk konten promosi, panduan aplikasi, dan media sosial.','Friendly','id-ID, en-US','Cerah & Bersahabat',1,0,21,NOW(),NOW()),
('voice_autonoe','google_gemini_tts','autonoe','Autonoe','female','Suara wanita cerah, antusias, dan penuh energi positif. Bagus untuk iklan digital, peluncuran produk, dan presenter acara.','Enthusiastic','id-ID, en-US','Cerah & Antusias',1,0,22,NOW(),NOW()),
('voice_aoede','google_gemini_tts','aoede','Aoede','female','Suara wanita ringan, rileks, dan mengalir natural. Tepat untuk konten gaya hidup, travel vlog, dan narasi santai.','Natural','id-ID, en-US','Rileks & Mengalir',1,0,23,NOW(),NOW()),
('voice_achernar','google_gemini_tts','achernar','Achernar','female','Suara wanita lembut, tenang, dan damai. Ideal untuk meditasi, narasi cerita pengantar tidur, dan konten reflektif.','Storytelling','id-ID, en-US','Lembut & Tenang',1,0,24,NOW(),NOW()),
('voice_vindemiatrix','google_gemini_tts','vindemiatrix','Vindemiatrix','female','Suara wanita ramah, halus, dan menenangkan. Cocok untuk layanan pelanggan, panduan kesehatan, dan cerita hangat.','Friendly','id-ID, en-US','Halus & Menenangkan',1,0,25,NOW(),NOW()),
('voice_leda','google_gemini_tts','leda','Leda','female','Suara wanita muda, segar, dan penuh semangat. Pas untuk konten anak muda, edukasi ringan, dan promosi kreatif.','Enthusiastic','id-ID, en-US','Muda & Dinamis',1,0,26,NOW(),NOW()),
('voice_laomedeia','google_gemini_tts','laomedeia','Laomedeia','female','Suara wanita ceria, optimistis, dan lincah. Bagus untuk konten singkat, pengumuman promo, dan video media sosial.','Advertisement','id-ID, en-US','Ceria & Energik',1,0,27,NOW(),NOW()),
('voice_callirrhoe','google_gemini_tts','callirrhoe','Callirrhoe','female','Suara wanita santai, kasual, dan ramah. Tepat untuk percakapan podcast ringan dan konten keseharian.','Natural','id-ID, en-US','Santai & Kasual',1,0,28,NOW(),NOW()),
('voice_fenrir','google_gemini_tts','Fenrir','Fenrir','male','Suara pria tegas, dinamis, dan ekspresif. Unggul untuk iklan produk, trailer, dan storytelling dramatis.','Dramatic','id-ID, en-US','Dinamis & Ekspresif',1,0,29,NOW(),NOW()),
('voice_puck','google_gemini_tts','Puck','Puck','male','Suara pria muda yang energik dan antusias. Tepat untuk pembawa podcast, video pendek, dan konten kreatif.','Enthusiastic','id-ID, en-US','Ceria & Energik',1,0,30,NOW(),NOW()),
('voice_achird','google_gemini_tts','achird','Achird','male','Suara pria ramah, hangat, dan mudah diterima. Ideal untuk tutorial, sapaan pelanggan, dan narasi komunitas.','Friendly','id-ID, en-US','Ramah & Hangat',1,0,31,NOW(),NOW()),
('voice_enceladus','google_gemini_tts','enceladus','Enceladus','male','Suara pria lembut, tenang, dan intim. Cocok untuk relaksasi, narasi malam, dan audiobook puitis.','Storytelling','id-ID, en-US','Lembut & Intim',1,0,32,NOW(),NOW()),
('voice_sadachbia','google_gemini_tts','sadachbia','Sadachbia','male','Suara pria hidup, dinamis, dan ekspresif. Bagus untuk ulasan produk, promosi acara, dan konten hiburan.','Advertisement','id-ID, en-US','Hidup & Ekspresif',1,0,33,NOW(),NOW()),
('voice_umbriel','google_gemini_tts','umbriel','Umbriel','male','Suara pria santai, kasual, dan apa adanya. Pas untuk obrolan podcast santai dan narasi vlog.','Natural','id-ID, en-US','Santai & Kasual',1,0,34,NOW(),NOW()),
('voice_zubenelgenubi','google_gemini_tts','zubenelgenubi','Zubenelgenubi','male','Suara pria kasual, natural, dan terasa seperti percakapan sehari-hari. Tepat untuk dialog dan konten media sosial.','Friendly','id-ID, en-US','Kasual & Percakapan',1,0,35,NOW(),NOW())
ON DUPLICATE KEY UPDATE
  display_name = VALUES(display_name),
  description = VALUES(description),
  recommended_style = VALUES(recommended_style),
  language_support = VALUES(language_support),
  accent_note = VALUES(accent_note),
  sort_order = VALUES(sort_order),
  updated_at = NOW();

-- Pengaturan Awal
INSERT IGNORE INTO application_settings (setting_key, setting_value, updated_at) VALUES
('app_name', 'AZoice Studio', NOW()),
('app_tagline', 'AI Voice Generation Platform', NOW()),
('credits_per_char', '1', NOW()),
('min_credits_per_gen', '10', NOW()),
('max_chars_per_gen', '3000', NOW()),
('signup_bonus_credits', '5000', NOW()),
('default_model_id', 'gemini-3.8-flash-lite-tts', NOW()),
('gemini_api_key', '', NOW());

-- Paket Kredit Awal
INSERT IGNORE INTO subscription_plans (id, name, audience_label, price_idr, credits_amount, max_chars_per_gen, duration_days, description, is_active, sort_order) VALUES
('plan_starter', 'Pemula', 'Untuk kreator individu', 49000, 25000, 1500, 30, 'Cocok untuk pembuatan narasi video pendek, konten edukasi, dan uji coba produksi rutin.', 1, 1),
('plan_creator', 'Kreator Pro', 'Untuk tim konten aktif', 129000, 85000, 3000, 30, 'Kapasitas karakter lebih lega dengan dukungan penyimpanan riwayat audio.', 1, 2),
('plan_studio', 'Studio Bisnis', 'Untuk agensi dan operasional skala besar', 299000, 250000, 5000, 60, 'Ideal untuk produksi iklan, modul e-learning perusahaan, dan layanan suara harian.', 1, 3);
