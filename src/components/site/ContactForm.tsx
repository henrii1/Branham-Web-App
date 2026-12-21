"use client";

import { useEffect, useRef, useState } from "react";
import type { ContactCopy } from "@/lib/site/contact";
import { TURNSTILE_SITE_KEY } from "@/lib/site/site";

// Cloudflare's always-pass test key, used on localhost (the real key only
// works on biblevangel.org).
const TEST_SITE_KEY = "1x00000000000000000000AA";

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  reset(id?: string): void;
  remove(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

/** Loads Turnstile's script once, on the contact page only. */
function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  return new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>("script[data-turnstile]");
    const script = existing ?? document.createElement("script");
    script.addEventListener("load", () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile"))));
    script.addEventListener("error", () => reject(new Error("turnstile")));
    if (!existing) {
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
      script.async = true;
      script.dataset.turnstile = "1";
      document.head.appendChild(script);
    }
  });
}

type State = "idle" | "sending" | "sent";

export function ContactForm({ copy, language }: { copy: ContactCopy; language: string }) {
  const [state, setState] = useState<State>("idle");
  const [error, setError] = useState<string | null>(null);
  const [token, setToken] = useState("");
  const boxRef = useRef<HTMLDivElement>(null);
  const widgetRef = useRef<string | null>(null);

  useEffect(() => {
    if (state === "sent") return;
    let cancelled = false;
    loadTurnstile()
      .then((t) => {
        if (cancelled || !boxRef.current || widgetRef.current) return;
        const local = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
        widgetRef.current = t.render(boxRef.current, {
          sitekey: local ? TEST_SITE_KEY : TURNSTILE_SITE_KEY,
          language,
          callback: (tok: string) => setToken(tok),
          "expired-callback": () => setToken(""),
          "error-callback": () => setToken(""),
        });
      })
      .catch(() => setError(copy.errorCaptcha));
    return () => {
      cancelled = true;
      if (widgetRef.current && window.turnstile) window.turnstile.remove(widgetRef.current);
      widgetRef.current = null;
    };
  }, [state, language, copy.errorCaptcha]);

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    setError(null);
    if (!token) return setError(copy.errorCaptcha);
    setState("sending");
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: form.get("name"), email: form.get("email"), message: form.get("message"), token, language }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (res.ok && data.ok) return setState("sent");
      setError(data.error === "invalid" ? copy.errorInvalid : data.error === "captcha" ? copy.errorCaptcha : data.error === "rate_limited" ? copy.errorRate : copy.errorGeneric);
    } catch {
      setError(copy.errorGeneric);
    }
    // A Turnstile token works once: get a fresh one for the next try.
    setToken("");
    if (widgetRef.current) window.turnstile?.reset(widgetRef.current);
    setState("idle");
  }

  if (state === "sent") {
    return (
      <div role="status" className="flex flex-col items-start gap-3 rounded-2xl border border-[var(--series-line)] p-6">
        <h2 className="font-display text-[1.5rem] leading-tight text-foreground">{copy.sentTitle}</h2>
        <p className="text-[15.5px] text-zinc-600 dark:text-zinc-300">{copy.sentBody}</p>
        <button type="button" onClick={() => setState("idle")} className="text-sm font-medium text-[var(--home-meadow)] underline-offset-4 hover:underline dark:text-[var(--home-leaf)]">
          {copy.sendAnother}
        </button>
      </div>
    );
  }

  const field =
    "w-full rounded-xl border border-zinc-300 bg-[var(--surface-base)] px-3.5 py-2.5 text-[15.5px] text-foreground outline-none placeholder:text-zinc-400 focus:border-[var(--home-meadow)] focus:ring-2 focus:ring-[var(--ring-color)] dark:border-zinc-700 dark:focus:border-[var(--home-leaf)]";
  const label = "text-[14px] font-medium text-foreground";
  return (
    <form onSubmit={submit} className="flex flex-col gap-5" noValidate={false}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5">
          <span className={label}>{copy.name}</span>
          <input name="name" required maxLength={100} autoComplete="name" className={field} />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={label}>{copy.email}</span>
          <input name="email" type="email" required maxLength={200} autoComplete="email" className={field} aria-describedby="contact-email-note" />
          <span id="contact-email-note" className="text-[12.5px] text-zinc-500 dark:text-zinc-400">{copy.emailNote}</span>
        </label>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className={label}>{copy.message}</span>
        <textarea name="message" required maxLength={5000} rows={7} placeholder={copy.messagePlaceholder} className={`${field} resize-y`} />
      </label>
      <div ref={boxRef} className="min-h-[65px]" />
      {error && (
        <p role="alert" className="rounded-lg bg-red-50 px-3.5 py-2.5 text-sm text-red-700 dark:bg-red-900/20 dark:text-red-300">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={state === "sending"}
        className="flex h-12 w-fit items-center rounded-full bg-[var(--home-meadow)] px-6 text-[15.5px] font-medium text-white transition-colors hover:bg-[#265a39] disabled:opacity-60 dark:bg-[var(--home-leaf)] dark:text-[var(--home-night)]"
      >
        {state === "sending" ? copy.sending : copy.send}
      </button>
    </form>
  );
}
