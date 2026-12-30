// Session token stays strictly in JS memory (never persisted to localStorage/sessionStorage)
let memoryToken: string | null = null;

export function setAuthToken(token: string | null) {
  memoryToken = token;
}

export function getAuthToken(): string | null {
  return memoryToken;
}

export async function apiFetch<T = unknown>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers || {});
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  if (options.body && !(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(path, {
    ...options,
    headers,
  });

  if (!res.ok) {
    let msg = `Terjadi kesalahan (${res.status})`;
    try {
      const data = await res.json();
      if (data?.error && typeof data.error === 'string') {
        msg = data.error;
      }
    } catch {
      // keep default error message
    }
    const err = new Error(msg) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }

  return res.json() as Promise<T>;
}

export async function fetchProtectedBlobUrl(
  path: string,
  method: 'GET' | 'POST' = 'GET'
): Promise<string> {
  const headers = new Headers();
  if (memoryToken) {
    headers.set('Authorization', `Bearer ${memoryToken}`);
  }
  const res = await fetch(path, { method, headers });
  if (!res.ok) {
    let msg = 'Gagal memuat audio.';
    try {
      const data = await res.json();
      if (data?.error) msg = data.error;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}

export async function downloadProtectedAudio(
  audioId: string,
  title: string,
  format: 'wav' | 'mp3'
): Promise<void> {
  const url = await fetchProtectedBlobUrl(
    `/api/audios/${encodeURIComponent(audioId)}/file?format=${format}&download=1`
  );
  const safeName = (title || 'azoice_audio').replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${safeName}.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
