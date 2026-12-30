<?php
declare(strict_types=1);

$config = require __DIR__ . '/../config.php';

// Security headers for HTML & API responses
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: SAMEORIGIN');
header('Referrer-Policy: strict-origin-when-cross-origin');

// Secure session cookie setup
if (session_status() === PHP_SESSION_NONE) {
    $isHttps = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
        || (($_SERVER['SERVER_PORT'] ?? '') === '443')
        || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');

    session_set_cookie_params([
        'lifetime' => 60 * 60 * 24 * 7,
        'path' => '/',
        'httponly' => true,
        'samesite' => 'Lax',
        'secure' => $isHttps,
    ]);
    session_name('AZOICE_SESS');
    session_start();
}

if (empty($_SESSION['csrf_token'])) {
    $_SESSION['csrf_token'] = bin2hex(random_bytes(24));
}

function db(): PDO
{
    global $config;
    static $pdo = null;
    if ($pdo instanceof PDO) {
        return $pdo;
    }

    $dsn = sprintf(
        'mysql:host=%s;port=%d;dbname=%s;charset=%s',
        $config['db']['host'],
        $config['db']['port'],
        $config['db']['name'],
        $config['db']['charset']
    );

    $pdo = new PDO($dsn, $config['db']['user'], $config['db']['pass'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);

    return $pdo;
}

function json_response(array $data, int $status = 200): never
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function read_json_body(): array
{
    $raw = file_get_contents('php://input');
    if ($raw === false || trim($raw) === '') {
        return [];
    }
    $decoded = json_decode($raw, true);
    return is_array($decoded) ? $decoded : [];
}

function safe_id(string $prefix): string
{
    return $prefix . '_' . bin2hex(random_bytes(8));
}

function clean_text(mixed $value, int $maxLen = 200): string
{
    $text = trim((string) ($value ?? ''));
    $text = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? '';
    return mb_substr($text, 0, $maxLen, 'UTF-8');
}

function now_sql(): string
{
    return date('Y-m-d H:i:s');
}

function get_setting(string $key, string $fallback = ''): string
{
    $stmt = db()->prepare('SELECT setting_value FROM application_settings WHERE setting_key = ?');
    $stmt->execute([$key]);
    $row = $stmt->fetch();
    return $row ? (string) $row['setting_value'] : $fallback;
}

function set_setting(string $key, string $value): void
{
    $stmt = db()->prepare(
        'INSERT INTO application_settings (setting_key, setting_value, updated_at)
         VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value), updated_at = VALUES(updated_at)'
    );
    $stmt->execute([$key, $value, now_sql()]);
}

function get_gemini_api_key(): string
{
    global $config;
    $dbKey = trim(get_setting('gemini_api_key', ''));
    if ($dbKey !== '') {
        return $dbKey;
    }
    return trim((string) ($config['gemini_api_key'] ?? ''));
}

function verify_csrf(): void
{
    $token = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!is_string($token) || !hash_equals((string) ($_SESSION['csrf_token'] ?? ''), $token)) {
        json_response(['error' => 'Sesi keamanan tidak valid. Silakan muat ulang halaman.'], 403);
    }
}

function current_user(): ?array
{
    $userId = $_SESSION['user_id'] ?? null;
    if (!is_string($userId) || $userId === '') {
        return null;
    }
    $stmt = db()->prepare(
        'SELECT id, name, email, role, credits_balance, total_chars_used, is_active, created_at
         FROM users WHERE id = ? LIMIT 1'
    );
    $stmt->execute([$userId]);
    $user = $stmt->fetch();
    if (!$user || (int) $user['is_active'] !== 1) {
        unset($_SESSION['user_id']);
        return null;
    }
    return $user;
}

function require_auth(): array
{
    $user = current_user();
    if (!$user) {
        json_response(['error' => 'Silakan masuk terlebih dahulu.'], 401);
    }
    return $user;
}

function require_admin(): array
{
    $user = require_auth();
    if ($user['role'] !== 'admin') {
        json_response(['error' => 'Akses khusus administrator.'], 403);
    }
    return $user;
}

function resolve_safe_storage_path(string $subdir, string $fileName): string
{
    global $config;
    $baseDir = rtrim((string) $config['storage_dir'], '/\\');
    $cleanSub = preg_replace('/[^a-zA-Z0-9_-]/', '', $subdir) ?? '';
    $cleanFile = basename($fileName);
    $cleanFile = preg_replace('/[^a-zA-Z0-9._-]/', '', $cleanFile) ?? '';
    if ($cleanFile === '' || $cleanFile === '.' || $cleanFile === '..') {
        throw new RuntimeException('Nama file tidak valid.');
    }
    $dir = $cleanSub !== '' ? $baseDir . DIRECTORY_SEPARATOR . $cleanSub : $baseDir;
    if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
        throw new RuntimeException('Gagal menyiapkan folder penyimpanan audio.');
    }
    return $dir . DIRECTORY_SEPARATOR . $cleanFile;
}

function estimate_wav_duration(string $wavBytes): float
{
    if (strlen($wavBytes) < 44) {
        return 0.0;
    }
    $sampleRateData = unpack('V', substr($wavBytes, 24, 4));
    $byteRateData = unpack('V', substr($wavBytes, 28, 4));
    $byteRate = (int) ($byteRateData[1] ?? 0);
    if ($byteRate <= 0 && !empty($sampleRateData[1])) {
        $byteRate = (int) $sampleRateData[1] * 2;
    }
    if ($byteRate <= 0) {
        return 0.0;
    }
    $dataSize = max(0, strlen($wavBytes) - 44);
    return round($dataSize / $byteRate, 2);
}
