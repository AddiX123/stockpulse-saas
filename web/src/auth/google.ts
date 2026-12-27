type GoogleCredentialResponse = {
  credential: string;
};

type GoogleAccountsId = {
  initialize: (options: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
    ux_mode?: 'popup' | 'parent';
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (element: HTMLElement, options: Record<string, unknown>) => void;
  disableAutoSelect: () => void;
};

type GoogleApi = {
  accounts: {
    id: GoogleAccountsId;
  };
};

declare global {
  interface Window {
    google?: GoogleApi;
  }
}

let scriptPromise: Promise<void> | null = null;

function loadScript(): Promise<void> {
  if (window.google) return Promise.resolve();
  if (scriptPromise) return scriptPromise;

  scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Could not load Google sign-in.'));
    document.head.appendChild(script);
  });

  return scriptPromise;
}

/**
 * Render a Google Identity Services button. The callback receives the Google
 * ID token, which the server verifies before issuing a session.
 */
export async function renderGoogleButton(
  container: HTMLElement,
  clientId: string,
  onCredential: (credential: string) => void,
  isCancelled: () => boolean = () => false,
): Promise<void> {
  await loadScript();
  if (isCancelled()) return;

  const google = window.google;
  if (!google) throw new Error('Google sign-in is unavailable.');

  await new Promise<void>((resolve, reject) => {
    try {
      google.accounts.id.initialize({
        client_id: clientId,
        callback: (response) => onCredential(response.credential),
        ux_mode: 'popup',
        auto_select: false,
        cancel_on_tap_outside: true,
      });
      resolve();
    } catch (err) {
      reject(err instanceof Error ? err : new Error('Google sign-in could not be initialized.'));
    }
  });
  if (isCancelled()) return;

  container.innerHTML = '';
  google.accounts.id.renderButton(container, {
    theme: 'outline',
    size: 'large',
    text: 'signin_with',
    shape: 'rect',
    alignment: 'center',
    locale: 'en',
  });
}