import { useState } from "react";
import type { ReactElement, SyntheticEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, ArrowRight, KeyRound, LockKeyhole, UserRoundPlus } from "lucide-react";

import { Button } from "@/components/ui/button";
import { ChatiamuMark } from "@/components/ChatiamuMark";
import { Input } from "@/components/ui/input";
import { UsernameField } from "@/components/UsernameField";
import {
  recoverUsernameAccount,
  registerUsernameAccount,
  signInWithUsername,
} from "@/lib/identity.functions";
import { MINIMUM_PASSWORD_LENGTH } from "@/lib/identity";
import { supabase } from "@/integrations/supabase/client";

type AuthMode = "sign-in" | "sign-up" | "recover";

type ChatAuthGateProps = {
  onRecoveryCode: (code: string) => void;
};

async function completeSignIn(accessToken: string, refreshToken: string): Promise<void> {
  const result = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (result.error !== null) {
    throw new Error("Your account is ready, but we couldn’t open the session. Sign in again.");
  }
}

export function ChatAuthGate({ onRecoveryCode }: ChatAuthGateProps): ReactElement {
  const [mode, setMode] = useState<AuthMode>("sign-in");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [recoveryCode, setRecoveryCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [notice, setNotice] = useState("");
  const register = useServerFn(registerUsernameAccount);
  const signIn = useServerFn(signInWithUsername);
  const recover = useServerFn(recoverUsernameAccount);

  function changeMode(nextMode: AuthMode): void {
    setErrorMessage("");
    setNotice("");
    setPassword("");
    setConfirmPassword("");
    setRecoveryCode("");
    setMode(nextMode);
  }

  async function submit(event: SyntheticEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setErrorMessage("");
    setNotice("");
    setBusy(true);
    try {
      if (mode === "sign-up") {
        const account = await register({
          data: { username, password, confirmPassword },
        });
        await completeSignIn(account.accessToken, account.refreshToken);
        onRecoveryCode(account.recoveryCode);
        setNotice("Your account is ready. Save the recovery code before continuing.");
      } else if (mode === "recover") {
        const account = await recover({
          data: { username, recoveryCode, password, confirmPassword },
        });
        await completeSignIn(account.accessToken, account.refreshToken);
        setNotice("Your password has been updated.");
      } else {
        const account = await signIn({ data: { username, password } });
        await completeSignIn(account.accessToken, account.refreshToken);
      }
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "We couldn’t complete that request.");
    } finally {
      setBusy(false);
    }
  }

  const isRecovery = mode === "recover";
  const isSignUp = mode === "sign-up";
  const title = isRecovery
    ? "Recover your account"
    : isSignUp
      ? "Create your account"
      : "Welcome back";

  return (
    <section className="content-page chat-auth-page" aria-labelledby="chat-auth-title">
      <div className="chat-auth-content">
        <p className="eyebrow">PRIVATE BY DESIGN</p>
        <h1 id="chat-auth-title">{title}</h1>
        <p className="screen-subtitle">
          {isRecovery
            ? "Use your username and saved recovery code to set a new password."
            : isSignUp
              ? "Choose a username and password. No email, phone, or Google account is needed."
              : "Sign in to keep your conversations and preferences with you."}
        </p>

        <form className="chat-auth-form" onSubmit={(event) => void submit(event)}>
          {isSignUp ? (
            <UsernameField
              id="chat-auth-username"
              label="Username"
              value={username}
              disabled={busy}
              onChange={setUsername}
            />
          ) : (
            <div className="identity-auth-field">
              <label htmlFor="chat-auth-username">Username</label>
              <Input
                id="chat-auth-username"
                type="text"
                autoComplete="username"
                value={username}
                disabled={busy}
                onChange={(event) => {
                  setUsername(event.currentTarget.value);
                }}
                placeholder="Your username"
                required
              />
            </div>
          )}

          {isRecovery ? (
            <div className="identity-auth-field">
              <label htmlFor="chat-auth-recovery-code">Recovery code</label>
              <Input
                id="chat-auth-recovery-code"
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                value={recoveryCode}
                disabled={busy}
                onChange={(event) => {
                  setRecoveryCode(event.currentTarget.value);
                }}
                placeholder="32-character code"
                required
              />
            </div>
          ) : null}

          <div className="identity-auth-field">
            <label htmlFor="chat-auth-password">{isRecovery ? "New password" : "Password"}</label>
            <Input
              id="chat-auth-password"
              type="password"
              autoComplete={isSignUp || isRecovery ? "new-password" : "current-password"}
              minLength={isSignUp || isRecovery ? MINIMUM_PASSWORD_LENGTH : 1}
              maxLength={128}
              value={password}
              disabled={busy}
              onChange={(event) => {
                setPassword(event.currentTarget.value);
              }}
              required
            />
          </div>

          {isSignUp || isRecovery ? (
            <div className="identity-auth-field">
              <label htmlFor="chat-auth-confirm-password">Confirm password</label>
              <Input
                id="chat-auth-confirm-password"
                type="password"
                autoComplete="new-password"
                minLength={MINIMUM_PASSWORD_LENGTH}
                maxLength={128}
                value={confirmPassword}
                disabled={busy}
                onChange={(event) => {
                  setConfirmPassword(event.currentTarget.value);
                }}
                required
              />
            </div>
          ) : null}

          <Button variant="brand" type="submit" className="chat-auth-submit" disabled={busy}>
            {busy ? (
              <ChatiamuMark animated onDarkSurface className="auth-loading-mark" />
            ) : isRecovery ? (
              <KeyRound aria-hidden="true" />
            ) : isSignUp ? (
              <UserRoundPlus aria-hidden="true" />
            ) : (
              <LockKeyhole aria-hidden="true" />
            )}
            {isRecovery ? "Reset password" : isSignUp ? "Create account" : "Sign in"}
          </Button>
        </form>

        {mode === "sign-in" ? (
          <Button
            variant="link"
            className="chat-auth-recovery-link"
            disabled={busy}
            onClick={() => {
              changeMode("recover");
            }}
          >
            Forgot your password?
          </Button>
        ) : null}

        <p className="chat-auth-switch">
          {isRecovery ? "Remember your password?" : isSignUp ? "Already have an account?" : "New to CHATIAMU?"}
          <Button
            variant="link"
            type="button"
            disabled={busy}
            onClick={() => {
              changeMode(isRecovery ? "sign-in" : isSignUp ? "sign-in" : "sign-up");
            }}
          >
            {isRecovery ? "Back to sign in" : isSignUp ? "Sign in" : "Create an account"}
            {isRecovery ? <ArrowLeft aria-hidden="true" /> : <ArrowRight aria-hidden="true" />}
          </Button>
        </p>

        {isRecovery ? (
          <p className="identity-recovery-note">
            No recovery code? Without a password or saved code, account access may be permanently lost.
          </p>
        ) : null}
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