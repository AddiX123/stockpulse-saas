import { useState } from 'react';

const STORAGE_KEY = 'stockpulse_api_base';

function readStoredApi(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function ApiSetup() {
  const [url, setUrl] = useState(readStoredApi());
  const [error, setError] = useState('');

  function continueWithApi() {
    const value = url.trim().replace(/\/+$/, '');
    const isLocal = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(value);
    if (!/^https?:\/\//i.test(value) || (!isLocal && !/^https:\/\//i.test(value))) {
      setError('Enter the full API address, starting with https:// (localhost is allowed for local testing).');
      return;
    }
    if (/\/api$/i.test(value)) {
      setError('Enter only the API address, for example https://api.example.com — do not include /api.');
      return;
    }

    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // The URL still works for this page through the query string below.
    }
    window.location.assign(`${window.location.pathname}?api=${encodeURIComponent(value)}`);
  }

  return (
    <div className="mx-auto flex min-h-screen items-center justify-center px-4 py-12">
      <div className="card w-full max-w-md p-6">
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">Connect your API</h1>
        <p className="mt-2 text-sm text-slate-600">
          This static site needs the address of your StockPulse API. This is not a password or API key — just the
          address of the running service.
        </p>
        <input
          className="input mt-4"
          value={url}
          onChange={(e) => {
            setUrl(e.target.value);
            setError('');
          }}
          placeholder="https://stockpulse-api-xxxx.onrender.com"
          autoComplete="url"
        />
        {error && <p className="mt-2 text-sm text-rose-700">{error}</p>}
        <button type="button" className="btn-primary mt-4 w-full" onClick={continueWithApi}>
          Continue
        </button>
        <p className="mt-3 text-xs text-slate-500">
          Don’t have it? Open Render, click <span className="font-semibold">stockpulse-api</span>, and copy the URL at
          the top. Then open that URL + <span className="font-semibold">/api/health</span>; it should return JSON with
          a database OK.
        </p>
      </div>
    </div>
  );
}