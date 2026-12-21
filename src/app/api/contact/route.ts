import { NextResponse, type NextRequest } from "next/server";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { checkFixedWindowRateLimit } from "@/lib/security/rateLimit";
import { FEATURES, SITE } from "@/lib/site/site";

/**
 * Biblevangel's contact form (/contact). Checks the Turnstile token, then
 * sends the message through Cloudflare Email Sending (binding EMAIL) to the
 * address in the secret CONTACT_TO_EMAIL, which must be a verified Email
 * Routing destination. Reply-To is the visitor, so answering from that
 * inbox goes straight to them. The site never shows the address.
 *
 * Needs (Biblevangel Worker): binding `EMAIL`, secrets TURNSTILE_SECRET_KEY
 * and CONTACT_TO_EMAIL, and biblevangel.org onboarded in Email Sending.
 */

const MAX = { name: 100, email: 200, message: 5000 } as const;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
// Cloudflare's always-pass test secret, for local development only.
const TEST_TURNSTILE_SECRET = "1x0000000000000000000000000000000AA";

interface SendEmail {
  send(message: {
    from: string | { email: string; name: string };
    to: string;
    replyTo?: string | { email: string; name: string };
    subject: string;
    text: string;
  }): Promise<{ messageId: string }>;
}

function clientIp(request: NextRequest): string {
  return request.headers.get("cf-connecting-ip")?.trim() || request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
}

async function verifyTurnstile(token: string, secret: string, ip: string): Promise<boolean> {
  const form = new FormData();
  form.append("secret", secret);
  form.append("response", token);
  if (ip !== "unknown") form.append("remoteip", ip);
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body: form });
    const data = (await res.json()) as { success?: boolean; hostname?: string };
    return data.success === true;
  } catch {
    return false;
  }
}

const fail = (error: string, status: number) => NextResponse.json({ ok: false, error }, { status });

export async function POST(request: NextRequest) {
  if (!FEATURES.contactForm) return fail("not_found", 404);

  // Five messages per visitor per hour is plenty for a real person.
  const ip = clientIp(request);
  if (!checkFixedWindowRateLimit(`contact:${ip}`, 5, 60 * 60 * 1000).allowed) return fail("rate_limited", 429);

  let body: { name?: unknown; email?: unknown; message?: unknown; token?: unknown; language?: unknown };
  try {
    body = await request.json();
  } catch {
    return fail("invalid", 400);
  }
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";
  const token = typeof body.token === "string" ? body.token : "";
  const language = typeof body.language === "string" ? body.language.slice(0, 5) : "en";
  if (!name || name.length > MAX.name || !EMAIL_RE.test(email) || email.length > MAX.email || !message || message.length > MAX.message) {
    return fail("invalid", 400);
  }
  if (!token) return fail("captcha", 400);

  const { env } = await getCloudflareContext({ async: true });
  const vars = env as unknown as { EMAIL?: SendEmail; TURNSTILE_SECRET_KEY?: string; CONTACT_TO_EMAIL?: string };
  const secret = vars.TURNSTILE_SECRET_KEY || (process.env.NODE_ENV !== "production" ? TEST_TURNSTILE_SECRET : "");
  if (!secret || !(await verifyTurnstile(token, secret, ip))) return fail("captcha", 400);

  if (!vars.EMAIL || !vars.CONTACT_TO_EMAIL) {
    console.error("Contact form: EMAIL binding or CONTACT_TO_EMAIL secret missing");
    return fail("unavailable", 503);
  }

  // The visitor's name goes in the subject and the Reply-To display name:
  // strip line breaks so it can't add headers.
  const safeName = name.replace(/[\r\n]+/g, " ");
  try {
    await vars.EMAIL.send({
      from: { email: `contact@${SITE.host}`, name: `${SITE.name} contact form` },
      to: vars.CONTACT_TO_EMAIL,
      replyTo: { email, name: safeName },
      subject: `${SITE.name}: message from ${safeName}`,
      text: `${message}\n\n— ${safeName} <${email}>\nLanguage: ${language}\nSent from ${SITE.url}/contact`,
    });
  } catch (err) {
    console.error("Contact form send failed:", (err as { code?: string }).code ?? err);
    return fail("send_failed", 502);
  }
  return NextResponse.json({ ok: true });
}
