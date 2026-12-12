import { useEffect, useState } from "react";
import type { FormEvent } from "react";
import { LoaderCircle, LockKeyhole, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import {
  encodeReturnPath,
  isLikelyEmail,
  linkErrorFromUrl,
  RETURN_PATH_KEY,
  sendLinkErrorMessage,
  signInRedirectUrl,
} from "@/lib/adviser-auth";

type AdviserUser = { signedIn: boolean; email: string | null };

export function useSupabaseUser(): AdviserUser {
  const [user, setUser] = useState<AdviserUser>({ signedIn: false, email: null });
  useEffect(() => {
    let active = true;
    let unsubscribe: (() => void) | undefined;
    const apply = (session: { user?: { email?: string | null } } | null) => {
      if (active) setUser({ signedIn: Boolean(session), email: session?.user?.email ?? null });
    };
    try {
      void supabase.auth
        .getSession()
        .then(({ data }) => apply(data.session))
        .catch(() => apply(null));
      const { data } = supabase.auth.onAuthStateChange((_event, session) => apply(session));
      unsubscribe = () => data.subscription.unsubscribe();
    } catch {
      apply(null);
    }
    return () => {
      active = false;
      unsubscribe?.();
    };
  }, []);
  return user;
}

export function AdviserSignIn() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState("");

  useEffect(() => {
    setError(linkErrorFromUrl(window.location.href) ?? "");
  }, []);

  const send = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const address = email.trim();
    if (!isLikelyEmail(address)) {
      setError("Enter a valid email address.");
      return;
    }
    setStatus("sending");
    setError("");
    try {
      const returnPath = encodeReturnPath(window.location.href, Date.now());
      if (returnPath) window.localStorage.setItem(RETURN_PATH_KEY, returnPath);
    } catch {
      // The link still signs the reader in when storage is unavailable.
    }
    try {
      const { error: sendError } = await supabase.auth.signInWithOtp({
        email: address,
        options: { emailRedirectTo: signInRedirectUrl(window.location.href) },
      });
      if (sendError) throw sendError;
      setStatus("sent");
    } catch (caught) {
      const httpStatus =
        typeof caught === "object" && caught !== null && "status" in caught
          ? Number((caught as { status?: unknown }).status)
          : undefined;
      setError(sendLinkErrorMessage(httpStatus));
      setStatus("idle");
    }
  };

  return (
    <div className="grid gap-4">
      <p className="m-0 flex items-start gap-2 rounded-md border border-[var(--line)] bg-info-fill p-3 text-[var(--ink)]">
        <LockKeyhole className="mt-0.5 size-4 shrink-0 text-info" aria-hidden="true" />
        <span>
          <strong>Sign-in required.</strong> The AI workload adviser is available to signed-in users
          only. Enter your email and we&apos;ll send a one-time sign-in link, no password needed.
          Your reading lists stay on this device.
        </span>
      </p>
      {status === "sent" ? (
        <p
          className="m-0 rounded-md border border-[var(--line)] p-3 text-[var(--ink)]"
          role="status"
        >
          Check <strong>{email.trim()}</strong> for a sign-in link. Open it on this device to come
          back here signed in.
        </p>
      ) : (
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => void send(event)}
          noValidate
        >
          <label className="grid min-w-0 flex-[1_1_16rem] gap-2 font-semibold text-[var(--ink)]">
            Email address
            <input
              type="email"
              className="min-h-11 rounded-md px-3 font-normal"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              inputMode="email"
              required
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? "adviser-sign-in-error" : undefined}
            />
          </label>
          <Button type="submit" className="min-h-11" disabled={status === "sending"}>
            {status === "sending" ? (
              <LoaderCircle className="animate-spin" aria-hidden="true" />
            ) : (
              <Mail aria-hidden="true" />
            )}{" "}
            {status === "sending" ? "Sending link" : "Email me a sign-in link"}
          </Button>
        </form>
      )}
      {error && (
        <p
          id="adviser-sign-in-error"
          className="m-0 rounded-md border border-[var(--line)] p-3 text-[var(--red)]"
          role="alert"
        >
          {error}
        </p>
      )}
    </div>
  );
}
