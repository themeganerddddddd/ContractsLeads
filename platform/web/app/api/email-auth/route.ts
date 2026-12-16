import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { changePassword, finishAccountConfirmation, startAccountConfirmation } from "@/lib/auth-account-security";
import {
  passwordSignIn, redeemSignInLink, register, requestSignInLink, verifyRegistration,
} from "@/lib/auth-email-store";
import { sendAuthMail } from "@/lib/auth-mail";
import { safeAuthNext } from "@/lib/auth-navigation";
import { emailInput, newPasswordInput, passwordInput } from "@/lib/auth-password";
import { rateLimit } from "@/lib/auth-rate-limit";
import { googleIntentCookie, GOOGLE_INTENT_MAX_AGE, sessionCookie } from "@/lib/auth-session";
import { authProviderAvailability, emailAuthEnabled, magicLinkEnabled, publicAppUrl, validateRuntimeConfig } from "@/lib/config";

export const runtime = "nodejs";
const token = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
const noCache = { "Cache-Control": "private, no-store" };
const badLogin = "The email or password was incorrect, or the email address still needs verification.";
const invalidLink = "This link is invalid or expired. Request a new link and try again.";
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("register"), email: emailInput, name: z.string().trim().min(1).max(100), password: newPasswordInput }),
  z.object({ action: z.literal("login"), email: emailInput, password: passwordInput, next: z.string().max(1024).optional() }),
  z.object({ action: z.enum(["request-reset", "request-magic"]), email: emailInput }),
  z.object({ action: z.literal("verify"), token, password: passwordInput }),
  z.object({ action: z.literal("reset"), token, password: newPasswordInput }),
  z.object({ action: z.literal("magic"), token }),
  z.object({ action: z.literal("change"), currentPassword: passwordInput, password: newPasswordInput }),
  z.object({ action: z.enum(["link-google", "google-reauth", "google-delete", "request-delete"]), currentPassword: passwordInput.optional() }),
  z.object({ action: z.literal("add-password"), token, password: newPasswordInput }),
  z.object({ action: z.literal("delete"), token, confirmation: z.literal("DELETE") }),
]);

function result(data: Record<string, string>, status = 200, extraHeaders?: Record<string, string>) {
  return NextResponse.json(data, { status, headers: { ...noCache, ...extraHeaders } });
}

function setSession(response: NextResponse, value: string, expires: Date) {
  const cookie = sessionCookie();
  response.cookies.set(cookie.name, value, { ...cookie.options, expires });
  return response;
}

function expiredSession(response: NextResponse) {
  const cookie = sessionCookie();
  response.cookies.set(cookie.name, "", { ...cookie.options, maxAge: 0 });
  return response;
}

async function readBody(request: Request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > 4096) {
        await reader.cancel();
        return null;
      }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  } catch {
    return null;
  } finally {
    reader.releaseLock();
  }
}

export async function POST(request: NextRequest) {
  if (!emailAuthEnabled()) return result({ error: "Email authentication is unavailable." }, 404);
  if (request.headers.get("origin") !== publicAppUrl()) return result({ error: "Invalid request origin." }, 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return result({ error: "Expected a JSON request." }, 415);
  }
  const parsed = schema.safeParse(await readBody(request));
  if (!parsed.success) return result({ error: "Check the fields and try again. New passwords need at least 15 characters." }, 400);
  const input = parsed.data;
  const { action } = input;
  const previousSession = request.cookies.get(sessionCookie().name)?.value;
  try {
    validateRuntimeConfig();
    if ((action === "request-magic" || action === "magic") && !magicLinkEnabled()) {
      return result({ error: "Email sign-in links are unavailable." }, 404);
    }
    if ("email" in input || "token" in input && (input.action === "verify" || input.action === "magic" || input.action === "reset")) {
      const address = "email" in input ? input.email : undefined;
      const ipLimit = action === "login" ? 60 : 24;
      const emailLimit = action === "login" ? 10 : 4;
      if (!await rateLimit(request, action, address, ipLimit, emailLimit)) {
        return result({ error: "Too many requests. Try again in a few minutes." }, 429, { "Retry-After": "900" });
      }
    }
    switch (input.action) {
      case "register": {
        const code = await register(input.email, input.name, input.password);
        if (code) sendAuthMail("verify", input.email, code);
        return result({ message: "If this address can be registered, we’ll email a verification link. If you already have an account, sign in using your existing method." }, 202);
      }
      case "login": {
        const session = await passwordSignIn(input.email, input.password, previousSession);
        if (!session) return result({ error: badLogin }, 401);
        return setSession(result({ next: safeAuthNext(input.next) }), session.token, session.expires);
      }
      case "verify": {
        const session = await verifyRegistration(input.token, input.password, previousSession);
        if (!session) return result({ error: "The link expired, the password was incorrect, or this address already has an account. You can try again or sign in." }, 400);
        return setSession(result({ next: "/account" }), session.token, session.expires);
      }
      case "request-reset":
      case "request-magic": {
        const purpose = input.action === "request-reset" ? "reset" : "magic";
        const code = await requestSignInLink(purpose, input.email);
        if (code) sendAuthMail(purpose, input.email, code);
        return result({ message: "If this address has an eligible account, check its inbox for a link." }, 202);
      }
      case "reset":
      case "magic": {
        const redeemed = await redeemSignInLink(input.token, input.action, input.action === "reset" ? input.password : undefined, previousSession);
        if (!redeemed) return result({ error: invalidLink }, 400);
        if (redeemed.session) return setSession(result({ next: "/account" }), redeemed.session.token, redeemed.session.expires);
        sendAuthMail("password_changed", redeemed.email);
        // The reset revoked the owner's sessions. Preserve a different user's browser session.
        return result({ next: "/sign-in?password=reset" });
      }
    }
    const user = (await auth())?.user;
    if (!user?.id || !user.email || !previousSession) return result({ error: "Sign in to manage your account." }, 401);
    if (!await rateLimit(request, "account-security", user.id, 90, 12)) {
      return result({ error: "Too many requests. Try again in a few minutes." }, 429, { "Retry-After": "900" });
    }
    const viewer = { id: user.id, email: user.email, session: previousSession };
    if (input.action === "change") {
      const session = await changePassword(viewer, input.currentPassword, input.password);
      if (!session) return result({ error: "Your current password or session could not be verified." }, 400);
      sendAuthMail("password_changed", viewer.email);
      return setSession(result({ message: "Password updated. Your other sessions were signed out." }), session.token, session.expires);
    }
    if (input.action === "add-password" || input.action === "delete") {
      const purpose = input.action === "add-password" ? "add_password" : "delete";
      const outcome = await finishAccountConfirmation(viewer, purpose, input.token, input.action === "add-password" ? input.password : undefined);
      if (outcome === "billing") return result({ error: "Your account has billing records. Contact support@firmquarry.com to complete deletion and resolve any subscriptions." }, 409);
      if (outcome === "invalid") return result({ error: invalidLink }, 400);
      if (outcome === "deleted") {
        sendAuthMail("deleted", viewer.email);
        return expiredSession(result({ next: "/sign-in?account=deleted" }));
      }
      sendAuthMail("password_changed", viewer.email);
      return setSession(result({ next: "/account?security=password-added" }), outcome.token, outcome.expires);
    }

    const purpose = {
      "link-google": "google_link", "google-reauth": "google_reauth",
      "google-delete": "google_delete", "request-delete": "delete",
    } as const;
    if (input.action !== "request-delete" && !authProviderAvailability().google) {
      return result({ error: "Google sign-in is unavailable." }, 404);
    }
    const code = await startAccountConfirmation(viewer, purpose[input.action], input.currentPassword);
    if (!code) return result({ error: "Your sign-in method or session could not be verified." }, 400);
    if (input.action === "request-delete") {
      sendAuthMail("delete", viewer.email, code);
      return result({ message: "Check your email to confirm deletion in this browser." }, 202);
    }
    const cookie = googleIntentCookie();
    const response = result({ google: "confirm" });
    response.cookies.set(cookie.name, code, { ...cookie.options, maxAge: GOOGLE_INTENT_MAX_AGE });
    return response;
  } catch {
    console.error("FirmQuarry email authentication request failed", action);
    return result({ error: "Account services are temporarily unavailable. Please try again." }, 503);
  }
}
