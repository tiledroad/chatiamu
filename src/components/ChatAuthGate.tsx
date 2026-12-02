import { useState } from "react";
import type { ReactElement, SyntheticEvent } from "react";
import { LovableMark } from "@lovable.dev/cloud-auth-js/react";
import { ArrowRight, LockKeyhole } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ChatiamuMark } from "@/components/ChatiamuMark";
import { Input } from "@/components/ui/input";
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

type AuthMode = "sign-in" | "sign-up";
type AuthMethod = "email" | "google" | "lovable" | null;

export function ChatAuthGate(): ReactElement {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busyMethod, setBusyMethod] = useState<AuthMethod>(null);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");

  function submitEmail(event: SyntheticEvent<HTMLFormElement>): void {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");

    const normalizedEmail = email.trim();
    if (normalizedEmail.length === 0 || password.length === 0) {
      setErrorMessage("Enter your email and password to continue.");
      return;
    }

    setBusyMethod("email");
    void submitEmailCredentials(normalizedEmail, password, mode);
  }

  async function submitEmailCredentials(
    normalizedEmail: string,
    submittedPassword: string,
    selectedMode: AuthMode,
  ): Promise<void> {
    try {
      if (selectedMode === "sign-up") {
        const { data, error } = await supabase.auth.signUp({
          email: normalizedEmail,
          password: submittedPassword,
          options: { emailRedirectTo: window.location.origin },
        });
        if (error !== null) {
          setErrorMessage("We couldn’t create your account. Check your details and try again.");
        } else if (data.session === null) {
          setNotice("Check your email to confirm your account, then return here to sign in.");
        } else {
          setNotice("Your account is ready. Your conversations will sync here.");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: normalizedEmail,
          password: submittedPassword,
        });
        if (error !== null) {
          setErrorMessage("We couldn’t sign you in with those details. Please try again.");
        }
      }
    } catch {
      setErrorMessage("We couldn’t reach your account right now. Please try again.");
    } finally {
      setBusyMethod(null);
    }
  }

  async function signInWithProvider(provider: "google" | "lovable"): Promise<void> {
    setErrorMessage("");
    setNotice("");
    setBusyMethod(provider);

    try {
      const result = await lovable.auth.signInWithOAuth(provider, {
        redirect_uri: window.location.origin,
      });
      if (result.error !== undefined && result.error !== null) {
        setErrorMessage("We couldn’t open that sign-in option. Please try again.");
      } else if (result.redirected !== true) {
        setNotice("Your account is ready. Your conversations will sync here.");
      }
    } catch {
      setErrorMessage("We couldn’t open that sign-in option. Please try again.");
    } finally {
      setBusyMethod(null);
    }
  }

  return (
    <section className="content-page chat-auth-page" aria-labelledby="chat-auth-title">
      <div className="chat-auth-content">
        <p className="eyebrow">PRIVATE CONVERSATIONS</p>
        <h1 id="chat-auth-title">Keep your conversations close</h1>
        <p className="screen-subtitle">
          Sign in to save messages, pinned chats, and your inbox order across devices.
        </p>

        <div className="auth-provider-buttons">
          <Button
            variant="outline"
            type="button"
            className="auth-provider-button"
            disabled={busyMethod !== null}
            onClick={() => {
              void signInWithProvider("google");
            }}
          >
            {busyMethod === "google" ? (
              <ChatiamuMark animated className="auth-loading-mark" />
            ) : (
              <GoogleMark />
            )}
            Continue with Google
          </Button>
          <Button
            variant="outline"
            type="button"
            className="auth-provider-button"
            disabled={busyMethod !== null}
            onClick={() => {
              void signInWithProvider("lovable");
            }}
          >
            {busyMethod === "lovable" ? (
              <ChatiamuMark animated className="auth-loading-mark" />
            ) : (
              <LovableMark className="auth-provider-mark" />
            )}
            Continue with Lovable
          </Button>
        </div>

        <div className="auth-divider" aria-hidden="true">
          <span>or use email</span>
        </div>

        <form className="chat-auth-form" onSubmit={submitEmail}>
          <label htmlFor="chat-auth-email">Email</label>
          <Input
            id="chat-auth-email"
            type="email"
            autoComplete="email"
            value={email}
            disabled={busyMethod !== null}
            onChange={(event) => {
              setEmail(event.currentTarget.value);
            }}
            placeholder="you@example.com"
            required
          />
          <label htmlFor="chat-auth-password">Password</label>
          <Input
            id="chat-auth-password"
            type="password"
            autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
            value={password}
            disabled={busyMethod !== null}
            onChange={(event) => {
              setPassword(event.currentTarget.value);
            }}
            required
          />
          <Button
            variant="brand"
            type="submit"
            className="chat-auth-submit"
            disabled={busyMethod !== null}
          >
            {busyMethod === "email" ? (
              <ChatiamuMark animated className="auth-loading-mark" />
            ) : (
              <LockKeyhole />
            )}
            {mode === "sign-up" ? "Create account" : "Sign in"}
          </Button>
        </form>

        <p className="chat-auth-switch">
          {mode === "sign-up" ? "Already have an account?" : "New to CHATIAMU?"}
          <Button
            variant="link"
            type="button"
            disabled={busyMethod !== null}
            onClick={() => {
              setErrorMessage("");
              setNotice("");
              setMode((current) => (current === "sign-up" ? "sign-in" : "sign-up"));
            }}
          >
            {mode === "sign-up" ? "Sign in" : "Create an account"}
            <ArrowRight aria-hidden="true" />
          </Button>
        </p>

        {errorMessage.length > 0 ? (
          <p className="chat-auth-feedback is-error" role="alert">
            {errorMessage}
          </p>
        ) : null}
        {notice.length > 0 ? (
          <p className="chat-auth-feedback" role="status">
            {notice}
          </p>
        ) : null}
      </div>
    </section>
  );
}

function GoogleMark() {
  return (
    <svg className="google-mark" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}
