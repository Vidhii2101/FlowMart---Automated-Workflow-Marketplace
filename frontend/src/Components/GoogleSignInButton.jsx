import { useEffect, useRef, useState } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;
const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

let scriptPromise;
let initialized = false;
// Google Identity Services is set up once per page; the mounted button sets this.
let activeHandler = null;

function loadGoogleScript() {
  if (window.google?.accounts?.id) return Promise.resolve(window.google);
  if (!scriptPromise) {
    scriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = SCRIPT_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => (window.google?.accounts?.id ? resolve(window.google) : reject(new Error("Google sign-in failed to load.")));
      script.onerror = () => {
        scriptPromise = undefined;
        script.remove();
        reject(new Error("Could not load Google sign-in. Check your connection or ad blocker."));
      };
      document.head.appendChild(script);
    });
  }
  return scriptPromise;
}

/**
 * Google's own sign-in button. Clicking it opens the Google account picker
 * popup and calls onCredential with the ID token for /auth/google.
 * text: "continue_with" | "signin_with" | "signup_with"
 */
export default function GoogleSignInButton({ onCredential, onError, text = "continue_with" }) {
  const containerRef = useRef(null);
  const handlerRef = useRef(onCredential);
  const errorRef = useRef(onError);
  const [failed, setFailed] = useState(CLIENT_ID ? "" : "Google sign-in is not configured.");

  useEffect(() => {
    handlerRef.current = onCredential;
    errorRef.current = onError;
  });

  useEffect(() => {
    if (!CLIENT_ID) return undefined;
    let cancelled = false;
    const handler = (response) => handlerRef.current?.(response.credential);
    activeHandler = handler;

    loadGoogleScript()
      .then((google) => {
        if (cancelled || !containerRef.current) return;
        if (!initialized) {
          google.accounts.id.initialize({
            client_id: CLIENT_ID,
            callback: (response) => activeHandler?.(response),
            ux_mode: "popup",
            auto_select: false,
            cancel_on_tap_outside: true,
          });
          initialized = true;
        }
        const width = Math.min(400, Math.max(200, Math.floor(containerRef.current.offsetWidth || 320)));
        containerRef.current.innerHTML = "";
        google.accounts.id.renderButton(containerRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          shape: "rectangular",
          text,
          logo_alignment: "center",
          width,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setFailed(err.message);
        errorRef.current?.(err.message);
      });

    return () => {
      cancelled = true;
      if (activeHandler === handler) activeHandler = null;
    };
  }, [text]);

  if (failed) {
    return (
      <button
        type="button"
        disabled
        title={failed}
        className="h-10 w-full rounded-lg border border-flowdark-border text-[12px] font-semibold text-flowdark-muted opacity-60"
      >
        Continue with Google (unavailable)
      </button>
    );
  }

  return <div ref={containerRef} className="flex min-h-10 w-full justify-center" />;
}
