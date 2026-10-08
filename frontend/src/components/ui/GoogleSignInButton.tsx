import { useEffect, useRef, useState } from 'react';
import { useThemeStore } from '../../store/themeStore';

interface GoogleIdentity {
  accounts: { id: {
    initialize: (options: { client_id: string; callback: (response: { credential: string }) => void; auto_select: boolean }) => void;
    renderButton: (container: HTMLElement, options: { theme: string; size: string; text: string; width: number }) => void;
  } };
}
declare global { interface Window { google?: GoogleIdentity } }

let scriptPromise: Promise<void> | undefined;
function loadGoogle() {
  if (window.google) return Promise.resolve();
  if (!scriptPromise) scriptPromise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => { script.remove(); scriptPromise = undefined; reject(new Error('Google sign-in could not load.')); };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

interface GoogleSignInButtonProps {
  onCredential: (credential: string) => void;
  disabled?: boolean;
}

export function GoogleSignInButton({ onCredential, disabled = false }: GoogleSignInButtonProps) {
  const theme = useThemeStore(state => state.theme);
  const container = useRef<HTMLDivElement>(null);
  const callback = useRef(onCredential);
  const blocked = useRef(disabled);
  const [failed, setFailed] = useState(false);
  const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;
  useEffect(() => { callback.current = onCredential; blocked.current = disabled; }, [onCredential, disabled]);
  useEffect(() => {
    if (!clientId) return;
    let active = true;
    void loadGoogle().then(() => {
      if (!active || !container.current || !window.google) return;
      window.google.accounts.id.initialize({ client_id: clientId, auto_select: false,
        callback: response => { if (active && !blocked.current) callback.current(response.credential); },
      });
      container.current.replaceChildren();
      window.google.accounts.id.renderButton(container.current, { theme: theme === 'light' ? 'outline' : 'filled_black', size: 'large', text: 'continue_with', width: 320 });
    }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [clientId, theme]);
  return <div style={{ marginTop: 20, display: 'grid', justifyItems: 'center', gap: 12 }}>
    <span style={{ color: 'var(--text-secondary)', fontSize: 12 }}>or</span>
    {!clientId || failed ? <>
      <button type="button" className="btn-ghost" disabled>Continue with Google</button>
      <p style={{ color: 'var(--text-secondary)', fontSize: 12 }} role="status">Google sign-in is currently unavailable. Please use email.</p>
    </> : <div ref={container} inert={disabled} style={{ opacity: disabled ? 0.5 : 1 }} />}
  </div>;
}
