<?php
declare(strict_types=1);

const AZOICE_STYLE_INSTRUCTIONS = [
    'Natural' => 'Natural, conversational, clear and authentic Indonesian speech',
    'Professional' => 'Clear, polished, calm, professional broadcast presenter tone',
    'Friendly' => 'Warm, approachable, smiling, friendly conversational tone',
    'Enthusiastic' => 'Energetic, bright, expressive, upbeat and motivating delivery',
    'Storytelling' => 'Engaging narrator tone with natural pauses and emotional pacing',
    'Advertisement' => 'Crisp, persuasive, energetic commercial voiceover delivery',
    'Formal' => 'Measured, authoritative, respectful formal announcement tone',
    'Dramatic' => 'Deep, cinematic, emotionally resonant dramatic narration',
];

const AZOICE_PITCH_HINTS = [
    'low' => 'slightly deeper and lower vocal register',
    'normal' => 'natural balanced pitch register',
    'high' => 'slightly brighter and higher vocal register',
];

function log_gemini_call(
    ?string $userId,
    ?string $audioId,
    string $modelId,
    string $operation,
    ?int $httpStatus,
    int $latencyMs,
    int $chars,
    string $status,
    ?string $errorSummary = null
): void {
    try {
        $stmt = db()->prepare(
            'INSERT INTO google_api_usage_logs
             (id, user_id, generated_audio_id, model_id, operation, http_status, latency_ms, characters_processed, status, error_summary, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        );
        $stmt->execute([
            safe_id('log'),
            $userId,
            $audioId,
            $modelId,
            $operation,
            $httpStatus,
            $latencyMs,
            $chars,
            $status,
            $errorSummary !== null ? mb_substr($errorSummary, 0, 250, 'UTF-8') : null,
            now_sql(),
        ]);
    } catch (Throwable) {
        // Logging failure must not interrupt main user response
    }
}

function friendly_tts_error(?int $httpStatus): string
{
    if ($httpStatus === 429) {
        return 'Layanan Google Gemini TTS sedang mencapai batas kuota sementara (HTTP 429). Silakan coba beberapa saat lagi.';
    }
    if ($httpStatus === 401 || $httpStatus === 403) {
        return 'Google Gemini API Key ditolak atau tidak memiliki izin. Periksa kembali API Key di Panel Admin.';
    }
    if ($httpStatus === 400) {
        return 'Permintaan audio tidak valid. Periksa kembali teks atau pilihan suara Anda.';
    }
    if ($httpStatus !== null && $httpStatus >= 500) {
        return 'Server Google Gemini TTS sedang gangguan sementara. Silakan coba lagi sebentar lagi.';
    }
    return 'Gagal memproses audio dengan layanan Google Gemini TTS.';
}

/**
 * Memanggil REST API resmi Google Gemini 3.8 TTS (v1beta/interactions) melalui cURL.
 * Mengembalikan array ['wav' => string (binary WAV), 'latency_ms' => int, 'model_id' => string].
 */
function gemini_synthesize_speech(array $input): array
{
    if (!function_exists('curl_init')) {
        throw new RuntimeException('Ekstensi PHP cURL belum aktif di server hosting Anda.');
    }

    $apiKey = get_gemini_api_key();
    if ($apiKey === '') {
        throw new RuntimeException('Google Gemini API Key belum diatur. Hubungi administrator untuk mengisinya di Panel Admin atau config.php.');
    }

    $text = (string) ($input['text'] ?? '');
    $voiceKey = (string) ($input['voice_key'] ?? 'Kore');
    $style = (string) ($input['style'] ?? 'Natural');
    $pitchMode = (string) ($input['pitch_mode'] ?? 'normal');
    $languageCode = (string) ($input['language_code'] ?? 'id-ID');
    $modelId = ($input['model_id'] ?? '') === 'gemini-3.8-flash-tts'
        ? 'gemini-3.8-flash-tts'
        : 'gemini-3.8-flash-lite-tts';
    $userId = isset($input['user_id']) ? (string) $input['user_id'] : null;
    $audioId = isset($input['audio_id']) ? (string) $input['audio_id'] : null;
    $operation = (string) ($input['operation'] ?? 'tts_generate');

    $stylePrompt = (AZOICE_STYLE_INSTRUCTIONS[$style] ?? AZOICE_STYLE_INSTRUCTIONS['Natural'])
        . ', '
        . (AZOICE_PITCH_HINTS[$pitchMode] ?? AZOICE_PITCH_HINTS['normal']);

    $payload = [
        'model' => $modelId,
        'input' => [
            [
                'type' => 'text',
                'text' => $text,
                'annotations' => [
                    [
                        'type' => 'speech_metadata',
                        'style' => $stylePrompt,
                    ],
                ],
            ],
        ],
        'response_format' => ['type' => 'audio'],
        'generation_config' => [
            'speech_config' => [
                [
                    'language' => $languageCode,
                    'voice' => $voiceKey,
                ],
            ],
        ],
        'store' => false,
    ];

    $started = microtime(true);
    $ch = curl_init('https://generativelanguage.googleapis.com/v1beta/interactions');
    curl_setopt_array($ch, [
        CURLOPT_POST => true,
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => [
            'Content-Type: application/json',
            'x-goog-api-key: ' . $apiKey,
        ],
        CURLOPT_POSTFIELDS => json_encode($payload, JSON_UNESCAPED_UNICODE),
        CURLOPT_TIMEOUT => 90,
        CURLOPT_CONNECTTIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => true,
    ]);

    $rawBody = curl_exec($ch);
    $curlErr = curl_error($ch);
    $httpStatus = (int) curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);

    $latencyMs = (int) round((microtime(true) - $started) * 1000);

    if ($rawBody === false || $rawBody === '') {
        $summary = $curlErr !== '' ? $curlErr : 'Koneksi ke Google Gemini TTS gagal.';
        log_gemini_call($userId, $audioId, $modelId, $operation, $httpStatus ?: null, $latencyMs, mb_strlen($text, 'UTF-8'), 'error', $summary);
        throw new RuntimeException('Koneksi ke server Google Gemini TTS gagal. Pastikan cURL & SSL hosting aktif.');
    }

    $decoded = json_decode($rawBody, true);
    if ($httpStatus < 200 || $httpStatus >= 300 || !is_array($decoded)) {
        $errMsg = is_array($decoded) && isset($decoded['error']['message'])
            ? (string) $decoded['error']['message']
            : 'HTTP ' . $httpStatus;
        $safeSummary = preg_replace('/AIza[0-9A-Za-z_-]{10,}/', '[REDACTED]', $errMsg) ?? $errMsg;
        $statusLabel = $httpStatus === 429 ? 'rate_limited' : 'error';
        log_gemini_call($userId, $audioId, $modelId, $operation, $httpStatus ?: null, $latencyMs, mb_strlen($text, 'UTF-8'), $statusLabel, $safeSummary);
        throw new RuntimeException(friendly_tts_error($httpStatus ?: null));
    }

    $audioBase64 = $decoded['output_audio']['data'] ?? null;
    if (!is_string($audioBase64) || $audioBase64 === '') {
        log_gemini_call($userId, $audioId, $modelId, $operation, $httpStatus, $latencyMs, mb_strlen($text, 'UTF-8'), 'error', 'Respons tidak mengandung data audio');
        throw new RuntimeException('Respons penyedia tidak mengandung data audio.');
    }

    $wavBytes = base64_decode($audioBase64, true);
    if ($wavBytes === false || strlen($wavBytes) < 44) {
        log_gemini_call($userId, $audioId, $modelId, $operation, $httpStatus, $latencyMs, mb_strlen($text, 'UTF-8'), 'error', 'Data audio WAV tidak valid');
        throw new RuntimeException('Data audio yang diterima tidak valid.');
    }

    log_gemini_call($userId, $audioId, $modelId, $operation, $httpStatus, $latencyMs, mb_strlen($text, 'UTF-8'), 'success', null);

    return [
        'wav' => $wavBytes,
        'latency_ms' => $latencyMs,
        'model_id' => $modelId,
    ];
}
