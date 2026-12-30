import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORAGE_AUDIO_DIR = path.resolve(DATA_DIR, 'storage', 'audio');
export const STORAGE_REFS_DIR = path.resolve(DATA_DIR, 'storage', 'voice_refs');

fs.mkdirSync(STORAGE_AUDIO_DIR, { recursive: true });
fs.mkdirSync(STORAGE_REFS_DIR, { recursive: true });

const DB_PATH = path.resolve(DATA_DIR, 'azoice_studio.sqlite');
export const db = new DatabaseSync(DB_PATH);

db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

export function runTransaction<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK;');
    } catch {
      // ignore rollback errors if transaction already closed
    }
    throw err;
  }
}

export function initDatabase(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('admin', 'user')) DEFAULT 'user',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS voices (
      id TEXT PRIMARY KEY,
      provider TEXT NOT NULL DEFAULT 'google_gemini_tts',
      voice_key TEXT NOT NULL UNIQUE,
      display_name TEXT NOT NULL,
      gender TEXT NOT NULL CHECK(gender IN ('female', 'male')),
      description TEXT NOT NULL,
      recommended_style TEXT NOT NULL DEFAULT 'Natural',
      language_support TEXT NOT NULL DEFAULT 'id-ID, en-US',
      accent_note TEXT NOT NULL DEFAULT 'Multibahasa melalui Gemini 3.8 TTS',
      model_compatibility TEXT NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts',
      is_active INTEGER NOT NULL DEFAULT 1,
      is_default INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_voices (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      base_voice_id TEXT,
      gender TEXT NOT NULL CHECK(gender IN ('female', 'male')),
      description TEXT NOT NULL DEFAULT '',
      speaking_style TEXT NOT NULL DEFAULT 'Natural',
      speaking_speed REAL NOT NULL DEFAULT 1.0,
      pitch_mode TEXT NOT NULL DEFAULT 'normal',
      source_type TEXT NOT NULL CHECK(source_type IN ('persona', 'replication')) DEFAULT 'persona',
      provider_voice_id TEXT,
      status TEXT NOT NULL CHECK(status IN ('active', 'pending_provider', 'unavailable', 'deleted')) DEFAULT 'active',
      reference_file_path TEXT,
      reference_mime TEXT,
      reference_size INTEGER DEFAULT 0,
      consent_file_path TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (base_voice_id) REFERENCES voices(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_user_voices_user ON user_voices(user_id);

    CREATE TABLE IF NOT EXISTS voice_consents (
      id TEXT PRIMARY KEY,
      user_voice_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      rights_confirmed INTEGER NOT NULL DEFAULT 0,
      owner_name TEXT NOT NULL,
      consent_statement TEXT NOT NULL,
      consented_at TEXT NOT NULL,
      ip_address TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (user_voice_id) REFERENCES user_voices(id) ON DELETE CASCADE,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS voice_presets (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      name TEXT NOT NULL,
      voice_id TEXT,
      user_voice_id TEXT,
      category TEXT NOT NULL CHECK(category IN ('female', 'male', 'mine')),
      speaking_style TEXT NOT NULL DEFAULT 'Natural',
      speaking_speed REAL NOT NULL DEFAULT 1.0,
      pitch_mode TEXT NOT NULL CHECK(pitch_mode IN ('low', 'normal', 'high')) DEFAULT 'normal',
      model_id TEXT NOT NULL DEFAULT 'gemini-3.8-flash-lite-tts',
      last_used_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
      FOREIGN KEY (voice_id) REFERENCES voices(id) ON DELETE SET NULL,
      FOREIGN KEY (user_voice_id) REFERENCES user_voices(id) ON DELETE SET NULL
    );

    CREATE INDEX IF NOT EXISTS idx_voice_presets_user ON voice_presets(user_id);

    CREATE TABLE IF NOT EXISTS user_voice_usage (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      voice_key_ref TEXT NOT NULL,
      voice_id TEXT,
      user_voice_id TEXT,
      use_count INTEGER NOT NULL DEFAULT 0,
      is_favorite INTEGER NOT NULL DEFAULT 0,
      last_used_at TEXT,
      UNIQUE(user_id, voice_key_ref),
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_voice_usage_sort ON user_voice_usage(user_id, use_count DESC, last_used_at DESC);

    CREATE TABLE IF NOT EXISTS generated_audios (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      source_text TEXT NOT NULL,
      character_count INTEGER NOT NULL,
      voice_id TEXT,
      user_voice_id TEXT,
      voice_name TEXT NOT NULL,
      category TEXT NOT NULL,
      model_id TEXT NOT NULL,
      speaking_style TEXT NOT NULL,
      speaking_speed REAL NOT NULL DEFAULT 1.0,
      pitch_mode TEXT NOT NULL DEFAULT 'normal',
      language_code TEXT NOT NULL DEFAULT 'id-ID',
      output_format TEXT NOT NULL DEFAULT 'wav',
      file_path TEXT,
      file_size INTEGER NOT NULL DEFAULT 0,
      duration_seconds REAL NOT NULL DEFAULT 0,
      credits_charged INTEGER NOT NULL DEFAULT 0,
      idempotency_key TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL CHECK(status IN ('queued', 'processing', 'completed', 'failed')) DEFAULT 'queued',
      error_message TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      deleted_at TEXT,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_generated_audios_user ON generated_audios(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS credit_wallets (
      user_id TEXT PRIMARY KEY,
      balance INTEGER NOT NULL DEFAULT 0 CHECK(balance >= 0),
      total_purchased INTEGER NOT NULL DEFAULT 0,
      total_used INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS credit_transactions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('bonus', 'charge', 'refund', 'admin_adjust', 'purchase')),
      amount INTEGER NOT NULL,
      balance_after INTEGER NOT NULL,
      reference_type TEXT NOT NULL DEFAULT '',
      reference_id TEXT NOT NULL DEFAULT '',
      idempotency_key TEXT UNIQUE,
      description TEXT NOT NULL,
      created_by TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_credit_tx_user ON credit_transactions(user_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS subscription_plans (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      audience_label TEXT NOT NULL,
      price_idr INTEGER NOT NULL,
      credits_amount INTEGER NOT NULL,
      max_chars_per_gen INTEGER NOT NULL,
      duration_days INTEGER NOT NULL DEFAULT 30,
      description TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      sort_order INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS google_api_usage_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      generated_audio_id TEXT,
      provider TEXT NOT NULL DEFAULT 'google_gemini_tts',
      model_id TEXT NOT NULL,
      operation TEXT NOT NULL,
      http_status INTEGER,
      latency_ms INTEGER NOT NULL DEFAULT 0,
      characters_processed INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL CHECK(status IN ('success', 'error', 'rate_limited', 'cooldown')),
      error_code TEXT,
      error_summary TEXT,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_api_logs_created ON google_api_usage_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS application_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      actor_role TEXT NOT NULL DEFAULT 'user',
      action TEXT NOT NULL,
      target_type TEXT NOT NULL DEFAULT '',
      target_id TEXT NOT NULL DEFAULT '',
      summary TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at DESC);
  `);

  seedInitialData();
}

function seedInitialData(): void {
  const now = new Date().toISOString();

  // Verified Google Gemini TTS prebuilt voices from live ai.voices.list (v1beta)
  // Ordered with authoritative (Berwibawa) male/female and native Indonesian (id-ID) voices first.
  const officialVoices = [
    // --- Authoritative / Berwibawa Female ---
    {
      id: 'voice_gacrux',
      voice_key: 'gacrux',
      display_name: 'Gacrux',
      gender: 'female',
      description: 'Suara wanita dewasa yang sangat berwibawa, matang, dan profesional. Pilihan utama untuk narasi eksekutif, laporan tahunan, dan berita utama.',
      recommended_style: 'Formal',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Dewasa & Eksekutif',
      sort_order: 1,
      is_default: 0,
    },
    {
      id: 'voice_kore',
      voice_key: 'Kore',
      display_name: 'Kore',
      gender: 'female',
      description: 'Suara wanita tegas, lugas, dan profesional. Ideal untuk siaran berita, e-learning korporat, dan presenter podcast resmi.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Tegas & Jernih',
      sort_order: 2,
      is_default: 1,
    },
    {
      id: 'voice_erinome',
      voice_key: 'erinome',
      display_name: 'Erinome',
      gender: 'female',
      description: 'Suara wanita jernih, presisi, dan artikulatif. Unggul untuk pembacaan kebijakan, instruksi teknis, dan materi edukasi formal.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Artikulatif & Presisi',
      sort_order: 3,
      is_default: 0,
    },
    {
      id: 'voice_despina',
      voice_key: 'despina',
      display_name: 'Despina',
      gender: 'female',
      description: 'Suara wanita halus, matang, dan elegan. Cocok untuk profil perusahaan, narasi budaya, dan iklan merek premium.',
      recommended_style: 'Formal',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Elegan & Matang',
      sort_order: 4,
      is_default: 0,
    },
    {
      id: 'voice_sulafat',
      voice_key: 'sulafat',
      display_name: 'Sulafat',
      gender: 'female',
      description: 'Suara wanita hangat, dewasa, dan menenangkan dengan wibawa lembut. Tepat untuk komunikasi publik, layanan kesehatan, dan audiobook.',
      recommended_style: 'Natural',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Hangat & Terpercaya',
      sort_order: 5,
      is_default: 0,
    },
    // --- Native Indonesian (id-ID) Female ---
    {
      id: 'voice_id_tutor_1',
      voice_key: 'id-id-tutor-1',
      display_name: 'Tutor 1 (ID)',
      gender: 'female',
      description: 'Suara wanita dewasa 55 tahun asal Jakarta dengan nada rendah, hangat, bijak, dan berwibawa. Ideal untuk bimbingan, edukasi, dan narasi reflektif.',
      recommended_style: 'Professional',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Berwibawa · Jakarta',
      sort_order: 6,
      is_default: 0,
    },
    {
      id: 'voice_id_podcaster_2',
      voice_key: 'id-id-podcaster-2',
      display_name: 'Podcaster 2 (ID)',
      gender: 'female',
      description: 'Suara wanita jurnalis asal Madura dengan pembawaan hangat, empatik, tenang, dan profesional. Cocok untuk liputan humaniora dan podcast berita.',
      recommended_style: 'Storytelling',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Jurnalis Madura',
      sort_order: 7,
      is_default: 0,
    },
    {
      id: 'voice_id_storyteller_1',
      voice_key: 'id-id-storyteller-1',
      display_name: 'Storyteller 1 (ID)',
      gender: 'female',
      description: 'Suara wanita dewasa muda pencerita asal Jakarta yang tenang, santai, dan natural untuk dongeng, narasi sastra, maupun konten kreatif.',
      recommended_style: 'Storytelling',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Jakarta',
      sort_order: 8,
      is_default: 0,
    },
    // --- Authoritative / Berwibawa Male ---
    {
      id: 'voice_alnilam',
      voice_key: 'alnilam',
      display_name: 'Alnilam',
      gender: 'male',
      description: 'Suara pria tegas, lugas, dan penuh otoritas. Sangat ideal untuk pidato resmi, pengumuman eksekutif, narasi korporat, dan dokumenter kepemimpinan.',
      recommended_style: 'Formal',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Tegas & Penuh Otoritas',
      sort_order: 9,
      is_default: 0,
    },
    {
      id: 'voice_orus',
      voice_key: 'orus',
      display_name: 'Orus',
      gender: 'male',
      description: 'Suara pria serius, tegas, dan berkarakter kuat tanpa basa-basi. Cocok untuk berita penting, laporan investigasi, dan materi hukum atau finansial.',
      recommended_style: 'Formal',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Serius & Tegas',
      sort_order: 10,
      is_default: 0,
    },
    {
      id: 'voice_algieba',
      voice_key: 'algieba',
      display_name: 'Algieba',
      gender: 'male',
      description: 'Suara pria halus, matang, dan sangat berkelas. Tepat untuk presentasi direksi, profil perusahaan, dan narasi merek mewah.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Halus & Eksekutif',
      sort_order: 11,
      is_default: 0,
    },
    {
      id: 'voice_charon',
      voice_key: 'Charon',
      display_name: 'Charon',
      gender: 'male',
      description: 'Suara pria berkarakter dalam, tenang, informatif, dan berwibawa. Pilihan klasik untuk dokumenter, audiobook, dan pernyataan resmi.',
      recommended_style: 'Formal',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Dalam & Tenang',
      sort_order: 12,
      is_default: 0,
    },
    {
      id: 'voice_algenib',
      voice_key: 'algenib',
      display_name: 'Algenib',
      gender: 'male',
      description: 'Suara pria berat, rendah, dan berakar kuat. Sangat cocok untuk trailer epik, narasi sejarah, dan iklan berkarakter tegas.',
      recommended_style: 'Dramatic',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Berat & Rendah',
      sort_order: 13,
      is_default: 0,
    },
    {
      id: 'voice_rasalgethi',
      voice_key: 'rasalgethi',
      display_name: 'Rasalgethi',
      gender: 'male',
      description: 'Suara pria informatif, terukur, dan meyakinkan. Unggul untuk analisis kebijakan, edukasi eksekutif, dan pembacaan laporan riset.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Informatif & Terukur',
      sort_order: 14,
      is_default: 0,
    },
    {
      id: 'voice_sadaltager',
      voice_key: 'sadaltager',
      display_name: 'Sadaltager',
      gender: 'male',
      description: 'Suara pria berpengetahuan, stabil, dan terpercaya. Tepat untuk kuliah umum, panduan profesional, dan narasi ilmiah.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Akademis & Stabil',
      sort_order: 15,
      is_default: 0,
    },
    {
      id: 'voice_iapetus',
      voice_key: 'iapetus',
      display_name: 'Iapetus',
      gender: 'male',
      description: 'Suara pria jernih, artikulatif, dan mantap. Sangat jelas untuk siaran berita, pembacaan naskah formal, dan video edukasi.',
      recommended_style: 'Professional',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Jernih & Artikulatif',
      sort_order: 16,
      is_default: 0,
    },
    {
      id: 'voice_schedar',
      voice_key: 'schedar',
      display_name: 'Schedar',
      gender: 'male',
      description: 'Suara pria seimbang, konsisten, dan terkendali. Ideal untuk layanan IVR resmi, SOP perusahaan, dan narasi berdurasi panjang.',
      recommended_style: 'Natural',
      language_support: 'id-ID, en-US',
      accent_note: 'Berwibawa · Seimbang & Mantap',
      sort_order: 17,
      is_default: 0,
    },
    // --- Native Indonesian (id-ID) Male ---
    {
      id: 'voice_id_podcaster_1',
      voice_key: 'id-id-podcaster-1',
      display_name: 'Podcaster 1 (ID)',
      gender: 'male',
      description: 'Suara pria 28 tahun penyiar berita radio asal Jakarta. Pelafalan bahasa Indonesia standar yang jernih, percaya diri, berwibawa, dan natural.',
      recommended_style: 'Professional',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Berwibawa · Jakarta',
      sort_order: 18,
      is_default: 0,
    },
    {
      id: 'voice_id_podcaster_3',
      voice_key: 'id-id-podcaster-3',
      display_name: 'Podcaster 3 (ID)',
      gender: 'male',
      description: 'Suara pria jurnalis asal Madura dengan nada rendah, tenang, dan santai. Cocok untuk wawancara mendalam dan dokumenter lokal.',
      recommended_style: 'Storytelling',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Jurnalis Madura',
      sort_order: 19,
      is_default: 0,
    },
    {
      id: 'voice_id_assistant_1',
      voice_key: 'id-id-assistant-1',
      display_name: 'Digital Assistant 1 (ID)',
      gender: 'male',
      description: 'Suara pria dewasa asal Jakarta dengan gaya santai, hangat, dan bersahabat untuk asisten digital atau panduan sehari-hari.',
      recommended_style: 'Friendly',
      language_support: 'id-ID',
      accent_note: 'Indonesia Asli · Jakarta',
      sort_order: 20,
      is_default: 0,
    },
    // --- Expressive & Friendly Female ---
    {
      id: 'voice_zephyr',
      voice_key: 'Zephyr',
      display_name: 'Zephyr',
      gender: 'female',
      description: 'Suara wanita cerah, positif, dan bersahabat. Sangat cocok untuk konten promosi, panduan aplikasi, dan media sosial.',
      recommended_style: 'Friendly',
      language_support: 'id-ID, en-US',
      accent_note: 'Cerah & Bersahabat',
      sort_order: 21,
      is_default: 0,
    },
    {
      id: 'voice_autonoe',
      voice_key: 'autonoe',
      display_name: 'Autonoe',
      gender: 'female',
      description: 'Suara wanita cerah, antusias, dan penuh energi positif. Bagus untuk iklan digital, peluncuran produk, dan presenter acara.',
      recommended_style: 'Enthusiastic',
      language_support: 'id-ID, en-US',
      accent_note: 'Cerah & Antusias',
      sort_order: 22,
      is_default: 0,
    },
    {
      id: 'voice_aoede',
      voice_key: 'aoede',
      display_name: 'Aoede',
      gender: 'female',
      description: 'Suara wanita ringan, rileks, dan mengalir natural. Tepat untuk konten gaya hidup, travel vlog, dan narasi santai.',
      recommended_style: 'Natural',
      language_support: 'id-ID, en-US',
      accent_note: 'Rileks & Mengalir',
      sort_order: 23,
      is_default: 0,
    },
    {
      id: 'voice_achernar',
      voice_key: 'achernar',
      display_name: 'Achernar',
      gender: 'female',
      description: 'Suara wanita lembut, tenang, dan damai. Ideal untuk meditasi, narasi cerita pengantar tidur, dan konten reflektif.',
      recommended_style: 'Storytelling',
      language_support: 'id-ID, en-US',
      accent_note: 'Lembut & Tenang',
      sort_order: 24,
      is_default: 0,
    },
    {
      id: 'voice_vindemiatrix',
      voice_key: 'vindemiatrix',
      display_name: 'Vindemiatrix',
      gender: 'female',
      description: 'Suara wanita ramah, halus, dan menenangkan. Cocok untuk layanan pelanggan, panduan kesehatan, dan cerita hangat.',
      recommended_style: 'Friendly',
      language_support: 'id-ID, en-US',
      accent_note: 'Halus & Menenangkan',
      sort_order: 25,
      is_default: 0,
    },
    {
      id: 'voice_leda',
      voice_key: 'leda',
      display_name: 'Leda',
      gender: 'female',
      description: 'Suara wanita muda, segar, dan penuh semangat. Pas untuk konten anak muda, edukasi ringan, dan promosi kreatif.',
      recommended_style: 'Enthusiastic',
      language_support: 'id-ID, en-US',
      accent_note: 'Muda & Dinamis',
      sort_order: 26,
      is_default: 0,
    },
    {
      id: 'voice_laomedeia',
      voice_key: 'laomedeia',
      display_name: 'Laomedeia',
      gender: 'female',
      description: 'Suara wanita ceria, optimistis, dan lincah. Bagus untuk konten singkat, pengumuman promo, dan video media sosial.',
      recommended_style: 'Advertisement',
      language_support: 'id-ID, en-US',
      accent_note: 'Ceria & Energik',
      sort_order: 27,
      is_default: 0,
    },
    {
      id: 'voice_callirrhoe',
      voice_key: 'callirrhoe',
      display_name: 'Callirrhoe',
      gender: 'female',
      description: 'Suara wanita santai, kasual, dan ramah. Tepat untuk percakapan podcast ringan dan konten keseharian.',
      recommended_style: 'Natural',
      language_support: 'id-ID, en-US',
      accent_note: 'Santai & Kasual',
      sort_order: 28,
      is_default: 0,
    },
    // --- Expressive & Friendly Male ---
    {
      id: 'voice_fenrir',
      voice_key: 'Fenrir',
      display_name: 'Fenrir',
      gender: 'male',
      description: 'Suara pria tegas, dinamis, dan ekspresif. Unggul untuk iklan produk, trailer, dan storytelling dramatis.',
      recommended_style: 'Dramatic',
      language_support: 'id-ID, en-US',
      accent_note: 'Dinamis & Ekspresif',
      sort_order: 29,
      is_default: 0,
    },
    {
      id: 'voice_puck',
      voice_key: 'Puck',
      display_name: 'Puck',
      gender: 'male',
      description: 'Suara pria muda yang energik dan antusias. Tepat untuk pembawa podcast, video pendek, dan konten kreatif.',
      recommended_style: 'Enthusiastic',
      language_support: 'id-ID, en-US',
      accent_note: 'Ceria & Energik',
      sort_order: 30,
      is_default: 0,
    },
    {
      id: 'voice_achird',
      voice_key: 'achird',
      display_name: 'Achird',
      gender: 'male',
      description: 'Suara pria ramah, hangat, dan mudah diterima. Ideal untuk tutorial, sapaan pelanggan, dan narasi komunitas.',
      recommended_style: 'Friendly',
      language_support: 'id-ID, en-US',
      accent_note: 'Ramah & Hangat',
      sort_order: 31,
      is_default: 0,
    },
    {
      id: 'voice_enceladus',
      voice_key: 'enceladus',
      display_name: 'Enceladus',
      gender: 'male',
      description: 'Suara pria lembut, tenang, dan intim. Cocok untuk relaksasi, narasi malam, dan audiobook puitis.',
      recommended_style: 'Storytelling',
      language_support: 'id-ID, en-US',
      accent_note: 'Lembut & Intim',
      sort_order: 32,
      is_default: 0,
    },
    {
      id: 'voice_sadachbia',
      voice_key: 'sadachbia',
      display_name: 'Sadachbia',
      gender: 'male',
      description: 'Suara pria hidup, dinamis, dan ekspresif. Bagus untuk ulasan produk, promosi acara, dan konten hiburan.',
      recommended_style: 'Advertisement',
      language_support: 'id-ID, en-US',
      accent_note: 'Hidup & Ekspresif',
      sort_order: 33,
      is_default: 0,
    },
    {
      id: 'voice_umbriel',
      voice_key: 'umbriel',
      display_name: 'Umbriel',
      gender: 'male',
      description: 'Suara pria santai, kasual, dan apa adanya. Pas untuk obrolan podcast santai dan narasi vlog.',
      recommended_style: 'Natural',
      language_support: 'id-ID, en-US',
      accent_note: 'Santai & Kasual',
      sort_order: 34,
      is_default: 0,
    },
    {
      id: 'voice_zubenelgenubi',
      voice_key: 'zubenelgenubi',
      display_name: 'Zubenelgenubi',
      gender: 'male',
      description: 'Suara pria kasual, natural, dan terasa seperti percakapan sehari-hari. Tepat untuk dialog dan konten media sosial.',
      recommended_style: 'Friendly',
      language_support: 'id-ID, en-US',
      accent_note: 'Kasual & Percakapan',
      sort_order: 35,
      is_default: 0,
    },
  ];

  const upsertVoice = db.prepare(`
    INSERT INTO voices (
      id, provider, voice_key, display_name, gender, description, recommended_style,
      language_support, accent_note, model_compatibility, is_active, is_default, sort_order, created_at, updated_at
    ) VALUES (?, 'google_gemini_tts', ?, ?, ?, ?, ?, ?, ?, 'gemini-3.8-flash-lite-tts, gemini-3.8-flash-tts', 1, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      display_name = excluded.display_name,
      description = excluded.description,
      recommended_style = excluded.recommended_style,
      language_support = excluded.language_support,
      accent_note = excluded.accent_note,
      sort_order = excluded.sort_order,
      updated_at = excluded.updated_at
  `);

  for (const v of officialVoices) {
    upsertVoice.run(
      v.id,
      v.voice_key,
      v.display_name,
      v.gender,
      v.description,
      v.recommended_style,
      v.language_support,
      v.accent_note,
      v.is_default,
      v.sort_order,
      now,
      now
    );
  }

  // Default configurable application settings (never hardcoded API pricing claims)
  const defaultSettings: Array<[string, string]> = [
    ['app_name', 'AZoice Studio'],
    ['app_tagline', 'AI Voice Generation Platform'],
    ['credits_per_char', '1'],
    ['min_credits_per_gen', '10'],
    ['max_chars_per_gen', '3000'],
    ['signup_bonus_credits', '5000'],
    ['default_model_id', 'gemini-3.8-flash-lite-tts'],
    ['voice_replication_enabled', 'false'],
    ['extended_library_enabled', 'false'],
    ['auto_retry_enabled', 'true'],
    ['max_retries', '2'],
    ['cooldown_seconds', '60'],
    ['default_output_format', 'wav'],
  ];

  const insertSetting = db.prepare(`
    INSERT OR IGNORE INTO application_settings (key, value, updated_at) VALUES (?, ?, ?)
  `);
  for (const [k, v] of defaultSettings) {
    insertSetting.run(k, v, now);
  }

  // Configurable initial SaaS credit packages (can be modified freely by Admin)
  const plans = [
    {
      id: 'plan_starter',
      name: 'Pemula',
      audience_label: 'Untuk kreator individu',
      price_idr: 49000,
      credits_amount: 25000,
      max_chars_per_gen: 1500,
      duration_days: 30,
      description: 'Cocok untuk pembuatan narasi video pendek, konten edukasi, dan uji coba produksi rutin.',
      sort_order: 1,
    },
    {
      id: 'plan_creator',
      name: 'Kreator Pro',
      audience_label: 'Untuk tim konten aktif',
      price_idr: 129000,
      credits_amount: 85000,
      max_chars_per_gen: 3000,
      duration_days: 30,
      description: 'Kapasitas karakter lebih lega dengan dukungan Voice Persona kustom dan ekspor MP3/WAV.',
      sort_order: 2,
    },
    {
      id: 'plan_studio',
      name: 'Studio Bisnis',
      audience_label: 'Untuk agensi dan operasional skala besar',
      price_idr: 299000,
      credits_amount: 250000,
      max_chars_per_gen: 5000,
      duration_days: 60,
      description: 'Ideal untuk produksi iklan, modul e-learning perusahaan, dan sistem informasi suara harian.',
      sort_order: 3,
    },
  ];

  const insertPlan = db.prepare(`
    INSERT OR IGNORE INTO subscription_plans (
      id, name, audience_label, price_idr, credits_amount, max_chars_per_gen, duration_days, description, is_active, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
  `);

  for (const p of plans) {
    insertPlan.run(
      p.id,
      p.name,
      p.audience_label,
      p.price_idr,
      p.credits_amount,
      p.max_chars_per_gen,
      p.duration_days,
      p.description,
      p.sort_order
    );
  }
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM application_settings WHERE key = ?').get(key) as
    | { value: string }
    | undefined;
  return row ? row.value : fallback;
}

export function setSetting(key: string, value: string): void {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO application_settings (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at
  `).run(key, value, now);
}

export function logActivity(params: {
  userId?: string | null;
  actorRole?: string;
  action: string;
  targetType?: string;
  targetId?: string;
  summary: string;
}): void {
  const now = new Date().toISOString();
  const id = `act_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(`
    INSERT INTO activity_logs (id, user_id, actor_role, action, target_type, target_id, summary, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    params.userId ?? null,
    params.actorRole ?? 'user',
    params.action,
    params.targetType ?? '',
    params.targetId ?? '',
    params.summary,
    now
  );
}
