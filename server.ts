import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { getProviderHealth, synthesizeSpeech } from './server/ai/geminiTtsService.ts';
import { convertWavToMp3Buffer, detectAudioMime } from './server/audio.ts';
import {
  db,
  getSetting,
  initDatabase,
  logActivity,
  setSetting,
  STORAGE_AUDIO_DIR,
  STORAGE_REFS_DIR,
} from './server/db.ts';
import {
  generateSessionToken,
  hashPassword,
  hashToken,
  isValidEmail,
  resolveSafePath,
  safeId,
  sanitizeText,
  timingSafeStringMatch,
  verifyPassword,
} from './server/security.ts';
import { addCredits, calculateCredits, chargeCreditsAtomic, ensureWallet } from './server/services/creditService.ts';
import { enqueueTtsJob, getQueueStatus } from './server/ttsQueue.ts';

initDatabase();

interface AuthUser {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'user';
  is_active: number;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
      sessionTokenHash?: string;
    }
  }
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(express.json({ limit: '16mb' }));

// Simple in-memory rate limiter for auth & TTS endpoints
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(keyPrefix: string, maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip || 'unknown';
    const key = `${keyPrefix}:${ip}`;
    const now = Date.now();
    const bucket = rateBuckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      rateBuckets.set(key, { count: 1, resetAt: now + windowMs });
      return next();
    }
    if (bucket.count >= maxRequests) {
      res.status(429).json({ error: 'Terlalu banyak permintaan. Silakan tunggu sebentar lalu coba lagi.' });
      return;
    }
    bucket.count += 1;
    next();
  };
}

function getBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice(7).trim();
  return token.length >= 20 ? token : null;
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const token = getBearerToken(req);
  if (!token) {
    res.status(401).json({ error: 'Sesi tidak ditemukan. Silakan masuk terlebih dahulu.' });
    return;
  }
  const tokenHash = hashToken(token);
  const row = db
    .prepare(`
      SELECT u.id, u.name, u.email, u.role, u.is_active, s.expires_at
      FROM sessions s
      JOIN users u ON u.id = s.user_id
      WHERE s.token_hash = ?
    `)
    .get(tokenHash) as (AuthUser & { expires_at: string }) | undefined;

  if (!row || new Date(row.expires_at).getTime() <= Date.now()) {
    if (row) db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(401).json({ error: 'Sesi Anda telah berakhir. Silakan masuk kembali.' });
    return;
  }
  if (!row.is_active) {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
    return;
  }

  req.user = { id: row.id, name: row.name, email: row.email, role: row.role, is_active: row.is_active };
  req.sessionTokenHash = tokenHash;
  next();
}

function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.user || req.user.role !== 'admin') {
    res.status(403).json({ error: 'Akses khusus administrator.' });
    return;
  }
  next();
}

function createSession(userId: string): { token: string; expiresAt: string } {
  const token = generateSessionToken();
  const tokenHash = hashToken(token);
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);
  db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').run(
    tokenHash,
    userId,
    expires.toISOString(),
    now.toISOString()
  );
  return { token, expiresAt: expires.toISOString() };
}

function getAdminCount(): number {
  const row = db.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = 'admin'`).get() as { cnt: number };
  return Number(row?.cnt ?? 0);
}

// ---------- AUTH ROUTES ----------

app.get('/api/auth/status', (_req, res) => {
  const hasAdmin = getAdminCount() > 0;
  const envPasscode = (process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim();
  res.json({
    hasAdmin,
    adminBootstrapOpen: !hasAdmin || envPasscode.length > 0,
    bootstrapPasscodeRequired: envPasscode.length > 0,
    appName: getSetting('app_name', 'AZoice Studio'),
    appTagline: getSetting('app_tagline', 'AI Voice Generation Platform'),
    signupBonusCredits: Number(getSetting('signup_bonus_credits', '5000')) || 5000,
    ttsConfigured: getProviderHealth().configured,
  });
});

app.post('/api/auth/claim-admin', rateLimit('claim_admin', 10, 60_000), (req, res) => {
  const envPasscode = (process.env.ADMIN_BOOTSTRAP_PASSCODE || '').trim();
  const hasAdmin = getAdminCount() > 0;

  if (hasAdmin && !envPasscode) {
    res.status(403).json({ error: 'Akun administrator awal sudah diklaim.' });
    return;
  }

  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';

  if (envPasscode && !timingSafeStringMatch(passcode, envPasscode)) {
    res.status(403).json({ error: 'Kode aktivasi administrator tidak sesuai.' });
    return;
  }

  if (name.length < 2 || !isValidEmail(email) || password.length < 8) {
    res.status(400).json({ error: 'Nama minimal 2 karakter, email harus valid, dan kata sandi minimal 8 karakter.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'Email tersebut sudah terdaftar.' });
    return;
  }

  const now = new Date().toISOString();
  const userId = safeId('usr');
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'admin', 1, ?, ?)
  `).run(userId, name, email, hashPassword(password), now, now);

  addCredits({
    userId,
    amount: 50000,
    type: 'bonus',
    description: 'Saldo awal akun administrator AZoice Studio',
    idempotencyKey: `admin_init:${userId}`,
    createdBy: userId,
  });

  logActivity({
    userId,
    actorRole: 'admin',
    action: 'auth.admin_claimed',
    targetType: 'user',
    targetId: userId,
    summary: `Administrator awal (${email}) berhasil dibuat.`,
  });

  const session = createSession(userId);
  const wallet = ensureWallet(userId);
  res.status(201).json({
    token: session.token,
    user: { id: userId, name, email, role: 'admin', walletBalance: wallet.balance },
  });
});

app.post('/api/auth/register', rateLimit('register', 15, 60_000), (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama lengkap minimal 2 karakter.' });
    return;
  }
  if (!isValidEmail(email)) {
    res.status(400).json({ error: 'Format alamat email tidak valid.' });
    return;
  }
  if (password.length < 8) {
    res.status(400).json({ error: 'Kata sandi minimal 8 karakter.' });
    return;
  }

  const exists = db.prepare('SELECT id FROM users WHERE email = ?').get(email);
  if (exists) {
    res.status(409).json({ error: 'Email tersebut sudah terdaftar. Silakan masuk.' });
    return;
  }

  const now = new Date().toISOString();
  const userId = safeId('usr');
  db.prepare(`
    INSERT INTO users (id, name, email, password_hash, role, is_active, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'user', 1, ?, ?)
  `).run(userId, name, email, hashPassword(password), now, now);

  const bonus = Math.max(0, Number(getSetting('signup_bonus_credits', '5000')) || 5000);
  if (bonus > 0) {
    addCredits({
      userId,
      amount: bonus,
      type: 'bonus',
      description: 'Bonus kredit pendaftaran pengguna baru',
      idempotencyKey: `signup_bonus:${userId}`,
      createdBy: null,
    });
  } else {
    ensureWallet(userId);
  }

  logActivity({
    userId,
    actorRole: 'user',
    action: 'auth.registered',
    targetType: 'user',
    targetId: userId,
    summary: `Pengguna baru terdaftar (${email}).`,
  });

  const session = createSession(userId);
  const wallet = ensureWallet(userId);
  res.status(201).json({
    token: session.token,
    user: { id: userId, name, email, role: 'user', walletBalance: wallet.balance },
  });
});

app.post('/api/auth/login', rateLimit('login', 20, 60_000), (req, res) => {
  const email = sanitizeText(req.body?.email, 120).toLowerCase();
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!isValidEmail(email) || !password) {
    res.status(400).json({ error: 'Masukkan email dan kata sandi dengan benar.' });
    return;
  }

  const row = db
    .prepare('SELECT id, name, email, password_hash, role, is_active FROM users WHERE email = ?')
    .get(email) as (AuthUser & { password_hash: string }) | undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    res.status(401).json({ error: 'Email atau kata sandi tidak cocok.' });
    return;
  }
  if (!row.is_active) {
    res.status(403).json({ error: 'Akun Anda sedang dinonaktifkan oleh administrator.' });
    return;
  }

  const session = createSession(row.id);
  const wallet = ensureWallet(row.id);

  logActivity({
    userId: row.id,
    actorRole: row.role,
    action: 'auth.login',
    targetType: 'user',
    targetId: row.id,
    summary: `Pengguna masuk ke AZoice Studio.`,
  });

  res.json({
    token: session.token,
    user: {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      walletBalance: wallet.balance,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  if (req.sessionTokenHash) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.sessionTokenHash);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  const user = req.user!;
  const wallet = ensureWallet(user.id);
  res.json({
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      walletBalance: wallet.balance,
      totalUsed: wallet.total_used,
      totalPurchased: wallet.total_purchased,
    },
    settings: {
      creditsPerChar: Number(getSetting('credits_per_char', '1')) || 1,
      minCreditsPerGen: Number(getSetting('min_credits_per_gen', '10')) || 10,
      maxCharsPerGen: Number(getSetting('max_chars_per_gen', '3000')) || 3000,
      defaultModelId: getSetting('default_model_id', 'gemini-3.8-flash-lite-tts'),
      voiceReplicationEnabled: getSetting('voice_replication_enabled', 'false') === 'true',
      extendedLibraryEnabled: getSetting('extended_library_enabled', 'false') === 'true',
    },
  });
});

app.patch('/api/account/profile', requireAuth, (req, res) => {
  const name = sanitizeText(req.body?.name, 80);
  if (name.length < 2) {
    res.status(400).json({ error: 'Nama minimal 2 karakter.' });
    return;
  }
  db.prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?').run(
    name,
    new Date().toISOString(),
    req.user!.id
  );
  res.json({ ok: true, name });
});

app.patch('/api/account/password', requireAuth, (req, res) => {
  const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
  const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
  if (newPassword.length < 8) {
    res.status(400).json({ error: 'Kata sandi baru minimal 8 karakter.' });
    return;
  }
  const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(req.user!.id) as {
    password_hash: string;
  };
  if (!row || !verifyPassword(currentPassword, row.password_hash)) {
    res.status(400).json({ error: 'Kata sandi saat ini tidak sesuai.' });
    return;
  }
  db.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?').run(
    hashPassword(newPassword),
    new Date().toISOString(),
    req.user!.id
  );
  res.json({ ok: true });
});

// ---------- USER DASHBOARD ----------

app.get('/api/user/dashboard', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const wallet = ensureWallet(userId);

  const stats = db
    .prepare(`
      SELECT
        COUNT(*) AS total_audios,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN character_count ELSE 0 END), 0) AS total_chars
      FROM generated_audios
      WHERE user_id = ? AND deleted_at IS NULL
    `)
    .get(userId) as { total_audios: number; total_chars: number };

  const voiceCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM user_voices WHERE user_id = ? AND status != 'deleted'`)
    .get(userId) as { cnt: number };

  const presetCount = db
    .prepare(`SELECT COUNT(*) AS cnt FROM voice_presets WHERE user_id = ?`)
    .get(userId) as { cnt: number };

  const recentAudios = db
    .prepare(`
      SELECT id, title, voice_name, character_count, duration_seconds, output_format, credits_charged, status, created_at
      FROM generated_audios
      WHERE user_id = ? AND deleted_at IS NULL
      ORDER BY created_at DESC
      LIMIT 5
    `)
    .all(userId);

  const recentActivities = db
    .prepare(`
      SELECT id, action, summary, created_at
      FROM activity_logs
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 6
    `)
    .all(userId);

  res.json({
    metrics: {
      creditsBalance: wallet.balance,
      totalCharsUsed: Number(stats.total_chars ?? 0),
      totalAudios: Number(stats.total_audios ?? 0),
      ownedVoices: Number(voiceCount.cnt ?? 0),
      presetsCount: Number(presetCount.cnt ?? 0),
    },
    recentAudios,
    recentActivities,
    ttsConfigured: getProviderHealth().configured,
  });
});

// ---------- VOICES & FREQUENCY RANKING ----------

app.get('/api/voices', requireAuth, (req, res) => {
  const userId = req.user!.id;

  // Efficient SQL JOIN sorting by user's personal frequency & recency
  const systemVoices = db
    .prepare(`
      SELECT
        v.id, v.provider, v.voice_key, v.display_name, v.gender, v.description,
        v.recommended_style, v.language_support, v.accent_note, v.model_compatibility,
        v.is_default,
        COALESCE(u.use_count, 0) AS use_count,
        COALESCE(u.is_favorite, 0) AS is_favorite,
        u.last_used_at
      FROM voices v
      LEFT JOIN user_voice_usage u
        ON u.user_id = ? AND u.voice_key_ref = ('sys:' || v.id)
      WHERE v.is_active = 1
      ORDER BY COALESCE(u.is_favorite, 0) DESC, COALESCE(u.use_count, 0) DESC, u.last_used_at DESC, v.sort_order ASC
    `)
    .all(userId);

  const myVoices = db
    .prepare(`
      SELECT
        uv.id, uv.name, uv.base_voice_id, uv.gender, uv.description, uv.speaking_style,
        uv.speaking_speed, uv.pitch_mode, uv.source_type, uv.status,
        uv.reference_mime, uv.reference_size, uv.created_at,
        bv.display_name AS base_voice_name, bv.voice_key AS base_voice_key,
        vc.owner_name AS consent_owner_name, vc.consented_at,
        COALESCE(u.use_count, 0) AS use_count,
        COALESCE(u.is_favorite, 0) AS is_favorite,
        u.last_used_at
      FROM user_voices uv
      LEFT JOIN voices bv ON bv.id = uv.base_voice_id
      LEFT JOIN voice_consents vc ON vc.user_voice_id = uv.id
      LEFT JOIN user_voice_usage u
        ON u.user_id = ? AND u.voice_key_ref = ('usr:' || uv.id)
      WHERE uv.user_id = ? AND uv.status != 'deleted'
      ORDER BY COALESCE(u.is_favorite, 0) DESC, COALESCE(u.use_count, 0) DESC, u.last_used_at DESC, uv.created_at DESC
    `)
    .all(userId, userId);

  res.json({
    systemVoices,
    myVoices,
    extendedLibrary: {
      available: getSetting('extended_library_enabled', 'false') === 'true',
      statusLabel: 'Belum tersedia',
      message:
        'Extended Voice Library memerlukan konfigurasi endpoint eksternal khusus (mis. Google Cloud Text-to-Speech / Vertex AI) yang saat ini belum diaktifkan.',
      items: [],
    },
    voiceReplication: {
      available: getSetting('voice_replication_enabled', 'false') === 'true',
      statusLabel: 'Belum tersedia',
      message:
        'Endpoint Voice Replication langsung dari Google saat ini belum tersedia pada integrasi Gemini TTS standar. Anda dapat menyimpan rekaman referensi dengan persetujuan tertulis atau membuat Voice Persona berbasis Gemini 3.8 TTS.',
    },
  });
});

app.post('/api/voices/favorite', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const kind = req.body?.kind === 'usr' ? 'usr' : 'sys';
  const id = sanitizeText(req.body?.id, 80);
  if (!id) {
    res.status(400).json({ error: 'ID suara tidak valid.' });
    return;
  }

  // Verify target exists & ownership
  if (kind === 'sys') {
    const v = db.prepare('SELECT id FROM voices WHERE id = ? AND is_active = 1').get(id);
    if (!v) {
      res.status(404).json({ error: 'Suara tidak ditemukan.' });
      return;
    }
  } else {
    const uv = db.prepare(`SELECT id FROM user_voices WHERE id = ? AND user_id = ? AND status != 'deleted'`).get(id, userId);
    if (!uv) {
      res.status(404).json({ error: 'Suara milik Anda tidak ditemukan.' });
      return;
    }
  }

  const refKey = `${kind}:${id}`;
  const existing = db
    .prepare('SELECT id, is_favorite FROM user_voice_usage WHERE user_id = ? AND voice_key_ref = ?')
    .get(userId, refKey) as { id: string; is_favorite: number } | undefined;

  if (existing) {
    const nextVal = existing.is_favorite ? 0 : 1;
    db.prepare('UPDATE user_voice_usage SET is_favorite = ? WHERE id = ?').run(nextVal, existing.id);
    res.json({ isFavorite: nextVal === 1 });
  } else {
    db.prepare(`
      INSERT INTO user_voice_usage (id, user_id, voice_key_ref, voice_id, user_voice_id, use_count, is_favorite, last_used_at)
      VALUES (?, ?, ?, ?, ?, 0, 1, NULL)
    `).run(safeId('uvu'), userId, refKey, kind === 'sys' ? id : null, kind === 'usr' ? id : null);
    res.json({ isFavorite: true });
  }
});

// Preview real Google Gemini TTS voice (cached on disk per voice key)
app.post('/api/voices/:id/preview', requireAuth, rateLimit('preview', 20, 60_000), async (req, res) => {
  const voiceId = sanitizeText(req.params.id, 80);
  const voice = db
    .prepare('SELECT id, voice_key, display_name, recommended_style FROM voices WHERE id = ? AND is_active = 1')
    .get(voiceId) as
    | { id: string; voice_key: string; display_name: string; recommended_style: string }
    | undefined;

  if (!voice) {
    res.status(404).json({ error: 'Suara tidak ditemukan.' });
    return;
  }

  const previewDir = resolveSafePath(STORAGE_AUDIO_DIR, 'previews');
  fs.mkdirSync(previewDir, { recursive: true });
  const safePreviewName = voice.voice_key.toLowerCase().replace(/[^a-z0-9_-]/g, '');
  const previewPath = resolveSafePath(previewDir, `${safePreviewName || voice.id}.wav`);

  if (fs.existsSync(previewPath)) {
    res.setHeader('Content-Type', 'audio/wav');
    res.sendFile(previewPath);
    return;
  }

  try {
    const sampleText = `Halo, saya ${voice.display_name} dari AZoice Studio. Suara ini siap membantu produksi narasi dan konten bahasa Indonesia Anda dengan jernih dan natural.`;
    const result = await synthesizeSpeech({
      text: sampleText,
      voiceKey: voice.voice_key,
      style: voice.recommended_style || 'Natural',
      pitchMode: 'normal',
      languageCode: 'id-ID',
      modelId: 'gemini-3.8-flash-lite-tts',
      userId: req.user!.id,
      operation: 'voice_preview',
    });
    fs.writeFileSync(previewPath, result.wavBuffer);
    res.setHeader('Content-Type', 'audio/wav');
    res.send(result.wavBuffer);
  } catch (err) {
    res.status(503).json({ error: err instanceof Error ? err.message : 'Preview suara gagal dibuat.' });
  }
});

// Create My Voice (Voice Persona or Voice Replication request with mandatory consent)
app.post('/api/my-voices', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const name = sanitizeText(req.body?.name, 80);
  const description = sanitizeText(req.body?.description, 240);
  const sourceType = req.body?.sourceType === 'replication' ? 'replication' : 'persona';
  const baseVoiceId = sanitizeText(req.body?.baseVoiceId, 80);
  const speakingStyle = sanitizeText(req.body?.speakingStyle, 40) || 'Natural';
  const speakingSpeed = Math.max(0.7, Math.min(1.5, Number(req.body?.speakingSpeed) || 1.0));
  const pitchMode = ['low', 'normal', 'high'].includes(req.body?.pitchMode) ? req.body.pitchMode : 'normal';
  const rightsConfirmed = req.body?.rightsConfirmed === true;
  const ownerName = sanitizeText(req.body?.ownerName, 80);

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama suara minimal 2 karakter.' });
    return;
  }

  let resolvedGender: 'female' | 'male' = req.body?.gender === 'male' ? 'male' : 'female';
  let resolvedBaseVoiceId: string | null = null;

  if (baseVoiceId) {
    const bv = db.prepare('SELECT id, gender FROM voices WHERE id = ? AND is_active = 1').get(baseVoiceId) as
      | { id: string; gender: 'female' | 'male' }
      | undefined;
    if (!bv) {
      res.status(400).json({ error: 'Suara dasar Google tidak valid.' });
      return;
    }
    resolvedBaseVoiceId = bv.id;
    resolvedGender = bv.gender;
  } else if (sourceType === 'persona') {
    res.status(400).json({ error: 'Pilih suara dasar untuk Voice Persona.' });
    return;
  }

  // Mandatory consent check for Voice Replication
  let refRelPath: string | null = null;
  let refMime: string | null = null;
  let refSize = 0;

  if (sourceType === 'replication') {
    if (!rightsConfirmed || ownerName.length < 2) {
      res.status(400).json({
        error: 'Persetujuan hak suara dan nama pemilik suara wajib diisi sebelum menyimpan rekaman referensi.',
      });
      return;
    }

    const base64Audio = typeof req.body?.referenceAudioBase64 === 'string' ? req.body.referenceAudioBase64 : '';
    if (base64Audio) {
      const cleaned = base64Audio.replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleaned, 'base64');
      if (buf.length > 10 * 1024 * 1024) {
        res.status(400).json({ error: 'Ukuran file referensi maksimal 10 MB.' });
        return;
      }
      const detectedMime = detectAudioMime(buf);
      if (!detectedMime) {
        res.status(400).json({ error: 'Format file audio tidak dikenali. Gunakan WAV, MP3, OGG, M4A, atau WebM.' });
        return;
      }
      const extMap: Record<string, string> = {
        'audio/wav': 'wav',
        'audio/mpeg': 'mp3',
        'audio/ogg': 'ogg',
        'audio/webm': 'webm',
        'audio/mp4': 'm4a',
      };
      const ext = extMap[detectedMime] ?? 'wav';
      const userRefDir = resolveSafePath(STORAGE_REFS_DIR, userId);
      fs.mkdirSync(userRefDir, { recursive: true });
      const fileName = `${safeId('ref')}.${ext}`;
      refRelPath = path.join(userId, fileName);
      fs.writeFileSync(resolveSafePath(STORAGE_REFS_DIR, refRelPath), buf);
      refMime = detectedMime;
      refSize = buf.length;
    } else {
      res.status(400).json({ error: 'Unggah rekaman suara referensi untuk pengajuan voice cloning.' });
      return;
    }
  }

  const replicationEnabled = getSetting('voice_replication_enabled', 'false') === 'true';
  const status = sourceType === 'persona' ? 'active' : replicationEnabled ? 'pending_provider' : 'unavailable';
  const voiceId = safeId('uv');
  const now = new Date().toISOString();

  db.prepare(`
    INSERT INTO user_voices (
      id, user_id, name, base_voice_id, gender, description, speaking_style, speaking_speed, pitch_mode,
      source_type, status, reference_file_path, reference_mime, reference_size, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    voiceId,
    userId,
    name,
    resolvedBaseVoiceId,
    resolvedGender,
    description,
    speakingStyle,
    speakingSpeed,
    pitchMode,
    sourceType,
    status,
    refRelPath,
    refMime,
    refSize,
    now,
    now
  );

  if (sourceType === 'replication') {
    db.prepare(`
      INSERT INTO voice_consents (id, user_voice_id, user_id, rights_confirmed, owner_name, consent_statement, consented_at, ip_address)
      VALUES (?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      safeId('vcs'),
      voiceId,
      userId,
      ownerName,
      'Saya menyatakan memiliki hak sah dan izin eksplisit dari pemilik suara untuk menyimpan serta memproses rekaman referensi ini.',
      now,
      req.ip || ''
    );
  }

  logActivity({
    userId,
    actorRole: req.user!.role,
    action: sourceType === 'replication' ? 'voice.replication_submitted' : 'voice.persona_created',
    targetType: 'user_voice',
    targetId: voiceId,
    summary:
      sourceType === 'replication'
        ? `Rekaman referensi suara "${name}" disimpan dengan persetujuan pemilik.`
        : `Voice Persona "${name}" dibuat.`,
  });

  res.status(201).json({
    id: voiceId,
    status,
    message:
      status === 'unavailable'
        ? 'Rekaman referensi dan persetujuan tersimpan aman. Endpoint Google Voice Replication saat ini berstatus Belum tersedia.'
        : 'Voice Persona berhasil ditambahkan dan siap digunakan di TTS Studio.',
  });
});

app.get('/api/my-voices/:id/reference', requireAuth, (req, res) => {
  const voiceId = sanitizeText(req.params.id, 80);
  const row = db
    .prepare('SELECT user_id, reference_file_path, reference_mime FROM user_voices WHERE id = ?')
    .get(voiceId) as
    | { user_id: string; reference_file_path: string | null; reference_mime: string | null }
    | undefined;

  if (!row || !row.reference_file_path) {
    res.status(404).json({ error: 'File referensi tidak ditemukan.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke file ini.' });
    return;
  }
  const absPath = resolveSafePath(STORAGE_REFS_DIR, row.reference_file_path);
  if (!fs.existsSync(absPath)) {
    res.status(404).json({ error: 'File referensi tidak tersedia di penyimpanan.' });
    return;
  }
  res.setHeader('Content-Type', row.reference_mime || 'audio/wav');
  res.sendFile(absPath);
});

app.delete('/api/my-voices/:id', requireAuth, (req, res) => {
  const voiceId = sanitizeText(req.params.id, 80);
  const row = db
    .prepare('SELECT id, user_id, name, reference_file_path FROM user_voices WHERE id = ? AND status != ?')
    .get(voiceId, 'deleted') as
    | { id: string; user_id: string; name: string; reference_file_path: string | null }
    | undefined;

  if (!row) {
    res.status(404).json({ error: 'Suara tidak ditemukan.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Anda tidak berhak menghapus suara ini.' });
    return;
  }

  if (row.reference_file_path) {
    try {
      const abs = resolveSafePath(STORAGE_REFS_DIR, row.reference_file_path);
      if (fs.existsSync(abs)) fs.unlinkSync(abs);
    } catch {
      // ignore missing file
    }
  }

  db.prepare(`UPDATE user_voices SET status = 'deleted', reference_file_path = NULL, updated_at = ? WHERE id = ?`).run(
    new Date().toISOString(),
    voiceId
  );

  logActivity({
    userId: req.user!.id,
    actorRole: req.user!.role,
    action: 'voice.deleted',
    targetType: 'user_voice',
    targetId: voiceId,
    summary: `Suara "${row.name}" dihapus.`,
  });

  res.json({ ok: true });
});

// ---------- VOICE PRESETS ----------

app.get('/api/presets', requireAuth, (req, res) => {
  const rows = db
    .prepare(`
      SELECT
        p.id, p.name, p.voice_id, p.user_voice_id, p.category,
        p.speaking_style, p.speaking_speed, p.pitch_mode, p.model_id,
        p.last_used_at, p.created_at,
        v.display_name AS system_voice_name,
        uv.name AS user_voice_name
      FROM voice_presets p
      LEFT JOIN voices v ON v.id = p.voice_id
      LEFT JOIN user_voices uv ON uv.id = p.user_voice_id
      WHERE p.user_id = ?
      ORDER BY COALESCE(p.last_used_at, p.created_at) DESC
    `)
    .all(req.user!.id);
  res.json({ presets: rows });
});

app.post('/api/presets', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const name = sanitizeText(req.body?.name, 80);
  const category = ['female', 'male', 'mine'].includes(req.body?.category) ? req.body.category : 'female';
  const voiceId = sanitizeText(req.body?.voiceId, 80) || null;
  const userVoiceId = sanitizeText(req.body?.userVoiceId, 80) || null;
  const speakingStyle = sanitizeText(req.body?.speakingStyle, 40) || 'Natural';
  const speakingSpeed = Math.max(0.7, Math.min(1.5, Number(req.body?.speakingSpeed) || 1.0));
  const pitchMode = ['low', 'normal', 'high'].includes(req.body?.pitchMode) ? req.body.pitchMode : 'normal';
  const modelId =
    req.body?.modelId === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama preset minimal 2 karakter.' });
    return;
  }
  if (!voiceId && !userVoiceId) {
    res.status(400).json({ error: 'Pilih suara sebelum menyimpan preset.' });
    return;
  }

  if (userVoiceId) {
    const owned = db
      .prepare(`SELECT id FROM user_voices WHERE id = ? AND user_id = ? AND status != 'deleted'`)
      .get(userVoiceId, userId);
    if (!owned) {
      res.status(403).json({ error: 'Voice milik pengguna tidak valid.' });
      return;
    }
  } else if (voiceId) {
    const sys = db.prepare('SELECT id FROM voices WHERE id = ? AND is_active = 1').get(voiceId);
    if (!sys) {
      res.status(404).json({ error: 'Suara Google tidak ditemukan.' });
      return;
    }
  }

  const now = new Date().toISOString();
  const id = safeId('prs');
  db.prepare(`
    INSERT INTO voice_presets (
      id, user_id, name, voice_id, user_voice_id, category, speaking_style, speaking_speed, pitch_mode, model_id, last_used_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?)
  `).run(id, userId, name, voiceId, userVoiceId, category, speakingStyle, speakingSpeed, pitchMode, modelId, now, now);

  logActivity({
    userId,
    actorRole: req.user!.role,
    action: 'preset.created',
    targetType: 'voice_preset',
    targetId: id,
    summary: `Preset suara "${name}" disimpan.`,
  });

  res.status(201).json({ id });
});

app.post('/api/presets/:id/touch', requireAuth, (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const owned = db.prepare('SELECT id FROM voice_presets WHERE id = ? AND user_id = ?').get(id, req.user!.id);
  if (!owned) {
    res.status(404).json({ error: 'Preset tidak ditemukan.' });
    return;
  }
  const now = new Date().toISOString();
  db.prepare('UPDATE voice_presets SET last_used_at = ?, updated_at = ? WHERE id = ?').run(now, now, id);
  res.json({ ok: true });
});

app.delete('/api/presets/:id', requireAuth, (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const owned = db.prepare('SELECT id, name FROM voice_presets WHERE id = ? AND user_id = ?').get(id, req.user!.id) as
    | { id: string; name: string }
    | undefined;
  if (!owned) {
    res.status(404).json({ error: 'Preset tidak ditemukan.' });
    return;
  }
  db.prepare('DELETE FROM voice_presets WHERE id = ?').run(id);
  res.json({ ok: true });
});

// ---------- TTS GENERATION & AUDIO HISTORY ----------

app.post('/api/tts/generate', requireAuth, rateLimit('tts_gen', 15, 60_000), (req, res) => {
  const userId = req.user!.id;
  const maxChars = Math.max(100, Number(getSetting('max_chars_per_gen', '3000')) || 3000);

  const text = sanitizeText(req.body?.text, maxChars + 1);
  const titleInput = sanitizeText(req.body?.title, 100);
  const voiceId = sanitizeText(req.body?.voiceId, 80) || null;
  const userVoiceId = sanitizeText(req.body?.userVoiceId, 80) || null;
  const speakingStyle = sanitizeText(req.body?.speakingStyle, 40) || 'Natural';
  const speakingSpeed = Math.max(0.7, Math.min(1.5, Number(req.body?.speakingSpeed) || 1.0));
  const pitchMode = (['low', 'normal', 'high'].includes(req.body?.pitchMode) ? req.body.pitchMode : 'normal') as
    | 'low'
    | 'normal'
    | 'high';
  const languageCode = ['id-ID', 'en-US'].includes(req.body?.languageCode) ? req.body.languageCode : 'id-ID';
  const modelId =
    req.body?.modelId === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';
  const outputFormat: 'wav' | 'mp3' = req.body?.outputFormat === 'mp3' ? 'mp3' : 'wav';
  const idempotencyKey = sanitizeText(req.body?.idempotencyKey, 100) || safeId('idem');

  if (text.length < 3) {
    res.status(400).json({ error: 'Masukkan minimal 3 karakter teks untuk diubah menjadi suara.' });
    return;
  }
  if (text.length > maxChars) {
    res.status(400).json({ error: `Panjang teks melebihi batas maksimal ${maxChars.toLocaleString('id-ID')} karakter.` });
    return;
  }

  // Idempotency replay protection
  const existingAudio = db
    .prepare('SELECT id, status, credits_charged FROM generated_audios WHERE idempotency_key = ? AND user_id = ?')
    .get(idempotencyKey, userId) as { id: string; status: string; credits_charged: number } | undefined;
  if (existingAudio) {
    res.status(200).json({
      id: existingAudio.id,
      status: existingAudio.status,
      creditsCharged: existingAudio.credits_charged,
      duplicate: true,
    });
    return;
  }

  // Resolve voice safely on backend
  let resolvedVoiceKey = '';
  let resolvedVoiceName = '';
  let resolvedCategory = 'female';
  let resolvedVoiceKeyRef = '';
  let resolvedSysId: string | null = null;
  let resolvedUserVoiceId: string | null = null;

  if (userVoiceId) {
    const uv = db
      .prepare(`
        SELECT uv.id, uv.name, uv.base_voice_id, uv.status, v.voice_key, v.gender
        FROM user_voices uv
        LEFT JOIN voices v ON v.id = uv.base_voice_id
        WHERE uv.id = ? AND uv.user_id = ? AND uv.status != 'deleted'
      `)
      .get(userVoiceId, userId) as
      | { id: string; name: string; base_voice_id: string | null; status: string; voice_key: string | null; gender: string | null }
      | undefined;
    if (!uv) {
      res.status(404).json({ error: 'Voice kustom tidak ditemukan.' });
      return;
    }
    if (uv.status !== 'active' || !uv.voice_key) {
      res.status(400).json({ error: 'Voice ini belum aktif di penyedia Google dan belum dapat digunakan untuk generate.' });
      return;
    }
    resolvedVoiceKey = uv.voice_key;
    resolvedVoiceName = uv.name;
    resolvedCategory = 'mine';
    resolvedUserVoiceId = uv.id;
    resolvedVoiceKeyRef = `usr:${uv.id}`;
  } else {
    const sys = db
      .prepare('SELECT id, voice_key, display_name, gender FROM voices WHERE id = ? AND is_active = 1')
      .get(voiceId || 'voice_kore') as
      | { id: string; voice_key: string; display_name: string; gender: string }
      | undefined;
    if (!sys) {
      res.status(404).json({ error: 'Suara Google yang dipilih tidak tersedia.' });
      return;
    }
    resolvedVoiceKey = sys.voice_key;
    resolvedVoiceName = sys.display_name;
    resolvedCategory = sys.gender;
    resolvedSysId = sys.id;
    resolvedVoiceKeyRef = `sys:${sys.id}`;
  }

  const creditsRequired = calculateCredits(text.length);
  const audioId = safeId('aud');
  const title = titleInput || text.slice(0, 48).trim() + (text.length > 48 ? '...' : '');
  const now = new Date().toISOString();

  // Atomically charge credits first (prevents race condition double-spend)
  let chargeResult: { balanceAfter: number; transactionId: string; duplicate: boolean };
  try {
    chargeResult = chargeCreditsAtomic({
      userId,
      amount: creditsRequired,
      referenceId: audioId,
      idempotencyKey: `charge:${idempotencyKey}`,
      description: `Generate audio "${title}" (${text.length} karakter)`,
    });
  } catch (err) {
    res.status(402).json({ error: err instanceof Error ? err.message : 'Saldo kredit tidak mencukupi.' });
    return;
  }

  db.prepare(`
    INSERT INTO generated_audios (
      id, user_id, title, source_text, character_count, voice_id, user_voice_id, voice_name, category,
      model_id, speaking_style, speaking_speed, pitch_mode, language_code, output_format,
      credits_charged, idempotency_key, status, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'queued', ?, ?)
  `).run(
    audioId,
    userId,
    title,
    text,
    text.length,
    resolvedSysId,
    resolvedUserVoiceId,
    resolvedVoiceName,
    resolvedCategory,
    modelId,
    speakingStyle,
    speakingSpeed,
    pitchMode,
    languageCode,
    outputFormat,
    creditsRequired,
    idempotencyKey,
    now,
    now
  );

  enqueueTtsJob({
    audioId,
    userId,
    voiceKey: resolvedVoiceKey,
    voiceKeyRef: resolvedVoiceKeyRef,
    voiceId: resolvedSysId,
    userVoiceId: resolvedUserVoiceId,
    text,
    speakingStyle,
    speakingSpeed,
    pitchMode,
    languageCode,
    modelId,
    outputFormat,
    creditsCharged: creditsRequired,
  });

  res.status(202).json({
    id: audioId,
    title,
    status: 'queued',
    creditsCharged: creditsRequired,
    balanceAfter: chargeResult.balanceAfter,
    queue: getQueueStatus(),
  });
});

app.get('/api/audios', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const search = sanitizeText(req.query.search, 80);
  const dateFrom = sanitizeText(req.query.dateFrom, 20);
  const dateTo = sanitizeText(req.query.dateTo, 20);
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(50, Math.max(5, Number(req.query.pageSize) || 12));
  const offset = (page - 1) * pageSize;

  const where: string[] = ['user_id = ?', 'deleted_at IS NULL'];
  const params: Array<string | number> = [userId];

  if (search) {
    where.push('(title LIKE ? OR source_text LIKE ? OR voice_name LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like);
  }
  if (dateFrom) {
    where.push('created_at >= ?');
    params.push(`${dateFrom}T00:00:00.000Z`);
  }
  if (dateTo) {
    where.push('created_at <= ?');
    params.push(`${dateTo}T23:59:59.999Z`);
  }

  const whereSql = where.join(' AND ');
  const countRow = db.prepare(`SELECT COUNT(*) AS cnt FROM generated_audios WHERE ${whereSql}`).get(...params) as {
    cnt: number;
  };
  const items = db
    .prepare(`
      SELECT
        id, title, source_text, character_count, voice_name, category, model_id,
        speaking_style, speaking_speed, pitch_mode, language_code, output_format,
        file_size, duration_seconds, credits_charged, status, error_message, created_at
      FROM generated_audios
      WHERE ${whereSql}
      ORDER BY created_at DESC
      LIMIT ? OFFSET ?
    `)
    .all(...params, pageSize, offset);

  res.json({
    items,
    total: Number(countRow.cnt ?? 0),
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(Number(countRow.cnt ?? 0) / pageSize)),
  });
});

app.get('/api/audios/:id', requireAuth, (req, res) => {
  const audioId = sanitizeText(req.params.id, 80);
  const row = db
    .prepare('SELECT * FROM generated_audios WHERE id = ? AND deleted_at IS NULL')
    .get(audioId) as Record<string, unknown> | undefined;
  if (!row) {
    res.status(404).json({ error: 'Audio tidak ditemukan.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke audio ini.' });
    return;
  }
  res.json({ audio: row });
});

app.get('/api/audios/:id/file', requireAuth, async (req, res) => {
  const audioId = sanitizeText(req.params.id, 80);
  const requestedFormat = req.query.format === 'mp3' ? 'mp3' : req.query.format === 'wav' ? 'wav' : null;
  const download = req.query.download === '1';

  const row = db
    .prepare('SELECT id, user_id, title, file_path, output_format, status FROM generated_audios WHERE id = ? AND deleted_at IS NULL')
    .get(audioId) as
    | { id: string; user_id: string; title: string; file_path: string | null; output_format: string; status: string }
    | undefined;

  if (!row || !row.file_path || row.status !== 'completed') {
    res.status(404).json({ error: 'File audio belum tersedia.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Anda tidak memiliki akses ke file audio ini.' });
    return;
  }

  const absPath = resolveSafePath(STORAGE_AUDIO_DIR, row.file_path);
  if (!fs.existsSync(absPath)) {
    res.status(404).json({ error: 'File audio tidak ditemukan pada server.' });
    return;
  }

  const safeSlug = row.title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48) || 'azoice_audio';

  if (requestedFormat === 'mp3' && row.output_format === 'wav') {
    try {
      const tmpPath = resolveSafePath(STORAGE_AUDIO_DIR, `${row.user_id}/${row.id}_dl.mp3`);
      const buf = await convertWavToMp3Buffer(absPath, tmpPath);
      res.setHeader('Content-Type', 'audio/mpeg');
      if (download) res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.mp3"`);
      res.send(buf);
      return;
    } catch {
      res.status(500).json({ error: 'Konversi MP3 gagal diproses.' });
      return;
    }
  }

  const mime = row.output_format === 'mp3' ? 'audio/mpeg' : 'audio/wav';
  res.setHeader('Content-Type', mime);
  if (download) {
    res.setHeader('Content-Disposition', `attachment; filename="${safeSlug}.${row.output_format}"`);
  }
  res.sendFile(absPath);
});

app.delete('/api/audios/:id', requireAuth, (req, res) => {
  const audioId = sanitizeText(req.params.id, 80);
  const row = db
    .prepare('SELECT id, user_id, title, file_path FROM generated_audios WHERE id = ? AND deleted_at IS NULL')
    .get(audioId) as { id: string; user_id: string; title: string; file_path: string | null } | undefined;

  if (!row) {
    res.status(404).json({ error: 'Audio tidak ditemukan.' });
    return;
  }
  if (row.user_id !== req.user!.id && req.user!.role !== 'admin') {
    res.status(403).json({ error: 'Anda tidak berhak menghapus audio ini.' });
    return;
  }

  if (row.file_path) {
    try {
      const abs = resolveSafePath(STORAGE_AUDIO_DIR, row.file_path);
      if (fs.existsSync(abs)) fs.unlinkSync(abs);
    } catch {
      // ignore missing file
    }
  }

  db.prepare('UPDATE generated_audios SET deleted_at = ?, file_path = NULL, updated_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    new Date().toISOString(),
    audioId
  );

  res.json({ ok: true });
});

// ---------- CREDITS & PACKAGES ----------

app.get('/api/credits', requireAuth, (req, res) => {
  const userId = req.user!.id;
  const wallet = ensureWallet(userId);
  const transactions = db
    .prepare(`
      SELECT id, type, amount, balance_after, description, reference_type, reference_id, created_at
      FROM credit_transactions
      WHERE user_id = ?
      ORDER BY created_at DESC
      LIMIT 60
    `)
    .all(userId);
  const plans = db
    .prepare('SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC')
    .all();

  res.json({
    wallet,
    pricing: {
      creditsPerChar: Number(getSetting('credits_per_char', '1')) || 1,
      minCreditsPerGen: Number(getSetting('min_credits_per_gen', '10')) || 10,
      maxCharsPerGen: Number(getSetting('max_chars_per_gen', '3000')) || 3000,
    },
    transactions,
    plans,
  });
});

// ---------- ADMIN ROUTES ----------

app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  const userStats = db
    .prepare(`SELECT COUNT(*) AS total, COALESCE(SUM(is_active), 0) AS active FROM users`)
    .get() as { total: number; active: number };

  const audioStats = db
    .prepare(`
      SELECT
        COUNT(*) AS total_audios,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN character_count ELSE 0 END), 0) AS total_chars,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN credits_charged ELSE 0 END), 0) AS total_credits_used
      FROM generated_audios
      WHERE deleted_at IS NULL
    `)
    .get() as { total_audios: number; total_chars: number; total_credits_used: number };

  const apiStats = db
    .prepare(`
      SELECT
        COUNT(*) AS total_calls,
        COALESCE(SUM(CASE WHEN status = 'success' THEN 1 ELSE 0 END), 0) AS success_calls,
        COALESCE(SUM(CASE WHEN status IN ('error', 'rate_limited', 'cooldown') THEN 1 ELSE 0 END), 0) AS error_calls,
        COALESCE(AVG(CASE WHEN status = 'success' THEN latency_ms END), 0) AS avg_latency_ms
      FROM google_api_usage_logs
    `)
    .get() as { total_calls: number; success_calls: number; error_calls: number; avg_latency_ms: number };

  const recentLogs = db
    .prepare(`SELECT * FROM activity_logs ORDER BY created_at DESC LIMIT 12`)
    .all();

  const recentApiLogs = db
    .prepare(`SELECT * FROM google_api_usage_logs ORDER BY created_at DESC LIMIT 12`)
    .all();

  res.json({
    metrics: {
      totalUsers: Number(userStats.total ?? 0),
      activeUsers: Number(userStats.active ?? 0),
      totalCharsProcessed: Number(audioStats.total_chars ?? 0),
      totalAudios: Number(audioStats.total_audios ?? 0),
      totalCreditsUsed: Number(audioStats.total_credits_used ?? 0),
      totalApiCalls: Number(apiStats.total_calls ?? 0),
      apiSuccessCalls: Number(apiStats.success_calls ?? 0),
      apiErrorCalls: Number(apiStats.error_calls ?? 0),
      avgLatencyMs: Math.round(Number(apiStats.avg_latency_ms ?? 0)),
    },
    providerHealth: getProviderHealth(),
    queue: getQueueStatus(),
    recentLogs,
    recentApiLogs,
  });
});

app.get('/api/admin/users', requireAuth, requireAdmin, (_req, res) => {
  const users = db
    .prepare(`
      SELECT
        u.id, u.name, u.email, u.role, u.is_active, u.created_at,
        COALESCE(w.balance, 0) AS balance,
        COALESCE(w.total_used, 0) AS total_used,
        (SELECT COUNT(*) FROM generated_audios g WHERE g.user_id = u.id AND g.deleted_at IS NULL) AS total_audios
      FROM users u
      LEFT JOIN credit_wallets w ON w.user_id = u.id
      ORDER BY u.created_at DESC
    `)
    .all();
  res.json({ users });
});

app.patch('/api/admin/users/:id', requireAuth, requireAdmin, (req, res) => {
  const targetId = sanitizeText(req.params.id, 80);
  const target = db.prepare('SELECT id, role, is_active, email FROM users WHERE id = ?').get(targetId) as
    | { id: string; role: string; is_active: number; email: string }
    | undefined;
  if (!target) {
    res.status(404).json({ error: 'Pengguna tidak ditemukan.' });
    return;
  }

  const nextActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : target.is_active;
  const nextRole = req.body?.role === 'admin' || req.body?.role === 'user' ? req.body.role : target.role;

  if (targetId === req.user!.id && nextActive === 0) {
    res.status(400).json({ error: 'Anda tidak dapat menonaktifkan akun Anda sendiri.' });
    return;
  }

  db.prepare('UPDATE users SET is_active = ?, role = ?, updated_at = ? WHERE id = ?').run(
    nextActive,
    nextRole,
    new Date().toISOString(),
    targetId
  );

  logActivity({
    userId: req.user!.id,
    actorRole: 'admin',
    action: 'admin.user_updated',
    targetType: 'user',
    targetId,
    summary: `Akun ${target.email} diperbarui (role: ${nextRole}, aktif: ${nextActive === 1 ? 'Ya' : 'Tidak'}).`,
  });

  res.json({ ok: true });
});

app.post('/api/admin/users/:id/credits', requireAuth, requireAdmin, (req, res) => {
  const targetId = sanitizeText(req.params.id, 80);
  const amount = Number(req.body?.amount);
  const description = sanitizeText(req.body?.description, 160) || 'Penyesuaian kredit oleh administrator';

  if (!Number.isInteger(amount) || amount === 0 || Math.abs(amount) > 5_000_000) {
    res.status(400).json({ error: 'Nominal penyesuaian kredit harus bilangan bulat non-nol.' });
    return;
  }

  try {
    const result = addCredits({
      userId: targetId,
      amount,
      type: 'admin_adjust',
      description,
      createdBy: req.user!.id,
      referenceType: 'admin_adjust',
      referenceId: req.user!.id,
    });
    logActivity({
      userId: req.user!.id,
      actorRole: 'admin',
      action: 'admin.credits_adjusted',
      targetType: 'user',
      targetId,
      summary: `Kredit disesuaikan sebesar ${amount > 0 ? `+${amount}` : amount}.`,
    });
    res.json({ ok: true, balanceAfter: result.balanceAfter });
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menyesuaikan kredit.' });
  }
});

app.get('/api/admin/voices', requireAuth, requireAdmin, (_req, res) => {
  const voices = db.prepare('SELECT * FROM voices ORDER BY sort_order ASC').all();
  const userVoices = db
    .prepare(`
      SELECT uv.*, u.name AS owner_user_name, u.email AS owner_email, vc.owner_name AS consent_owner, vc.consented_at
      FROM user_voices uv
      JOIN users u ON u.id = uv.user_id
      LEFT JOIN voice_consents vc ON vc.user_voice_id = uv.id
      WHERE uv.status != 'deleted'
      ORDER BY uv.created_at DESC
    `)
    .all();
  res.json({ voices, userVoices });
});

app.patch('/api/admin/voices/:id', requireAuth, requireAdmin, (req, res) => {
  const id = sanitizeText(req.params.id, 80);
  const existing = db.prepare('SELECT * FROM voices WHERE id = ?').get(id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'Suara tidak ditemukan.' });
    return;
  }

  const displayName = sanitizeText(req.body?.displayName, 60) || String(existing.display_name);
  const description = sanitizeText(req.body?.description, 260) || String(existing.description);
  const isActive = typeof req.body?.isActive === 'boolean' ? (req.body.isActive ? 1 : 0) : Number(existing.is_active);
  const recommendedStyle = sanitizeText(req.body?.recommendedStyle, 40) || String(existing.recommended_style);

  db.prepare(`
    UPDATE voices SET display_name = ?, description = ?, recommended_style = ?, is_active = ?, updated_at = ?
    WHERE id = ?
  `).run(displayName, description, recommendedStyle, isActive, new Date().toISOString(), id);

  res.json({ ok: true });
});

app.get('/api/admin/plans', requireAuth, requireAdmin, (_req, res) => {
  const plans = db.prepare('SELECT * FROM subscription_plans ORDER BY sort_order ASC').all();
  res.json({ plans });
});

app.post('/api/admin/plans', requireAuth, requireAdmin, (req, res) => {
  const id = sanitizeText(req.body?.id, 60) || safeId('plan');
  const name = sanitizeText(req.body?.name, 60);
  const audienceLabel = sanitizeText(req.body?.audienceLabel, 80);
  const priceIdr = Math.max(0, Math.round(Number(req.body?.priceIdr) || 0));
  const creditsAmount = Math.max(100, Math.round(Number(req.body?.creditsAmount) || 0));
  const maxCharsPerGen = Math.max(100, Math.round(Number(req.body?.maxCharsPerGen) || 3000));
  const durationDays = Math.max(1, Math.round(Number(req.body?.durationDays) || 30));
  const description = sanitizeText(req.body?.description, 240);
  const isActive = req.body?.isActive === false ? 0 : 1;

  if (name.length < 2) {
    res.status(400).json({ error: 'Nama paket minimal 2 karakter.' });
    return;
  }

  db.prepare(`
    INSERT INTO subscription_plans (
      id, name, audience_label, price_idr, credits_amount, max_chars_per_gen, duration_days, description, is_active, sort_order
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 10)
    ON CONFLICT(id) DO UPDATE SET
      name = excluded.name,
      audience_label = excluded.audience_label,
      price_idr = excluded.price_idr,
      credits_amount = excluded.credits_amount,
      max_chars_per_gen = excluded.max_chars_per_gen,
      duration_days = excluded.duration_days,
      description = excluded.description,
      is_active = excluded.is_active
  `).run(id, name, audienceLabel, priceIdr, creditsAmount, maxCharsPerGen, durationDays, description, isActive);

  res.json({ ok: true, id });
});

app.get('/api/admin/api-health', requireAuth, requireAdmin, (_req, res) => {
  const logs = db
    .prepare('SELECT * FROM google_api_usage_logs ORDER BY created_at DESC LIMIT 80')
    .all();
  res.json({
    providerHealth: getProviderHealth(),
    policy: {
      autoRetryEnabled: getSetting('auto_retry_enabled', 'true') === 'true',
      maxRetries: Number(getSetting('max_retries', '2')) || 2,
      cooldownSeconds: Number(getSetting('cooldown_seconds', '60')) || 60,
      defaultModelId: getSetting('default_model_id', 'gemini-3.8-flash-lite-tts'),
    },
    logs,
  });
});

app.post('/api/admin/api-health/test', requireAuth, requireAdmin, async (req, res) => {
  try {
    const started = Date.now();
    await synthesizeSpeech({
      text: 'Tes koneksi AZoice Studio.',
      voiceKey: 'Kore',
      style: 'Natural',
      pitchMode: 'normal',
      languageCode: 'id-ID',
      modelId: 'gemini-3.8-flash-lite-tts',
      userId: req.user!.id,
      operation: 'admin_health_test',
    });
    res.json({ ok: true, latencyMs: Date.now() - started, providerHealth: getProviderHealth() });
  } catch (err) {
    res.status(503).json({
      ok: false,
      error: err instanceof Error ? err.message : 'Uji koneksi gagal.',
      providerHealth: getProviderHealth(),
    });
  }
});

app.get('/api/admin/settings', requireAuth, requireAdmin, (_req, res) => {
  const rows = db.prepare('SELECT key, value, updated_at FROM application_settings ORDER BY key ASC').all() as Array<{
    key: string;
    value: string;
    updated_at: string;
  }>;
  const map: Record<string, string> = {};
  for (const r of rows) map[r.key] = r.value;
  res.json({ settings: map });
});

app.put('/api/admin/settings', requireAuth, requireAdmin, (req, res) => {
  const allowedKeys = new Set([
    'app_name',
    'app_tagline',
    'credits_per_char',
    'min_credits_per_gen',
    'max_chars_per_gen',
    'signup_bonus_credits',
    'default_model_id',
    'voice_replication_enabled',
    'extended_library_enabled',
    'auto_retry_enabled',
    'max_retries',
    'cooldown_seconds',
    'default_output_format',
  ]);

  const updates = req.body?.settings;
  if (!updates || typeof updates !== 'object') {
    res.status(400).json({ error: 'Payload pengaturan tidak valid.' });
    return;
  }

  for (const [key, rawVal] of Object.entries(updates)) {
    if (!allowedKeys.has(key)) continue;
    setSetting(key, sanitizeText(String(rawVal ?? ''), 120));
  }

  logActivity({
    userId: req.user!.id,
    actorRole: 'admin',
    action: 'admin.settings_updated',
    targetType: 'settings',
    targetId: 'global',
    summary: 'Pengaturan aplikasi diperbarui oleh administrator.',
  });

  res.json({ ok: true });
});

app.get('/api/admin/audios', requireAuth, requireAdmin, (_req, res) => {
  const items = db
    .prepare(`
      SELECT g.id, g.title, g.voice_name, g.character_count, g.duration_seconds, g.output_format,
             g.credits_charged, g.status, g.error_message, g.created_at, u.name AS user_name, u.email AS user_email
      FROM generated_audios g
      JOIN users u ON u.id = g.user_id
      WHERE g.deleted_at IS NULL
      ORDER BY g.created_at DESC
      LIMIT 60
    `)
    .all();
  res.json({ items });
});

// ---------- ERROR HANDLER ----------
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'Endpoint API tidak ditemukan.' });
});

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`AZoice Studio server running on http://0.0.0.0:${port}`);
  });
}

startServer();
