<?php
declare(strict_types=1);

require_once __DIR__ . '/lib/bootstrap.php';
require_once __DIR__ . '/lib/gemini_tts.php';

$action = (string) ($_GET['action'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

$ALLOWED_STYLES = ['Natural', 'Professional', 'Friendly', 'Enthusiastic', 'Storytelling', 'Advertisement', 'Formal', 'Dramatic'];
$ALLOWED_PITCHES = ['low', 'normal', 'high'];

// Protected audio streaming (GET)
if ($action === 'audio_file' && $method === 'GET') {
    $user = require_auth();
    $audioId = clean_text($_GET['id'] ?? '', 40);
    $download = ($_GET['download'] ?? '') === '1';

    $stmt = db()->prepare('SELECT id, user_id, voice_name, file_name FROM generated_audios WHERE id = ? LIMIT 1');
    $stmt->execute([$audioId]);
    $audio = $stmt->fetch();

    if (!$audio || ($audio['user_id'] !== $user['id'] && $user['role'] !== 'admin')) {
        json_response(['error' => 'Audio tidak ditemukan.'], 404);
    }

    try {
        $path = resolve_safe_storage_path('files', (string) $audio['file_name']);
    } catch (Throwable) {
        json_response(['error' => 'Lokasi file tidak valid.'], 400);
    }

    if (!is_file($path)) {
        json_response(['error' => 'File audio tidak tersedia di server.'], 404);
    }

    header('Content-Type: audio/wav');
    header('Content-Length: ' . filesize($path));
    if ($download) {
        $safeDl = preg_replace('/[^a-zA-Z0-9_-]/', '_', (string) $audio['voice_name']) ?: 'azoice';
        header('Content-Disposition: attachment; filename="azoice_' . $safeDl . '_' . $audio['id'] . '.wav"');
    } else {
        header('Content-Disposition: inline');
    }
    readfile($path);
    exit;
}

// All mutating POST/DELETE requests require CSRF token header
if (in_array($method, ['POST', 'PUT', 'PATCH', 'DELETE'], true)) {
    verify_csrf();
}

try {
    switch ($action) {
        case 'auth_status': {
            $hasAdmin = (int) db()->query("SELECT COUNT(*) FROM users WHERE role = 'admin'")->fetchColumn() > 0;
            json_response([
                'hasAdmin' => $hasAdmin,
                'appName' => get_setting('app_name', 'AZoice Studio'),
                'appTagline' => get_setting('app_tagline', 'AI Voice Generation Platform'),
                'signupBonusCredits' => (int) get_setting('signup_bonus_credits', '5000'),
                'ttsConfigured' => get_gemini_api_key() !== '',
                'csrfToken' => $_SESSION['csrf_token'],
                'user' => current_user(),
            ]);
        }

        case 'register': {
            if ($method !== 'POST') {
                json_response(['error' => 'Metode tidak diizinkan.'], 405);
            }
            $body = read_json_body();
            $name = clean_text($body['name'] ?? '', 100);
            $email = strtolower(clean_text($body['email'] ?? '', 180));
            $password = (string) ($body['password'] ?? '');

            if (mb_strlen($name, 'UTF-8') < 2) {
                json_response(['error' => 'Nama lengkap minimal 2 karakter.'], 400);
            }
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
                json_response(['error' => 'Format alamat email tidak valid.'], 400);
            }
            if (strlen($password) < 8) {
                json_response(['error' => 'Kata sandi minimal 8 karakter.'], 400);
            }

            $chk = db()->prepare('SELECT id FROM users WHERE email = ? LIMIT 1');
            $chk->execute([$email]);
            if ($chk->fetch()) {
                json_response(['error' => 'Email tersebut sudah terdaftar.'], 409);
            }

            $pdo = db();
            $pdo->beginTransaction();
            try {
                $hasAdmin = (int) $pdo->query("SELECT COUNT(*) FROM users WHERE role = 'admin' FOR UPDATE")->fetchColumn() > 0;
                $role = $hasAdmin ? 'user' : 'admin';
                $bonus = (int) get_setting('signup_bonus_credits', '5000');
                $userId = safe_id('usr');
                $now = now_sql();

                $pdo->prepare(
                    'INSERT INTO users (id, name, email, password_hash, role, credits_balance, total_chars_used, is_active, created_at, updated_at)
                     VALUES (?, ?, ?, ?, ?, ?, 0, 1, ?, ?)'
                )->execute([$userId, $name, $email, password_hash($password, PASSWORD_DEFAULT), $role, $bonus, $now, $now]);

                if ($bonus > 0) {
                    $pdo->prepare(
                        'INSERT INTO credit_transactions (id, user_id, tx_type, amount, balance_after, reference_id, description, created_at)
                         VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                    )->execute([safe_id('tx'), $userId, 'bonus', $bonus, $bonus, null, 'Bonus kredit pendaftaran awal', $now]);
                }
                $pdo->commit();
            } catch (Throwable $e) {
                $pdo->rollBack();
                throw $e;
            }

            session_regenerate_id(true);
            $_SESSION['user_id'] = $userId;
            json_response([
                'user' => current_user(),
                'message' => $role === 'admin'
                    ? 'Akun Administrator utama berhasil dibuat.'
                    : 'Pendaftaran berhasil. Selamat datang di AZoice Studio!',
            ], 201);
        }

        case 'login': {
            if ($method !== 'POST') {
                json_response(['error' => 'Metode tidak diizinkan.'], 405);
            }
            $body = read_json_body();
            $email = strtolower(clean_text($body['email'] ?? '', 180));
            $password = (string) ($body['password'] ?? '');

            $stmt = db()->prepare('SELECT id, password_hash, is_active FROM users WHERE email = ? LIMIT 1');
            $stmt->execute([$email]);
            $row = $stmt->fetch();

            if (!$row || !password_verify($password, (string) $row['password_hash'])) {
                json_response(['error' => 'Email atau kata sandi tidak cocok.'], 401);
            }
            if ((int) $row['is_active'] !== 1) {
                json_response(['error' => 'Akun Anda sedang dinonaktifkan oleh administrator.'], 403);
            }

            session_regenerate_id(true);
            $_SESSION['user_id'] = $row['id'];
            json_response(['user' => current_user()]);
        }

        case 'logout': {
            $_SESSION = [];
            if (ini_get('session.use_cookies')) {
                $p = session_get_cookie_params();
                setcookie(session_name(), '', time() - 42000, $p['path'], $p['domain'] ?? '', (bool) $p['secure'], (bool) $p['httponly']);
            }
            session_destroy();
            json_response(['ok' => true]);
        }

        case 'dashboard': {
            $user = require_auth();
            $stmtAudios = db()->prepare('SELECT COUNT(*) FROM generated_audios WHERE user_id = ?');
            $stmtAudios->execute([$user['id']]);
            $totalAudios = (int) $stmtAudios->fetchColumn();

            $stmtVoices = db()->query('SELECT COUNT(*) FROM voices WHERE is_active = 1');
            $totalVoices = (int) $stmtVoices->fetchColumn();

            $stmtRecent = db()->prepare(
                'SELECT id, voice_name, text_excerpt, character_count, speaking_style, duration_seconds, created_at
                 FROM generated_audios WHERE user_id = ? ORDER BY created_at DESC LIMIT 6'
            );
            $stmtRecent->execute([$user['id']]);

            json_response([
                'user' => $user,
                'stats' => [
                    'creditsBalance' => (int) $user['credits_balance'],
                    'totalCharsUsed' => (int) $user['total_chars_used'],
                    'totalAudios' => $totalAudios,
                    'totalVoices' => $totalVoices,
                ],
                'recentAudios' => $stmtRecent->fetchAll(),
            ]);
        }

        case 'voices': {
            $user = require_auth();
            $stmt = db()->prepare(
                'SELECT v.*,
                        IF(f.user_id IS NOT NULL, 1, 0) AS is_favorite,
                        COALESCE(u.use_count, 0) AS use_count
                 FROM voices v
                 LEFT JOIN user_favorite_voices f ON f.voice_id = v.id AND f.user_id = ?
                 LEFT JOIN user_voice_usage u ON u.voice_id = v.id AND u.user_id = ?
                 WHERE v.is_active = 1
                 ORDER BY is_favorite DESC, use_count DESC, v.sort_order ASC'
            );
            $stmt->execute([$user['id'], $user['id']]);
            json_response(['voices' => $stmt->fetchAll()]);
        }

        case 'toggle_favorite': {
            $user = require_auth();
            $body = read_json_body();
            $voiceId = clean_text($body['voiceId'] ?? '', 60);

            $chk = db()->prepare('SELECT 1 FROM user_favorite_voices WHERE user_id = ? AND voice_id = ?');
            $chk->execute([$user['id'], $voiceId]);
            if ($chk->fetch()) {
                db()->prepare('DELETE FROM user_favorite_voices WHERE user_id = ? AND voice_id = ?')->execute([$user['id'], $voiceId]);
                json_response(['isFavorite' => false]);
            } else {
                db()->prepare('INSERT INTO user_favorite_voices (user_id, voice_id, created_at) VALUES (?, ?, ?)')->execute([$user['id'], $voiceId, now_sql()]);
                json_response(['isFavorite' => true]);
            }
        }

        case 'preview_voice': {
            $user = require_auth();
            $body = read_json_body();
            $voiceId = clean_text($body['voiceId'] ?? '', 60);

            $stmt = db()->prepare('SELECT id, voice_key, display_name, recommended_style FROM voices WHERE id = ? AND is_active = 1 LIMIT 1');
            $stmt->execute([$voiceId]);
            $voice = $stmt->fetch();
            if (!$voice) {
                json_response(['error' => 'Suara tidak ditemukan.'], 404);
            }

            $safeName = preg_replace('/[^a-z0-9_-]/', '', strtolower((string) $voice['voice_key'])) ?: $voice['id'];
            $path = resolve_safe_storage_path('previews', $safeName . '.wav');

            if (!is_file($path)) {
                $sampleText = 'Halo, saya ' . $voice['display_name'] . ' dari AZoice Studio. Suara ini siap membantu produksi narasi bahasa Indonesia Anda dengan jernih dan berwibawa.';
                $result = gemini_synthesize_speech([
                    'text' => $sampleText,
                    'voice_key' => (string) $voice['voice_key'],
                    'style' => (string) $voice['recommended_style'],
                    'pitch_mode' => 'normal',
                    'language_code' => 'id-ID',
                    'model_id' => 'gemini-3.8-flash-lite-tts',
                    'user_id' => $user['id'],
                    'operation' => 'voice_preview',
                ]);
                file_put_contents($path, $result['wav']);
            }

            header('Content-Type: audio/wav');
            header('Content-Length: ' . filesize($path));
            readfile($path);
            exit;
        }

        case 'generate_tts': {
            if ($method !== 'POST') {
                json_response(['error' => 'Metode tidak diizinkan.'], 405);
            }
            $user = require_auth();
            $body = read_json_body();

            $text = clean_text($body['text'] ?? '', 5000);
            $voiceId = clean_text($body['voiceId'] ?? '', 60);
            $style = clean_text($body['speakingStyle'] ?? 'Natural', 40);
            $speed = max(0.7, min(1.5, round((float) ($body['speakingSpeed'] ?? 1.0), 1)));
            $pitch = clean_text($body['pitchMode'] ?? 'normal', 20);
            $language = clean_text($body['languageCode'] ?? 'id-ID', 16) ?: 'id-ID';
            $modelId = ($body['modelId'] ?? '') === 'gemini-3.8-flash-tts'
                ? 'gemini-3.8-flash-tts'
                : 'gemini-3.8-flash-lite-tts';

            if (!in_array($style, $ALLOWED_STYLES, true)) {
                $style = 'Natural';
            }
            if (!in_array($pitch, $ALLOWED_PITCHES, true)) {
                $pitch = 'normal';
            }

            $maxChars = max(200, (int) get_setting('max_chars_per_gen', '3000'));
            $charCount = mb_strlen($text, 'UTF-8');
            if ($charCount < 2) {
                json_response(['error' => 'Masukkan teks minimal 2 karakter.'], 400);
            }
            if ($charCount > $maxChars) {
                json_response(['error' => "Panjang teks melebihi batas maksimal ({$maxChars} karakter)."], 400);
            }

            $stmtVoice = db()->prepare('SELECT id, voice_key, display_name FROM voices WHERE id = ? AND is_active = 1 LIMIT 1');
            $stmtVoice->execute([$voiceId]);
            $voice = $stmtVoice->fetch();
            if (!$voice) {
                json_response(['error' => 'Suara yang dipilih tidak aktif atau tidak ditemukan.'], 404);
            }

            $creditsPerChar = max(1, (int) get_setting('credits_per_char', '1'));
            $minCredits = max(1, (int) get_setting('min_credits_per_gen', '10'));
            $charge = max($minCredits, $charCount * $creditsPerChar);
            $audioId = safe_id('aud');
            $now = now_sql();

            // Atomic credit deduction before external API call
            $pdo = db();
            $pdo->beginTransaction();
            try {
                $uStmt = $pdo->prepare('SELECT credits_balance FROM users WHERE id = ? FOR UPDATE');
                $uStmt->execute([$user['id']]);
                $bal = (int) $uStmt->fetchColumn();
                if ($bal < $charge) {
                    $pdo->rollBack();
                    json_response(['error' => "Kredit Anda tidak mencukupi. Dibutuhkan {$charge} kredit, tersisa {$bal}."], 402);
                }
                $newBal = $bal - $charge;
                $pdo->prepare('UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?')->execute([$newBal, $now, $user['id']]);
                $pdo->prepare(
                    'INSERT INTO credit_transactions (id, user_id, tx_type, amount, balance_after, reference_id, description, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([safe_id('tx'), $user['id'], 'charge', -$charge, $newBal, $audioId, "Generate TTS ({$charCount} karakter) - {$voice['display_name']}", $now]);
                $pdo->commit();
            } catch (Throwable $e) {
                if ($pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                throw $e;
            }

            try {
                $result = gemini_synthesize_speech([
                    'text' => $text,
                    'voice_key' => (string) $voice['voice_key'],
                    'style' => $style,
                    'pitch_mode' => $pitch,
                    'language_code' => $language,
                    'model_id' => $modelId,
                    'user_id' => $user['id'],
                    'audio_id' => $audioId,
                    'operation' => 'tts_generate',
                ]);

                $fileName = $audioId . '.wav';
                $filePath = resolve_safe_storage_path('files', $fileName);
                file_put_contents($filePath, $result['wav']);
                $duration = estimate_wav_duration($result['wav']);
                $excerpt = mb_substr(preg_replace('/\s+/u', ' ', $text) ?? $text, 0, 140, 'UTF-8');

                $pdo->beginTransaction();
                $pdo->prepare(
                    'INSERT INTO generated_audios
                     (id, user_id, voice_id, voice_name, voice_key, text_content, text_excerpt, character_count, credits_charged,
                      speaking_style, speaking_speed, pitch_mode, language_code, model_id, file_name, file_size, duration_seconds, status, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([
                    $audioId, $user['id'], $voice['id'], $voice['display_name'], $voice['voice_key'],
                    $text, $excerpt, $charCount, $charge, $style, $speed, $pitch, $language,
                    $result['model_id'], $fileName, strlen($result['wav']), $duration, 'completed', now_sql(),
                ]);
                $pdo->prepare('UPDATE users SET total_chars_used = total_chars_used + ?, updated_at = ? WHERE id = ?')
                    ->execute([$charCount, now_sql(), $user['id']]);
                $pdo->prepare(
                    'INSERT INTO user_voice_usage (user_id, voice_id, use_count, last_used_at)
                     VALUES (?, ?, 1, ?)
                     ON DUPLICATE KEY UPDATE use_count = use_count + 1, last_used_at = VALUES(last_used_at)'
                )->execute([$user['id'], $voice['id'], now_sql()]);
                $pdo->commit();

                json_response([
                    'audio' => [
                        'id' => $audioId,
                        'voice_name' => $voice['display_name'],
                        'text_excerpt' => $excerpt,
                        'character_count' => $charCount,
                        'credits_charged' => $charge,
                        'speaking_style' => $style,
                        'speaking_speed' => $speed,
                        'pitch_mode' => $pitch,
                        'duration_seconds' => $duration,
                        'file_size' => strlen($result['wav']),
                        'created_at' => now_sql(),
                    ],
                    'creditsBalance' => $newBal,
                ], 201);
            } catch (Throwable $e) {
                // Automatic refund on synthesis error
                $pdo->beginTransaction();
                $uStmt = $pdo->prepare('SELECT credits_balance FROM users WHERE id = ? FOR UPDATE');
                $uStmt->execute([$user['id']]);
                $refundBal = (int) $uStmt->fetchColumn() + $charge;
                $pdo->prepare('UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?')->execute([$refundBal, now_sql(), $user['id']]);
                $pdo->prepare(
                    'INSERT INTO credit_transactions (id, user_id, tx_type, amount, balance_after, reference_id, description, created_at)
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                )->execute([safe_id('tx'), $user['id'], 'refund', $charge, $refundBal, $audioId, 'Pengembalian kredit otomatis (proses gagal)', now_sql()]);
                $pdo->commit();

                json_response(['error' => $e->getMessage(), 'creditsBalance' => $refundBal], 502);
            }
        }

        case 'audios': {
            $user = require_auth();
            $stmt = db()->prepare(
                'SELECT id, voice_name, text_excerpt, character_count, credits_charged, speaking_style, speaking_speed, pitch_mode, file_size, duration_seconds, created_at
                 FROM generated_audios WHERE user_id = ? ORDER BY created_at DESC LIMIT 100'
            );
            $stmt->execute([$user['id']]);
            json_response(['audios' => $stmt->fetchAll()]);
        }

        case 'delete_audio': {
            $user = require_auth();
            $body = read_json_body();
            $audioId = clean_text($body['id'] ?? '', 40);
            $stmt = db()->prepare('SELECT id, user_id, file_name FROM generated_audios WHERE id = ? LIMIT 1');
            $stmt->execute([$audioId]);
            $audio = $stmt->fetch();
            if (!$audio || ($audio['user_id'] !== $user['id'] && $user['role'] !== 'admin')) {
                json_response(['error' => 'Audio tidak ditemukan.'], 404);
            }
            $path = resolve_safe_storage_path('files', (string) $audio['file_name']);
            if (is_file($path)) {
                @unlink($path);
            }
            db()->prepare('DELETE FROM generated_audios WHERE id = ?')->execute([$audioId]);
            json_response(['ok' => true]);
        }

        case 'presets': {
            $user = require_auth();
            $stmt = db()->prepare(
                'SELECT p.*, v.display_name AS voice_name, v.gender
                 FROM voice_presets p
                 JOIN voices v ON v.id = p.voice_id
                 WHERE p.user_id = ?
                 ORDER BY p.created_at DESC'
            );
            $stmt->execute([$user['id']]);
            json_response(['presets' => $stmt->fetchAll()]);
        }

        case 'save_preset': {
            $user = require_auth();
            $body = read_json_body();
            $name = clean_text($body['name'] ?? '', 90);
            $voiceId = clean_text($body['voiceId'] ?? '', 60);
            $style = clean_text($body['speakingStyle'] ?? 'Natural', 40);
            $speed = max(0.7, min(1.5, round((float) ($body['speakingSpeed'] ?? 1.0), 1)));
            $pitch = clean_text($body['pitchMode'] ?? 'normal', 20);
            $modelId = ($body['modelId'] ?? '') === 'gemini-3.8-flash-tts' ? 'gemini-3.8-flash-tts' : 'gemini-3.8-flash-lite-tts';

            if (mb_strlen($name, 'UTF-8') < 2) {
                json_response(['error' => 'Nama preset minimal 2 karakter.'], 400);
            }
            $id = safe_id('pre');
            db()->prepare(
                'INSERT INTO voice_presets (id, user_id, name, voice_id, speaking_style, speaking_speed, pitch_mode, model_id, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)'
            )->execute([$id, $user['id'], $name, $voiceId, $style, $speed, $pitch, $modelId, now_sql()]);
            json_response(['ok' => true, 'id' => $id], 201);
        }

        case 'delete_preset': {
            $user = require_auth();
            $body = read_json_body();
            $id = clean_text($body['id'] ?? '', 40);
            db()->prepare('DELETE FROM voice_presets WHERE id = ? AND user_id = ?')->execute([$id, $user['id']]);
            json_response(['ok' => true]);
        }

        case 'credits': {
            $user = require_auth();
            $tx = db()->prepare(
                'SELECT id, tx_type, amount, balance_after, description, created_at
                 FROM credit_transactions WHERE user_id = ? ORDER BY created_at DESC LIMIT 80'
            );
            $tx->execute([$user['id']]);
            $plans = db()->query('SELECT * FROM subscription_plans WHERE is_active = 1 ORDER BY sort_order ASC')->fetchAll();
            json_response(['balance' => (int) $user['credits_balance'], 'transactions' => $tx->fetchAll(), 'plans' => $plans]);
        }

        case 'update_profile': {
            $user = require_auth();
            $body = read_json_body();
            $name = clean_text($body['name'] ?? '', 100);
            if (mb_strlen($name, 'UTF-8') < 2) {
                json_response(['error' => 'Nama minimal 2 karakter.'], 400);
            }
            db()->prepare('UPDATE users SET name = ?, updated_at = ? WHERE id = ?')->execute([$name, now_sql(), $user['id']]);
            json_response(['user' => current_user(), 'message' => 'Profil berhasil diperbarui.']);
        }

        case 'change_password': {
            $user = require_auth();
            $body = read_json_body();
            $currentPw = (string) ($body['currentPassword'] ?? '');
            $newPw = (string) ($body['newPassword'] ?? '');
            if (strlen($newPw) < 8) {
                json_response(['error' => 'Kata sandi baru minimal 8 karakter.'], 400);
            }
            $stmt = db()->prepare('SELECT password_hash FROM users WHERE id = ? LIMIT 1');
            $stmt->execute([$user['id']]);
            $hash = (string) $stmt->fetchColumn();
            if (!password_verify($currentPw, $hash)) {
                json_response(['error' => 'Kata sandi saat ini tidak sesuai.'], 400);
            }
            db()->prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
                ->execute([password_hash($newPw, PASSWORD_DEFAULT), now_sql(), $user['id']]);
            json_response(['message' => 'Kata sandi berhasil diperbarui.']);
        }

        // ------------------------ ADMIN ROUTES ------------------------
        case 'admin_overview': {
            require_admin();
            $key = get_gemini_api_key();
            $maskedKey = $key !== '' ? substr($key, 0, 6) . '••••••••' . substr($key, -4) : '';
            json_response([
                'stats' => [
                    'users' => (int) db()->query('SELECT COUNT(*) FROM users')->fetchColumn(),
                    'audios' => (int) db()->query('SELECT COUNT(*) FROM generated_audios')->fetchColumn(),
                    'voicesActive' => (int) db()->query('SELECT COUNT(*) FROM voices WHERE is_active = 1')->fetchColumn(),
                    'apiCalls' => (int) db()->query('SELECT COUNT(*) FROM google_api_usage_logs')->fetchColumn(),
                ],
                'settings' => [
                    'app_name' => get_setting('app_name', 'AZoice Studio'),
                    'app_tagline' => get_setting('app_tagline', 'AI Voice Generation Platform'),
                    'signup_bonus_credits' => get_setting('signup_bonus_credits', '5000'),
                    'credits_per_char' => get_setting('credits_per_char', '1'),
                    'max_chars_per_gen' => get_setting('max_chars_per_gen', '3000'),
                    'api_key_configured' => $key !== '',
                    'api_key_masked' => $maskedKey,
                ],
                'users' => db()->query('SELECT id, name, email, role, credits_balance, total_chars_used, is_active, created_at FROM users ORDER BY created_at DESC LIMIT 100')->fetchAll(),
                'voices' => db()->query('SELECT id, display_name, voice_key, gender, accent_note, language_support, is_active FROM voices ORDER BY sort_order ASC')->fetchAll(),
                'logs' => db()->query('SELECT id, model_id, operation, http_status, latency_ms, characters_processed, status, error_summary, created_at FROM google_api_usage_logs ORDER BY created_at DESC LIMIT 50')->fetchAll(),
            ]);
        }

        case 'admin_adjust_credits': {
            require_admin();
            $body = read_json_body();
            $targetId = clean_text($body['userId'] ?? '', 40);
            $delta = (int) ($body['amount'] ?? 0);
            $reason = clean_text($body['reason'] ?? 'Penyesuaian kredit oleh Admin', 180);
            if ($delta === 0) {
                json_response(['error' => 'Jumlah penyesuaian tidak boleh 0.'], 400);
            }

            $pdo = db();
            $pdo->beginTransaction();
            $stmt = $pdo->prepare('SELECT credits_balance FROM users WHERE id = ? FOR UPDATE');
            $stmt->execute([$targetId]);
            $cur = $stmt->fetch();
            if (!$cur) {
                $pdo->rollBack();
                json_response(['error' => 'Pengguna tidak ditemukan.'], 404);
            }
            $next = max(0, (int) $cur['credits_balance'] + $delta);
            $pdo->prepare('UPDATE users SET credits_balance = ?, updated_at = ? WHERE id = ?')->execute([$next, now_sql(), $targetId]);
            $pdo->prepare(
                'INSERT INTO credit_transactions (id, user_id, tx_type, amount, balance_after, reference_id, description, created_at)
                 VALUES (?, ?, ?, ?, ?, NULL, ?, ?)'
            )->execute([safe_id('tx'), $targetId, $delta > 0 ? 'admin_add' : 'admin_deduct', $delta, $next, $reason, now_sql()]);
            $pdo->commit();
            json_response(['ok' => true, 'creditsBalance' => $next]);
        }

        case 'admin_toggle_voice': {
            require_admin();
            $body = read_json_body();
            $voiceId = clean_text($body['voiceId'] ?? '', 60);
            $isActive = !empty($body['isActive']) ? 1 : 0;
            db()->prepare('UPDATE voices SET is_active = ?, updated_at = ? WHERE id = ?')->execute([$isActive, now_sql(), $voiceId]);
            json_response(['ok' => true]);
        }

        case 'admin_save_settings': {
            require_admin();
            $body = read_json_body();
            if (isset($body['app_name'])) {
                set_setting('app_name', clean_text($body['app_name'], 80));
            }
            if (isset($body['app_tagline'])) {
                set_setting('app_tagline', clean_text($body['app_tagline'], 120));
            }
            if (isset($body['signup_bonus_credits'])) {
                set_setting('signup_bonus_credits', (string) max(0, (int) $body['signup_bonus_credits']));
            }
            if (isset($body['credits_per_char'])) {
                set_setting('credits_per_char', (string) max(1, (int) $body['credits_per_char']));
            }
            if (isset($body['max_chars_per_gen'])) {
                set_setting('max_chars_per_gen', (string) max(200, min(5000, (int) $body['max_chars_per_gen'])));
            }
            $newKey = trim((string) ($body['gemini_api_key'] ?? ''));
            if ($newKey !== '') {
                set_setting('gemini_api_key', $newKey);
            }
            json_response(['message' => 'Pengaturan berhasil disimpan.']);
        }

        default:
            json_response(['error' => 'Endpoint tidak ditemukan.'], 404);
    }
} catch (Throwable $e) {
    json_response(['error' => 'Terjadi kesalahan server. Pastikan database MySQL dan config.php sudah dikonfigurasi dengan benar.'], 500);
}
