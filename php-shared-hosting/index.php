<?php
declare(strict_types=1);
require_once __DIR__ . '/lib/bootstrap.php';
$appName = 'AZoice Studio';
$csrfToken = (string) ($_SESSION['csrf_token'] ?? '');
?>
<!doctype html>
<html lang="id">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title><?= htmlspecialchars($appName, ENT_QUOTES, 'UTF-8') ?> — AI Voice Generation Platform</title>
  <meta name="csrf-token" content="<?= htmlspecialchars($csrfToken, ENT_QUOTES, 'UTF-8') ?>" />
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <style>
    :root {
      --bg: #F0F2F5;
      --surface: #FFFFFF;
      --surface-alt: #F7F8FA;
      --border: #E4E6EB;
      --border-strong: #DDDFE2;
      --primary: #1877F2;
      --primary-hover: #166FE5;
      --primary-soft: #E7F3FF;
      --ink: #050505;
      --muted: #65676B;
      --danger: #DC2626;
      --danger-soft: #FEF2F2;
      --success: #059669;
      --success-soft: #ECFDF5;
      --shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
    }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: var(--bg);
      color: var(--ink);
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      font-size: 14px;
      line-height: 1.5;
    }
    button, input, select, textarea { font-family: inherit; }
    .hidden { display: none !important; }
    .tabular { font-variant-numeric: tabular-nums; }

    /* Cards & Controls */
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 12px;
      box-shadow: var(--shadow);
    }
    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 8px 16px;
      border-radius: 8px;
      border: none;
      font-size: 13px;
      font-weight: 700;
      cursor: pointer;
      white-space: nowrap;
      transition: background 0.15s ease, color 0.15s ease;
    }
    .btn:disabled { opacity: 0.55; cursor: not-allowed; }
    .btn-primary { background: var(--primary); color: #fff; }
    .btn-primary:hover:not(:disabled) { background: var(--primary-hover); }
    .btn-soft { background: var(--primary-soft); color: var(--primary); }
    .btn-soft:hover:not(:disabled) { background: #D6EBFF; }
    .btn-neutral { background: var(--border); color: var(--ink); }
    .btn-neutral:hover:not(:disabled) { background: #D8DADF; }
    .btn-danger { background: var(--danger); color: #fff; }
    .btn-ghost { background: transparent; color: var(--muted); }
    .btn-ghost:hover { background: var(--bg); color: var(--ink); }

    .input, .select, .textarea {
      width: 100%;
      background: var(--bg);
      border: 1px solid var(--border-strong);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 14px;
      color: var(--ink);
      outline: none;
      transition: border-color 0.15s, background 0.15s;
    }
    .input:focus, .select:focus, .textarea:focus {
      background: #fff;
      border-color: var(--primary);
    }
    .textarea { resize: vertical; min-height: 180px; line-height: 1.6; }

    /* Auth Screen */
    .auth-wrap {
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px;
    }
    .auth-grid {
      width: 100%;
      max-width: 960px;
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 48px;
      align-items: center;
    }
    .brand-title {
      font-size: 42px;
      font-weight: 800;
      letter-spacing: -0.03em;
      color: var(--primary);
      margin: 0;
    }
    .brand-sub {
      font-size: 20px;
      color: var(--ink);
      font-weight: 500;
      margin: 10px 0 18px;
      line-height: 1.4;
    }

    /* App Shell */
    .topbar {
      position: sticky;
      top: 0;
      z-index: 30;
      height: 58px;
      background: var(--surface);
      border-bottom: 1px solid var(--border);
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0 20px;
      box-shadow: 0 1px 2px rgba(0,0,0,0.05);
    }
    .topbar-left { display: flex; align-items: center; gap: 12px; }
    .logo-badge {
      width: 34px; height: 34px; border-radius: 10px;
      background: var(--primary); color: #fff;
      display: inline-flex; align-items: center; justify-content: center;
      font-weight: 800; font-size: 16px;
    }
    .topbar-brand { font-size: 17px; font-weight: 800; color: var(--primary); letter-spacing: -0.02em; }
    .shell {
      display: grid;
      grid-template-columns: 248px 1fr;
      min-height: calc(100vh - 58px);
      max-width: 1360px;
      margin: 0 auto;
    }
    .sidebar {
      padding: 16px 12px;
      border-right: 1px solid var(--border);
      background: var(--surface);
    }
    .nav-btn {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 10px 12px;
      border-radius: 8px;
      border: none;
      background: transparent;
      color: var(--ink);
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
      text-align: left;
      margin-bottom: 2px;
    }
    .nav-btn:hover { background: var(--bg); }
    .nav-btn.active { background: var(--primary-soft); color: var(--primary); }
    .main { padding: 20px 24px 48px; }
    .mobile-menu-btn { display: none; }

    /* Grids */
    .stats-grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 14px; }
    .two-col { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px; }
    .stat-label { font-size: 12px; color: var(--muted); font-weight: 600; }
    .stat-value { font-size: 26px; font-weight: 800; margin-top: 4px; color: var(--ink); }

    /* Filter Chips & Voice Cards */
    .seg {
      display: inline-flex;
      gap: 4px;
      padding: 4px;
      background: var(--bg);
      border-radius: 8px;
    }
    .seg button {
      border: none;
      background: transparent;
      color: var(--muted);
      font-size: 12px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 6px;
      cursor: pointer;
      white-space: nowrap;
    }
    .seg button.active { background: #fff; color: var(--primary); box-shadow: 0 1px 2px rgba(0,0,0,0.08); }
    .chip {
      border: 1px solid var(--border);
      background: #fff;
      color: var(--muted);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .chip.active { background: var(--primary-soft); color: var(--primary); border-color: transparent; }

    .voice-row {
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 12px 14px;
      background: #fff;
      cursor: pointer;
      transition: background 0.12s, border-color 0.12s;
    }
    .voice-row:hover { background: var(--surface-alt); }
    .voice-row.selected { background: var(--primary-soft); border-color: var(--primary); }

    /* Alerts */
    .alert { padding: 10px 14px; border-radius: 8px; font-size: 13px; margin-bottom: 12px; }
    .alert-err { background: var(--danger-soft); color: #991B1B; border: 1px solid #FECACA; }
    .alert-ok { background: var(--success-soft); color: #065F46; border: 1px solid #A7F3D0; }
    .alert-info { background: var(--primary-soft); color: #1E3A8A; border: 1px solid #BFDBFE; }

    /* Modal */
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 60;
      background: rgba(0, 0, 0, 0.42);
      display: flex; align-items: center; justify-content: center;
      padding: 16px;
    }
    .modal-box {
      width: 100%; max-width: 920px; max-height: 90vh;
      background: #fff; border-radius: 16px; border: 1px solid var(--border);
      display: flex; flex-direction: column; overflow: hidden;
      box-shadow: 0 20px 50px rgba(0,0,0,0.2);
    }
    .modal-head {
      padding: 16px 20px; border-bottom: 1px solid var(--border);
      display: flex; align-items: center; justify-content: space-between;
    }
    .modal-body {
      padding: 18px 20px; overflow-y: auto; flex: 1;
      display: grid; grid-template-columns: 1.25fr 0.75fr; gap: 20px;
    }
    .modal-foot {
      padding: 14px 20px; border-top: 1px solid var(--border); background: var(--surface-alt);
      display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap;
    }

    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th, td { padding: 10px 12px; text-align: left; border-bottom: 1px solid var(--border); }
    th { font-size: 12px; color: var(--muted); font-weight: 700; background: var(--surface-alt); }

    @media (max-width: 900px) {
      .auth-grid { grid-template-columns: 1fr; gap: 24px; text-align: center; }
      .shell { grid-template-columns: 1fr; }
      .sidebar { display: none; border-right: none; border-bottom: 1px solid var(--border); }
      .sidebar.open { display: block; }
      .mobile-menu-btn { display: inline-flex; }
      .stats-grid, .two-col, .modal-body { grid-template-columns: 1fr; }
      .main { padding: 14px; }
    }
  </style>
</head>
<body>

  <!-- AUTH VIEW -->
  <div id="authView" class="auth-wrap hidden">
    <div class="auth-grid">
      <div>
        <h1 class="brand-title">AZoice Studio</h1>
        <p class="brand-sub">Platform Text-to-Speech AI berbahasa Indonesia dengan 35 suara resmi Google Gemini TTS.</p>
        <div style="font-size:13px;color:var(--muted);">
          35 Suara Resmi Google &middot; 16 Suara Berwibawa &middot; 6 Indonesia Asli (id-ID)
        </div>
      </div>

      <div class="card" style="padding:24px;">
        <div id="authAlert" class="hidden"></div>
        <div id="authBootstrapNote" class="alert alert-info hidden">
          Belum ada Administrator. Akun pertama yang mendaftar otomatis menjadi <strong>Admin Utama</strong>.
        </div>

        <form id="loginForm">
          <h2 style="margin:0 0 14px;font-size:19px;">Masuk ke Akun Anda</h2>
          <div style="margin-bottom:12px;">
            <input type="email" id="loginEmail" class="input" placeholder="Alamat email" required />
          </div>
          <div style="margin-bottom:14px;">
            <input type="password" id="loginPassword" class="input" placeholder="Kata sandi" required />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Masuk</button>
          <div style="text-align:center;margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
            <button type="button" id="showRegisterBtn" class="btn btn-soft">Buat Akun Baru</button>
          </div>
        </form>

        <form id="registerForm" class="hidden">
          <h2 style="margin:0 0 14px;font-size:19px;">Buat Akun Baru</h2>
          <div style="margin-bottom:10px;">
            <input type="text" id="regName" class="input" placeholder="Nama lengkap" required minlength="2" />
          </div>
          <div style="margin-bottom:10px;">
            <input type="email" id="regEmail" class="input" placeholder="Alamat email" required />
          </div>
          <div style="margin-bottom:14px;">
            <input type="password" id="regPassword" class="input" placeholder="Kata sandi (minimal 8 karakter)" required minlength="8" />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%;padding:11px;">Daftar Sekarang</button>
          <div style="text-align:center;margin-top:14px;padding-top:14px;border-top:1px solid var(--border);">
            <button type="button" id="showLoginBtn" class="btn btn-ghost">Sudah punya akun? Masuk</button>
          </div>
        </form>
      </div>
    </div>
  </div>

  <!-- MAIN APP -->
  <div id="appView" class="hidden">
    <header class="topbar">
      <div class="topbar-left">
        <button type="button" id="mobileMenuBtn" class="btn btn-neutral mobile-menu-btn" style="padding:6px 10px;">Menu</button>
        <span class="logo-badge">A</span>
        <span class="topbar-brand">AZoice Studio</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px;">
        <span id="topCredits" class="tabular" style="font-size:13px;font-weight:700;color:var(--primary);background:var(--primary-soft);padding:6px 12px;border-radius:999px;">0 kredit</span>
        <span id="topUserName" style="font-size:13px;font-weight:600;color:var(--ink);"></span>
        <button type="button" id="logoutBtn" class="btn btn-neutral" style="padding:6px 12px;font-size:12px;">Keluar</button>
      </div>
    </header>

    <div class="shell">
      <nav id="sidebar" class="sidebar">
        <button type="button" class="nav-btn active" data-view="studio">TTS Studio</button>
        <button type="button" class="nav-btn" data-view="dashboard">Dashboard</button>
        <button type="button" class="nav-btn" data-view="library">Voice Library</button>
        <button type="button" class="nav-btn" data-view="presets">Voice Presets</button>
        <button type="button" class="nav-btn" data-view="history">Riwayat Audio</button>
        <button type="button" class="nav-btn" data-view="credits">Kredit &amp; Paket</button>
        <button type="button" class="nav-btn" data-view="account">Pengaturan Akun</button>
        <button type="button" id="adminNavBtn" class="nav-btn hidden" data-view="admin" style="margin-top:8px;border-top:1px solid var(--border);padding-top:14px;">Panel Admin</button>
      </nav>

      <main class="main">
        <div id="globalAlert" class="hidden"></div>

        <!-- TTS STUDIO -->
        <section id="view-studio">
          <div class="card" style="padding:20px;margin-bottom:16px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
              <div>
                <h1 style="margin:0;font-size:20px;">TTS Studio</h1>
                <p style="margin:2px 0 0;font-size:13px;color:var(--muted);">Ubah naskah bahasa Indonesia menjadi audio natural dan berwibawa.</p>
              </div>
              <button type="button" id="openVoiceModalBtn" class="btn btn-soft">Pengaturan Suara</button>
            </div>

            <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;padding:10px 12px;border-radius:8px;background:var(--bg);margin-bottom:14px;font-size:13px;">
              <span>Suara aktif: <strong id="studioVoiceLabel">Kore</strong></span>
              <span>&middot;</span>
              <span id="studioStyleLabel">Professional</span>
              <span>&middot;</span>
              <span id="studioSpeedLabel" class="tabular">1.0×</span>
              <span>&middot;</span>
              <span>Pitch <span id="studioPitchLabel">Normal</span></span>
            </div>

            <textarea id="ttsText" class="textarea" placeholder="Tulis atau tempel naskah bahasa Indonesia Anda di sini..."></textarea>

            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-top:12px;">
              <div style="font-size:12px;color:var(--muted);" class="tabular">
                <span id="charCount">0</span> karakter &middot; Estimasi <span id="creditEst">0</span> kredit
                <button type="button" id="clearTextBtn" class="btn btn-ghost" style="padding:4px 8px;font-size:12px;margin-left:8px;">Hapus teks</button>
              </div>
              <button type="button" id="generateBtn" class="btn btn-primary" style="padding:10px 22px;">Generate Audio</button>
            </div>
          </div>

          <div id="latestResultCard" class="card hidden" style="padding:20px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-bottom:10px;">
              <div>
                <div style="font-weight:700;font-size:15px;" id="resTitle">Audio Siap Diputar</div>
                <div style="font-size:12px;color:var(--muted);" id="resMeta"></div>
              </div>
              <a id="resDownload" href="#" class="btn btn-neutral" style="text-decoration:none;">Unduh WAV</a>
            </div>
            <audio id="resAudio" controls style="width:100%;"></audio>
            <div style="font-size:11px;color:var(--muted);margin-top:6px;">
              Kecepatan pemutaran mengikuti pilihan Anda (0.7×–1.5×) secara langsung di browser.
            </div>
          </div>
        </section>

        <!-- DASHBOARD -->
        <section id="view-dashboard" class="hidden">
          <div class="stats-grid" style="margin-bottom:16px;">
            <div class="card" style="padding:18px;">
              <div class="stat-label">Kredit Tersedia</div>
              <div class="stat-value tabular" id="statCredits">0</div>
            </div>
            <div class="card" style="padding:18px;">
              <div class="stat-label">Karakter Terpakai</div>
              <div class="stat-value tabular" id="statChars">0</div>
            </div>
            <div class="card" style="padding:18px;">
              <div class="stat-label">Total Audio</div>
              <div class="stat-value tabular" id="statAudios">0</div>
            </div>
            <div class="card" style="padding:18px;">
              <div class="stat-label">Suara Tersedia</div>
              <div class="stat-value tabular" id="statVoices">35</div>
            </div>
          </div>

          <div class="card" style="padding:20px;">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
              <h2 style="margin:0;font-size:16px;">Audio Terbaru</h2>
              <button type="button" class="btn btn-primary" onclick="switchView('studio')">Buka TTS Studio</button>
            </div>
            <div id="dashRecentList"></div>
          </div>
        </section>

        <!-- VOICE LIBRARY -->
        <section id="view-library" class="hidden">
          <div class="card" style="padding:20px;margin-bottom:14px;">
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;">
              <div>
                <h1 style="margin:0;font-size:20px;">Voice Library</h1>
                <p style="margin:2px 0 0;font-size:13px;color:var(--muted);">35 suara resmi Google Gemini TTS termasuk karakter berwibawa dan asli Indonesia.</p>
              </div>
              <input type="text" id="libSearch" class="input" placeholder="Cari suara atau karakter..." style="max-width:260px;border-radius:999px;" />
            </div>
            <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;">
              <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;">
                <div class="seg" id="libGenderSeg">
                  <button type="button" data-g="all" class="active">Semua</button>
                  <button type="button" data-g="female">Wanita</button>
                  <button type="button" data-g="male">Pria</button>
                </div>
                <button type="button" class="chip active" data-lib-char="all">Semua Karakter</button>
                <button type="button" class="chip" data-lib-char="berwibawa">Berwibawa</button>
                <button type="button" class="chip" data-lib-char="indonesia">Indonesia Asli</button>
              </div>
              <span id="libCount" style="font-size:12px;color:var(--muted);" class="tabular"></span>
            </div>
          </div>
          <div id="libGrid" class="two-col"></div>
        </section>

        <!-- PRESETS -->
        <section id="view-presets" class="hidden">
          <div class="card" style="padding:20px;">
            <h1 style="margin:0 0 12px;font-size:20px;">Voice Presets</h1>
            <div id="presetList"></div>
          </div>
        </section>

        <!-- HISTORY -->
        <section id="view-history" class="hidden">
          <div class="card" style="padding:20px;">
            <h1 style="margin:0 0 12px;font-size:20px;">Riwayat Audio</h1>
            <div id="historyList"></div>
          </div>
        </section>

        <!-- CREDITS -->
        <section id="view-credits" class="hidden">
          <div class="card" style="padding:20px;margin-bottom:16px;">
            <div class="stat-label">Saldo Kredit Saat Ini</div>
            <div class="stat-value tabular" id="creditsBalanceBig">0</div>
          </div>
          <div class="two-col" id="plansGrid" style="margin-bottom:16px;"></div>
          <div class="card" style="padding:20px;overflow-x:auto;">
            <h2 style="margin:0 0 12px;font-size:16px;">Riwayat Transaksi Kredit</h2>
            <div id="txTableWrap"></div>
          </div>
        </section>

        <!-- ACCOUNT -->
        <section id="view-account" class="hidden">
          <div class="two-col">
            <form id="profileForm" class="card" style="padding:20px;">
              <h2 style="margin:0 0 14px;font-size:16px;">Informasi Profil</h2>
              <div style="margin-bottom:10px;">
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Nama Lengkap</label>
                <input type="text" id="accName" class="input" required minlength="2" />
              </div>
              <div style="margin-bottom:14px;">
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Email</label>
                <input type="email" id="accEmail" class="input" disabled />
              </div>
              <button type="submit" class="btn btn-primary">Simpan Profil</button>
            </form>

            <form id="passwordForm" class="card" style="padding:20px;">
              <h2 style="margin:0 0 14px;font-size:16px;">Ubah Kata Sandi</h2>
              <div style="margin-bottom:10px;">
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Kata Sandi Saat Ini</label>
                <input type="password" id="curPw" class="input" required />
              </div>
              <div style="margin-bottom:14px;">
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Kata Sandi Baru (min. 8 karakter)</label>
                <input type="password" id="newPw" class="input" required minlength="8" />
              </div>
              <button type="submit" class="btn btn-primary">Perbarui Sandi</button>
            </form>
          </div>
        </section>

        <!-- ADMIN -->
        <section id="view-admin" class="hidden">
          <div class="stats-grid" style="margin-bottom:16px;" id="adminStats"></div>
          <form id="adminSettingsForm" class="card" style="padding:20px;margin-bottom:16px;">
            <h2 style="margin:0 0 12px;font-size:16px;">Pengaturan Aplikasi &amp; Google Gemini API Key</h2>
            <div class="two-col" style="margin-bottom:12px;">
              <div>
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Nama Aplikasi</label>
                <input type="text" id="setAppName" class="input" />
              </div>
              <div>
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Bonus Kredit Pendaftaran</label>
                <input type="number" id="setBonus" class="input tabular" min="0" />
              </div>
              <div>
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Kredit per Karakter</label>
                <input type="number" id="setPerChar" class="input tabular" min="1" />
              </div>
              <div>
                <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">Maksimal Karakter / Generate</label>
                <input type="number" id="setMaxChars" class="input tabular" min="200" max="5000" />
              </div>
            </div>
            <div style="margin-bottom:12px;">
              <label style="font-size:12px;font-weight:700;display:block;margin-bottom:4px;">
                Google Gemini API Key <span id="apiKeyStatus" style="font-weight:500;color:var(--muted);"></span>
              </label>
              <input type="password" id="setApiKey" class="input" placeholder="Kosongkan jika tidak ingin mengubah API key" />
            </div>
            <button type="submit" class="btn btn-primary">Simpan Pengaturan</button>
          </form>

          <div class="card" style="padding:20px;margin-bottom:16px;overflow-x:auto;">
            <h2 style="margin:0 0 12px;font-size:16px;">Manajemen Pengguna</h2>
            <div id="adminUsersWrap"></div>
          </div>

          <div class="card" style="padding:20px;overflow-x:auto;">
            <h2 style="margin:0 0 12px;font-size:16px;">Log Panggilan Gemini TTS</h2>
            <div id="adminLogsWrap"></div>
          </div>
        </section>
      </main>
    </div>
  </div>

  <!-- VOICE SETTINGS MODAL -->
  <div id="voiceModal" class="modal-backdrop hidden" role="dialog" aria-modal="true">
    <div class="modal-box">
      <div class="modal-head">
        <div>
          <h2 style="margin:0;font-size:17px;">Pengaturan Suara</h2>
          <div style="font-size:12px;color:var(--muted);">Pilih dari 35 suara resmi Google Gemini TTS</div>
        </div>
        <button type="button" id="closeVoiceModalBtn" class="btn btn-neutral" style="padding:6px 10px;">Tutup</button>
      </div>
      <div class="modal-body">
        <div>
          <div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin-bottom:10px;">
            <div class="seg" id="modalGenderSeg">
              <button type="button" data-g="female" class="active">Wanita</button>
              <button type="button" data-g="male">Pria</button>
            </div>
            <input type="text" id="modalSearch" class="input" placeholder="Cari nama atau karakter..." style="flex:1;min-width:160px;border-radius:999px;padding:7px 12px;" />
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-bottom:10px;">
            <button type="button" class="chip active" data-modal-char="all">Semua Karakter</button>
            <button type="button" class="chip" data-modal-char="berwibawa">Berwibawa</button>
            <button type="button" class="chip" data-modal-char="indonesia">Indonesia Asli</button>
            <span id="modalVoiceCount" style="margin-left:auto;font-size:12px;color:var(--muted);" class="tabular"></span>
          </div>
          <div id="modalVoiceList" style="display:grid;gap:8px;max-height:360px;overflow-y:auto;padding-right:4px;"></div>
        </div>

        <div style="border-left:1px solid var(--border);padding-left:18px;display:flex;flex-direction:column;gap:14px;">
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:6px;">Intonasi / Gaya Bicara</label>
            <select id="modalStyle" class="select">
              <option>Natural</option><option>Professional</option><option>Friendly</option>
              <option>Enthusiastic</option><option>Storytelling</option><option>Advertisement</option>
              <option>Formal</option><option>Dramatic</option>
            </select>
          </div>
          <div>
            <div style="display:flex;justify-content:space-between;font-size:12px;font-weight:700;margin-bottom:4px;">
              <span>Kecepatan Putar</span>
              <span id="modalSpeedVal" class="tabular" style="color:var(--primary);">1.0×</span>
            </div>
            <input type="range" id="modalSpeed" min="0.7" max="1.5" step="0.1" value="1.0" style="width:100%;accent-color:var(--primary);" />
          </div>
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:6px;">Nuansa Pitch (Instruksi Gaya)</label>
            <select id="modalPitch" class="select">
              <option value="low">Rendah</option>
              <option value="normal" selected>Normal</option>
              <option value="high">Tinggi</option>
            </select>
          </div>
          <div>
            <label style="font-size:12px;font-weight:700;display:block;margin-bottom:6px;">Model Gemini TTS</label>
            <select id="modalModel" class="select">
              <option value="gemini-3.8-flash-lite-tts">Flash-Lite TTS (Cepat &amp; Hemat)</option>
              <option value="gemini-3.8-flash-tts">Flash TTS (Ekspresif)</option>
            </select>
          </div>
          <div style="border-top:1px solid var(--border);padding-top:12px;">
            <input type="text" id="presetNameInput" class="input" placeholder="Nama preset baru (opsional)" style="margin-bottom:8px;font-size:13px;" />
            <button type="button" id="savePresetBtn" class="btn btn-neutral" style="width:100%;">Simpan sebagai Preset</button>
          </div>
        </div>
      </div>
      <div class="modal-foot">
        <div id="modalSummary" style="font-size:12px;color:var(--muted);"></div>
        <div style="display:flex;gap:8px;">
          <button type="button" id="cancelVoiceModalBtn" class="btn btn-ghost">Batal</button>
          <button type="button" id="applyVoiceModalBtn" class="btn btn-primary">Gunakan Pengaturan</button>
        </div>
      </div>
    </div>
  </div>

  <audio id="previewAudioEl" class="hidden"></audio>

<script>
(() => {
  let csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
  let currentUser = null;
  let voices = [];
  let previewUrl = null;
  let previewingId = null;

  const studio = {
    voiceId: 'voice_kore',
    voiceName: 'Kore',
    speakingStyle: 'Professional',
    speakingSpeed: 1.0,
    pitchMode: 'normal',
    modelId: 'gemini-3.8-flash-lite-tts',
  };
  let draft = { ...studio };
  let modalGender = 'female';
  let modalChar = 'all';
  let libGender = 'all';
  let libChar = 'all';
  let confirmDeleteKey = null;

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const fmtNum = (n) => Number(n || 0).toLocaleString('id-ID');
  const pitchLabel = (p) => (p === 'low' ? 'Rendah' : p === 'high' ? 'Tinggi' : 'Normal');

  function showAlert(elId, msg, type = 'info') {
    const el = $(elId);
    el.className = `alert alert-${type}`;
    el.textContent = msg;
    el.classList.remove('hidden');
  }
  function hideAlert(elId) { $(elId).classList.add('hidden'); }

  async function api(action, opts = {}) {
    const headers = { ...(opts.headers || {}) };
    if (opts.body && !(opts.body instanceof FormData)) {
      headers['Content-Type'] = 'application/json';
    }
    if ((opts.method || 'GET').toUpperCase() !== 'GET') {
      headers['X-CSRF-Token'] = csrf;
    }
    const res = await fetch(`api.php?action=${encodeURIComponent(action)}`, { ...opts, headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Terjadi kesalahan permintaan.');
    return data;
  }

  function updateHeader() {
    if (!currentUser) return;
    $('topUserName').textContent = currentUser.name;
    $('topCredits').textContent = `${fmtNum(currentUser.credits_balance)} kredit`;
    $('adminNavBtn').classList.toggle('hidden', currentUser.role !== 'admin');
    $('accName').value = currentUser.name;
    $('accEmail').value = currentUser.email;
  }

  function updateStudioLabels() {
    $('studioVoiceLabel').textContent = studio.voiceName;
    $('studioStyleLabel').textContent = studio.speakingStyle;
    $('studioSpeedLabel').textContent = `${Number(studio.speakingSpeed).toFixed(1)}×`;
    $('studioPitchLabel').textContent = pitchLabel(studio.pitchMode);
  }

  window.switchView = async (name) => {
    hideAlert('globalAlert');
    document.querySelectorAll('main > section').forEach((s) => s.classList.add('hidden'));
    $(`view-${name}`)?.classList.remove('hidden');
    document.querySelectorAll('.nav-btn').forEach((b) => b.classList.toggle('active', b.dataset.view === name));
    $('sidebar').classList.remove('open');

    if (name === 'dashboard') await loadDashboard();
    if (name === 'library') renderLibrary();
    if (name === 'presets') await loadPresets();
    if (name === 'history') await loadHistory();
    if (name === 'credits') await loadCredits();
    if (name === 'admin') await loadAdmin();
  };

  function matchChar(v, mode) {
    const note = (v.accent_note || '').toLowerCase();
    const desc = (v.description || '').toLowerCase();
    const lang = (v.language_support || '').toLowerCase().trim();
    if (mode === 'berwibawa') return note.includes('berwibawa') || desc.includes('berwibawa');
    if (mode === 'indonesia') return lang === 'id-id' || note.includes('indonesia asli');
    return true;
  }

  async function loadVoices() {
    const data = await api('voices');
    voices = data.voices || [];
    const found = voices.find((v) => v.id === studio.voiceId) || voices[0];
    if (found) {
      studio.voiceId = found.id;
      studio.voiceName = found.display_name;
    }
    updateStudioLabels();
  }

  async function playPreview(voiceId) {
    const el = $('previewAudioEl');
    if (previewingId === voiceId && !el.paused) {
      el.pause();
      previewingId = null;
      return;
    }
    try {
      const res = await fetch('api.php?action=preview_voice', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
        body: JSON.stringify({ voiceId }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        throw new Error(j.error || 'Preview gagal dibuat.');
      }
      const blob = await res.blob();
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = URL.createObjectURL(blob);
      el.src = previewUrl;
      previewingId = voiceId;
      await el.play();
    } catch (e) {
      showAlert('globalAlert', e.message, 'err');
    }
  }

  async function toggleFavorite(voiceId) {
    try {
      await api('toggle_favorite', { method: 'POST', body: JSON.stringify({ voiceId }) });
      await loadVoices();
      renderLibrary();
      renderModalVoices();
    } catch (e) {
      showAlert('globalAlert', e.message, 'err');
    }
  }

  function renderLibrary() {
    const q = ($('libSearch').value || '').trim().toLowerCase();
    const list = voices.filter((v) =>
      (libGender === 'all' || v.gender === libGender) &&
      matchChar(v, libChar) &&
      (!q || v.display_name.toLowerCase().includes(q) || v.description.toLowerCase().includes(q) || (v.accent_note || '').toLowerCase().includes(q))
    );
    $('libCount').textContent = `Menampilkan ${list.length} dari ${voices.length} suara`;
    $('libGrid').innerHTML = list.map((v) => `
      <div class="card" style="padding:16px;display:flex;flex-direction:column;justify-content:space-between;gap:12px;">
        <div>
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
            <div>
              <div style="font-size:16px;font-weight:700;">${esc(v.display_name)}</div>
              <div style="font-size:12px;color:var(--muted);">${v.gender === 'female' ? 'Wanita' : 'Pria'} &middot; ${esc(v.accent_note)}</div>
            </div>
            <button type="button" class="btn ${Number(v.is_favorite) ? 'btn-soft' : 'btn-neutral'}" style="padding:5px 10px;font-size:12px;" data-fav="${esc(v.id)}">${Number(v.is_favorite) ? 'Favorit' : 'Suka'}</button>
          </div>
          <p style="font-size:13px;margin:10px 0 6px;color:var(--ink);">${esc(v.description)}</p>
          <div style="font-size:11px;color:var(--muted);">Bahasa: ${esc(v.language_support)} &middot; Gaya ideal: ${esc(v.recommended_style)}</div>
        </div>
        <div style="display:flex;justify-content:space-between;gap:8px;padding-top:10px;border-top:1px solid var(--border);">
          <button type="button" class="btn btn-neutral" data-prev="${esc(v.id)}">Preview</button>
          <button type="button" class="btn btn-primary" data-use="${esc(v.id)}">Gunakan di Studio</button>
        </div>
      </div>
    `).join('') || '<div class="card" style="padding:24px;grid-column:1/-1;text-align:center;color:var(--muted);">Tidak ada suara yang cocok dengan filter.</div>';

    $('libGrid').querySelectorAll('[data-prev]').forEach((b) => b.onclick = () => playPreview(b.dataset.prev));
    $('libGrid').querySelectorAll('[data-fav]').forEach((b) => b.onclick = () => toggleFavorite(b.dataset.fav));
    $('libGrid').querySelectorAll('[data-use]').forEach((b) => b.onclick = () => {
      const v = voices.find((x) => x.id === b.dataset.use);
      if (!v) return;
      studio.voiceId = v.id; studio.voiceName = v.display_name; studio.speakingStyle = v.recommended_style;
      updateStudioLabels();
      switchView('studio');
    });
  }

  function renderModalVoices() {
    const q = ($('modalSearch').value || '').trim().toLowerCase();
    const list = voices.filter((v) =>
      v.gender === modalGender &&
      matchChar(v, modalChar) &&
      (!q || v.display_name.toLowerCase().includes(q) || v.description.toLowerCase().includes(q) || (v.accent_note || '').toLowerCase().includes(q))
    );
    $('modalVoiceCount').textContent = `${list.length} suara`;
    $('modalVoiceList').innerHTML = list.map((v) => `
      <div class="voice-row ${draft.voiceId === v.id ? 'selected' : ''}" data-pick="${esc(v.id)}">
        <div style="display:flex;justify-content:space-between;gap:10px;align-items:flex-start;">
          <div>
            <div style="font-weight:700;font-size:14px;">${esc(v.display_name)}</div>
            <div style="font-size:12px;color:var(--muted);margin-top:2px;">${esc(v.description)}</div>
            <div style="font-size:11px;color:var(--muted);margin-top:5px;">${esc(v.accent_note)} &middot; ${esc(v.recommended_style)}</div>
          </div>
          <div style="display:flex;gap:6px;flex-shrink:0;">
            <button type="button" class="btn btn-neutral" style="padding:5px 10px;font-size:12px;" data-mprev="${esc(v.id)}">Preview</button>
          </div>
        </div>
      </div>
    `).join('') || '<div style="padding:20px;text-align:center;color:var(--muted);font-size:13px;">Tidak ada suara sesuai filter.</div>';

    $('modalVoiceList').querySelectorAll('[data-pick]').forEach((el) => el.onclick = () => {
      const v = voices.find((x) => x.id === el.dataset.pick);
      if (!v) return;
      draft.voiceId = v.id; draft.voiceName = v.display_name;
      renderModalVoices();
      updateModalSummary();
    });
    $('modalVoiceList').querySelectorAll('[data-mprev]').forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      playPreview(b.dataset.mprev);
    });
  }

  function updateModalSummary() {
    $('modalSpeedVal').textContent = `${Number(draft.speakingSpeed).toFixed(1)}×`;
    $('modalSummary').textContent = `${draft.voiceName} · ${draft.speakingStyle} · ${Number(draft.speakingSpeed).toFixed(1)}× · Pitch ${pitchLabel(draft.pitchMode)}`;
  }

  async function loadDashboard() {
    const d = await api('dashboard');
    currentUser = d.user; updateHeader();
    $('statCredits').textContent = fmtNum(d.stats.creditsBalance);
    $('statChars').textContent = fmtNum(d.stats.totalCharsUsed);
    $('statAudios').textContent = fmtNum(d.stats.totalAudios);
    $('statVoices').textContent = fmtNum(d.stats.totalVoices);
    $('dashRecentList').innerHTML = (d.recentAudios || []).map((a) => `
      <div style="padding:10px 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:12px;align-items:center;">
        <div style="min-width:0;">
          <div style="font-weight:700;font-size:13px;">${esc(a.voice_name)} &middot; ${esc(a.speaking_style)}</div>
          <div style="font-size:12px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${esc(a.text_excerpt)}</div>
        </div>
        <a href="api.php?action=audio_file&id=${encodeURIComponent(a.id)}&download=1" class="btn btn-neutral" style="text-decoration:none;font-size:12px;padding:6px 10px;">WAV</a>
      </div>
    `).join('') || '<div style="color:var(--muted);font-size:13px;">Belum ada audio yang dibuat.</div>';
  }

  async function loadPresets() {
    const d = await api('presets');
    $('presetList').innerHTML = (d.presets || []).map((p) => `
      <div style="padding:12px 0;border-bottom:1px solid var(--border);display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;">
        <div>
          <div style="font-weight:700;">${esc(p.name)}</div>
          <div style="font-size:12px;color:var(--muted);">${esc(p.voice_name)} &middot; ${esc(p.speaking_style)} &middot; ${Number(p.speaking_speed).toFixed(1)}× &middot; Pitch ${pitchLabel(p.pitch_mode)}</div>
        </div>
        <div style="display:flex;gap:8px;">
          <button type="button" class="btn btn-soft" data-apply-p="${esc(p.id)}">Pakai</button>
          <button type="button" class="btn btn-neutral" data-del-p="${esc(p.id)}">Hapus</button>
        </div>
      </div>
    `).join('') || '<div style="color:var(--muted);font-size:13px;">Belum ada preset tersimpan. Simpan melalui modal Pengaturan Suara.</div>';

    $('presetList').querySelectorAll('[data-apply-p]').forEach((b) => b.onclick = () => {
      const p = d.presets.find((x) => x.id === b.dataset.applyP);
      if (!p) return;
      studio.voiceId = p.voice_id; studio.voiceName = p.voice_name;
      studio.speakingStyle = p.speaking_style; studio.speakingSpeed = Number(p.speaking_speed);
      studio.pitchMode = p.pitch_mode; studio.modelId = p.model_id;
      updateStudioLabels(); switchView('studio');
    });
    $('presetList').querySelectorAll('[data-del-p]').forEach((b) => b.onclick = async () => {
      const key = `p_${b.dataset.delP}`;
      if (confirmDeleteKey !== key) { confirmDeleteKey = key; b.textContent = 'Hapus?'; b.className = 'btn btn-danger'; return; }
      confirmDeleteKey = null;
      await api('delete_preset', { method: 'POST', body: JSON.stringify({ id: b.dataset.delP }) });
      await loadPresets();
    });
  }

  async function loadHistory() {
    const d = await api('audios');
    $('historyList').innerHTML = (d.audios || []).map((a) => `
      <div style="padding:14px 0;border-bottom:1px solid var(--border);">
        <div style="display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px;align-items:center;margin-bottom:8px;">
          <div>
            <div style="font-weight:700;">${esc(a.voice_name)} &middot; ${esc(a.speaking_style)}</div>
            <div style="font-size:12px;color:var(--muted);">${esc(a.created_at)} &middot; ${fmtNum(a.character_count)} karakter &middot; ${Number(a.duration_seconds).toFixed(1)} dtk</div>
          </div>
          <div style="display:flex;gap:8px;">
            <a href="api.php?action=audio_file&id=${encodeURIComponent(a.id)}&download=1" class="btn btn-neutral" style="text-decoration:none;font-size:12px;padding:6px 10px;">Unduh WAV</a>
            <button type="button" class="btn btn-neutral" style="font-size:12px;padding:6px 10px;" data-del-a="${esc(a.id)}">Hapus</button>
          </div>
        </div>
        <div style="font-size:13px;color:var(--muted);margin-bottom:8px;">${esc(a.text_excerpt)}</div>
        <audio controls preload="none" src="api.php?action=audio_file&id=${encodeURIComponent(a.id)}" style="width:100%;"></audio>
      </div>
    `).join('') || '<div style="color:var(--muted);font-size:13px;">Belum ada riwayat audio.</div>';

    $('historyList').querySelectorAll('[data-del-a]').forEach((b) => b.onclick = async () => {
      const key = `a_${b.dataset.delA}`;
      if (confirmDeleteKey !== key) { confirmDeleteKey = key; b.textContent = 'Hapus?'; b.className = 'btn btn-danger'; return; }
      confirmDeleteKey = null;
      await api('delete_audio', { method: 'POST', body: JSON.stringify({ id: b.dataset.delA }) });
      await loadHistory();
    });
  }

  async function loadCredits() {
    const d = await api('credits');
    $('creditsBalanceBig').textContent = `${fmtNum(d.balance)} kredit`;
    $('plansGrid').innerHTML = (d.plans || []).map((p) => `
      <div class="card" style="padding:18px;">
        <div style="font-weight:800;font-size:16px;">${esc(p.name)}</div>
        <div style="font-size:12px;color:var(--muted);margin-bottom:8px;">${esc(p.audience_label)}</div>
        <div style="font-size:24px;font-weight:800;color:var(--primary);" class="tabular">Rp ${fmtNum(p.price_idr)}</div>
        <div style="font-size:13px;margin:6px 0;font-weight:600;" class="tabular">${fmtNum(p.credits_amount)} kredit &middot; ${p.duration_days} hari</div>
        <div style="font-size:12px;color:var(--muted);">${esc(p.description)}</div>
      </div>
    `).join('');
    $('txTableWrap').innerHTML = `<table><thead><tr><th>Waktu</th><th>Jenis</th><th>Keterangan</th><th>Jumlah</th><th>Saldo</th></tr></thead><tbody>${
      (d.transactions || []).map((t) => `<tr><td>${esc(t.created_at)}</td><td>${esc(t.tx_type)}</td><td>${esc(t.description)}</td><td class="tabular" style="font-weight:700;color:${t.amount >= 0 ? 'var(--success)' : 'var(--danger)'};">${t.amount >= 0 ? '+' : ''}${fmtNum(t.amount)}</td><td class="tabular">${fmtNum(t.balance_after)}</td></tr>`).join('')
    }</tbody></table>`;
  }

  async function loadAdmin() {
    const d = await api('admin_overview');
    $('adminStats').innerHTML = [
      ['Total Pengguna', d.stats.users],
      ['Total Audio', d.stats.audios],
      ['Suara Aktif', d.stats.voicesActive],
      ['Panggilan API', d.stats.apiCalls],
    ].map(([l, v]) => `<div class="card" style="padding:16px;"><div class="stat-label">${l}</div><div class="stat-value tabular">${fmtNum(v)}</div></div>`).join('');

    $('setAppName').value = d.settings.app_name;
    $('setBonus').value = d.settings.signup_bonus_credits;
    $('setPerChar').value = d.settings.credits_per_char;
    $('setMaxChars').value = d.settings.max_chars_per_gen;
    $('apiKeyStatus').textContent = d.settings.api_key_configured ? `(Aktif: ${d.settings.api_key_masked})` : '(Belum diatur)';

    $('adminUsersWrap').innerHTML = `<table><thead><tr><th>Nama</th><th>Email</th><th>Role</th><th>Kredit</th><th>Aksi</th></tr></thead><tbody>${
      d.users.map((u) => `<tr><td>${esc(u.name)}</td><td>${esc(u.email)}</td><td>${esc(u.role)}</td><td class="tabular">${fmtNum(u.credits_balance)}</td><td><button type="button" class="btn btn-soft" style="padding:4px 10px;font-size:12px;" data-topup="${esc(u.id)}">+5.000</button></td></tr>`).join('')
    }</tbody></table>`;
    $('adminUsersWrap').querySelectorAll('[data-topup]').forEach((b) => b.onclick = async () => {
      await api('admin_adjust_credits', { method: 'POST', body: JSON.stringify({ userId: b.dataset.topup, amount: 5000, reason: 'Penambahan kredit manual Admin' }) });
      await loadAdmin();
    });

    $('adminLogsWrap').innerHTML = `<table><thead><tr><th>Waktu</th><th>Model</th><th>Operasi</th><th>HTTP</th><th>Status</th><th>Latensi</th></tr></thead><tbody>${
      d.logs.map((l) => `<tr><td>${esc(l.created_at)}</td><td>${esc(l.model_id)}</td><td>${esc(l.operation)}</td><td class="tabular">${esc(l.http_status || '-')}</td><td>${esc(l.status)}</td><td class="tabular">${fmtNum(l.latency_ms)} ms</td></tr>`).join('')
    }</tbody></table>`;
  }

  // Event Bindings
  $('showRegisterBtn').onclick = () => { $('loginForm').classList.add('hidden'); $('registerForm').classList.remove('hidden'); hideAlert('authAlert'); };
  $('showLoginBtn').onclick = () => { $('registerForm').classList.add('hidden'); $('loginForm').classList.remove('hidden'); hideAlert('authAlert'); };
  $('mobileMenuBtn').onclick = () => $('sidebar').classList.toggle('open');
  document.querySelectorAll('.nav-btn').forEach((b) => b.onclick = () => switchView(b.dataset.view));

  $('loginForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('login', { method: 'POST', body: JSON.stringify({ email: $('loginEmail').value, password: $('loginPassword').value }) });
      currentUser = d.user; await bootApp();
    } catch (err) { showAlert('authAlert', err.message, 'err'); }
  };

  $('registerForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('register', { method: 'POST', body: JSON.stringify({ name: $('regName').value, email: $('regEmail').value, password: $('regPassword').value }) });
      currentUser = d.user; await bootApp();
    } catch (err) { showAlert('authAlert', err.message, 'err'); }
  };

  $('logoutBtn').onclick = async () => {
    await api('logout', { method: 'POST' });
    currentUser = null;
    $('appView').classList.add('hidden');
    $('authView').classList.remove('hidden');
  };

  $('ttsText').oninput = () => {
    const len = $('ttsText').value.trim().length;
    $('charCount').textContent = fmtNum(len);
    $('creditEst').textContent = fmtNum(len > 0 ? Math.max(10, len) : 0);
  };
  $('clearTextBtn').onclick = () => { $('ttsText').value = ''; $('ttsText').oninput(); };

  $('generateBtn').onclick = async () => {
    const text = $('ttsText').value.trim();
    if (text.length < 2) return showAlert('globalAlert', 'Masukkan teks minimal 2 karakter.', 'err');
    hideAlert('globalAlert');
    const btn = $('generateBtn');
    btn.disabled = true; btn.textContent = 'Memproses audio...';
    try {
      const d = await api('generate_tts', { method: 'POST', body: JSON.stringify({ text, ...studio, languageCode: 'id-ID' }) });
      currentUser.credits_balance = d.creditsBalance; updateHeader();
      $('resTitle').textContent = `${d.audio.voice_name} · ${d.audio.speaking_style}`;
      $('resMeta').textContent = `${fmtNum(d.audio.character_count)} karakter · ${Number(d.audio.duration_seconds).toFixed(1)} detik`;
      const audioEl = $('resAudio');
      audioEl.src = `api.php?action=audio_file&id=${encodeURIComponent(d.audio.id)}`;
      audioEl.playbackRate = Number(studio.speakingSpeed);
      $('resDownload').href = `api.php?action=audio_file&id=${encodeURIComponent(d.audio.id)}&download=1`;
      $('latestResultCard').classList.remove('hidden');
      audioEl.play().catch(() => {});
    } catch (err) {
      showAlert('globalAlert', err.message, 'err');
    } finally {
      btn.disabled = false; btn.textContent = 'Generate Audio';
    }
  };

  // Voice modal
  $('openVoiceModalBtn').onclick = () => {
    draft = { ...studio };
    $('modalStyle').value = draft.speakingStyle;
    $('modalSpeed').value = draft.speakingSpeed;
    $('modalPitch').value = draft.pitchMode;
    $('modalModel').value = draft.modelId;
    modalGender = (voices.find((v) => v.id === draft.voiceId)?.gender) || 'female';
    document.querySelectorAll('#modalGenderSeg button').forEach((b) => b.classList.toggle('active', b.dataset.g === modalGender));
    renderModalVoices(); updateModalSummary();
    $('voiceModal').classList.remove('hidden');
  };
  const closeModal = () => $('voiceModal').classList.add('hidden');
  $('closeVoiceModalBtn').onclick = closeModal;
  $('cancelVoiceModalBtn').onclick = closeModal;
  $('applyVoiceModalBtn').onclick = () => { Object.assign(studio, draft); updateStudioLabels(); closeModal(); };
  $('modalSearch').oninput = renderModalVoices;
  $('modalStyle').onchange = (e) => { draft.speakingStyle = e.target.value; updateModalSummary(); };
  $('modalSpeed').oninput = (e) => { draft.speakingSpeed = Number(e.target.value); updateModalSummary(); };
  $('modalPitch').onchange = (e) => { draft.pitchMode = e.target.value; updateModalSummary(); };
  $('modalModel').onchange = (e) => { draft.modelId = e.target.value; updateModalSummary(); };
  document.querySelectorAll('#modalGenderSeg button').forEach((b) => b.onclick = () => {
    modalGender = b.dataset.g;
    document.querySelectorAll('#modalGenderSeg button').forEach((x) => x.classList.toggle('active', x === b));
    renderModalVoices();
  });
  document.querySelectorAll('[data-modal-char]').forEach((b) => b.onclick = () => {
    modalChar = b.dataset.modalChar;
    document.querySelectorAll('[data-modal-char]').forEach((x) => x.classList.toggle('active', x === b));
    renderModalVoices();
  });
  $('savePresetBtn').onclick = async () => {
    const name = $('presetNameInput').value.trim();
    if (name.length < 2) return showAlert('globalAlert', 'Nama preset minimal 2 karakter.', 'err');
    try {
      await api('save_preset', { method: 'POST', body: JSON.stringify({ name, ...draft }) });
      $('presetNameInput').value = '';
      showAlert('globalAlert', 'Preset berhasil disimpan.', 'ok');
    } catch (err) { showAlert('globalAlert', err.message, 'err'); }
  };

  // Library filters
  $('libSearch').oninput = renderLibrary;
  document.querySelectorAll('#libGenderSeg button').forEach((b) => b.onclick = () => {
    libGender = b.dataset.g;
    document.querySelectorAll('#libGenderSeg button').forEach((x) => x.classList.toggle('active', x === b));
    renderLibrary();
  });
  document.querySelectorAll('[data-lib-char]').forEach((b) => b.onclick = () => {
    libChar = b.dataset.libChar;
    document.querySelectorAll('[data-lib-char]').forEach((x) => x.classList.toggle('active', x === b));
    renderLibrary();
  });

  // Account & Admin forms
  $('profileForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('update_profile', { method: 'POST', body: JSON.stringify({ name: $('accName').value }) });
      currentUser = d.user; updateHeader();
      showAlert('globalAlert', d.message, 'ok');
    } catch (err) { showAlert('globalAlert', err.message, 'err'); }
  };
  $('passwordForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('change_password', { method: 'POST', body: JSON.stringify({ currentPassword: $('curPw').value, newPassword: $('newPw').value }) });
      $('curPw').value = ''; $('newPw').value = '';
      showAlert('globalAlert', d.message, 'ok');
    } catch (err) { showAlert('globalAlert', err.message, 'err'); }
  };
  $('adminSettingsForm').onsubmit = async (e) => {
    e.preventDefault();
    try {
      const d = await api('admin_save_settings', {
        method: 'POST',
        body: JSON.stringify({
          app_name: $('setAppName').value,
          signup_bonus_credits: $('setBonus').value,
          credits_per_char: $('setPerChar').value,
          max_chars_per_gen: $('setMaxChars').value,
          gemini_api_key: $('setApiKey').value,
        }),
      });
      $('setApiKey').value = '';
      showAlert('globalAlert', d.message, 'ok');
      await loadAdmin();
    } catch (err) { showAlert('globalAlert', err.message, 'err'); }
  };

  async function bootApp() {
    $('authView').classList.add('hidden');
    $('appView').classList.remove('hidden');
    updateHeader();
    await loadVoices();
    await switchView('studio');
  }

  (async () => {
    try {
      const st = await api('auth_status');
      csrf = st.csrfToken || csrf;
      if (st.user) {
        currentUser = st.user;
        await bootApp();
      } else {
        $('authBootstrapNote').classList.toggle('hidden', Boolean(st.hasAdmin));
        $('authView').classList.remove('hidden');
      }
    } catch (err) {
      $('authView').classList.remove('hidden');
      showAlert('authAlert', 'Koneksi database belum siap. Pastikan schema.sql sudah diimport dan config.php sudah diisi.', 'err');
    }
  })();
})();
</script>
</body>
</html>
