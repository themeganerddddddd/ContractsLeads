import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";
import { cookies } from "next/headers";

import { authProviderAvailability, emailAuthEnabled, publicAppUrl } from "@/lib/config";
import { authAdapter } from "@/lib/auth-adapter";
import { confirmGoogle } from "@/lib/auth-account-security";
import { sendAuthMail } from "@/lib/auth-mail";
import { googleIntentCookie, sessionCookie, SESSION_MAX_AGE } from "@/lib/auth-session";

const configured = authProviderAvailability();

const providers = [];
if (configured.google) {
  providers.push(
    Google({
      clientId: process.env.AUTH_GOOGLE_ID!,
      clientSecret: process.env.AUTH_GOOGLE_SECRET!,
    }),
  );
}
if (configured.github) {
  providers.push(
    GitHub({
      clientId: process.env.AUTH_GITHUB_ID!,
      clientSecret: process.env.AUTH_GITHUB_SECRET!,
    }),
  );
}

const databaseSessions = Boolean(providers.length || emailAuthEnabled());

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: databaseSessions ? authAdapter : undefined,
  providers,
  pages: { signIn: "/sign-in" },
  session: { strategy: databaseSessions ? "database" : "jwt", maxAge: SESSION_MAX_AGE },
  secret:
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV === "development"
      ? "development-only-not-a-production-secret"
      : undefined),
  trustHost: true,
  logger: {
    error(error) {
      // OAuth library errors can carry request and provider response details.
      console.error("FirmQuarry Auth.js error", error.name);
    },
  },
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!user.email || !account) return false;
      if (account.provider === "google" && profile?.email_verified !== true) return false;
      // Auth.js links an unrecognized provider to an active session by default.
      // Require a verified, session-bound request before an existing user can link.
      const browserCookies = await cookies();
      const sessionName = sessionCookie().name;
      const sessionCookies = browserCookies.getAll().filter(({ name }) => name.startsWith(sessionName));
      // Database session tokens always fit in one cookie. Refuse alternate shapes
      // so Auth.js and the linking check cannot resolve different sessions.
      if (sessionCookies.length > 1 || sessionCookies.some(({ name }) => name !== sessionName)) return false;
      const session = sessionCookies[0]?.value;
      const active = session ? await authAdapter.getSessionAndUser!(session) : null;
      if (active && session) {
        const intentCookie = googleIntentCookie();
        const intent = browserCookies.get(intentCookie.name)?.value;
        if (emailAuthEnabled() && account.provider === "google" && intent) {
          browserCookies.set(intentCookie.name, "", { ...intentCookie.options, maxAge: 0 });
          const provedEmail = typeof profile?.email === "string" ? profile.email : "";
          const confirmation = await confirmGoogle(
            { id: active.user.id, email: active.user.email, session },
            intent,
            { email: provedEmail, verified: true, providerAccountId: account.providerAccountId },
          );
          if (!confirmation) return "/account?security=invalid";
          if (confirmation.kind === "linked") {
            sendAuthMail("google_linked", confirmation.email);
            return "/account?security=google-linked";
          }
          sendAuthMail(confirmation.kind, confirmation.email, confirmation.token);
          return "/account?security=check-email";
        }
        const known = await authAdapter.getUserByAccount!(account);
        if (known?.id !== active.user.id) return false;
      }
      if (account.provider === "google") return true;
      if (account.provider !== "github" || !account.access_token) return false;
      const response = await fetch("https://api.github.com/user/emails", {
        headers: { Authorization: `Bearer ${account.access_token}`, Accept: "application/vnd.github+json" },
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      if (!response.ok) return false;
      const emails: { email: string; verified: boolean }[] = await response.json();
      return emails.some(({ email, verified }) => verified && email === user.email);
    },
    session({ session, user }) {
      if (!user) return session;
      return {
        expires: new Date(session.expires).toISOString(),
        user: { id: user.id, name: user.name, email: user.email },
      };
    },
    redirect({ url }) {
      const appOrigin = publicAppUrl();
      try {
        const destination = new URL(url, appOrigin);
        return destination.origin === appOrigin ? destination.href : appOrigin;
      } catch {
        return appOrigin;
      }
    },
  },
});
