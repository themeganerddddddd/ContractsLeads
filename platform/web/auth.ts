import NextAuth from "next-auth";
import Google from "next-auth/providers/google";
import GitHub from "next-auth/providers/github";

import { authProviderAvailability, publicAppUrl } from "@/lib/config";
import { authAdapter } from "@/lib/auth-adapter";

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

export const { handlers, auth, signIn, signOut } = NextAuth({
  adapter: providers.length ? authAdapter : undefined,
  providers,
  pages: { signIn: "/sign-in" },
  session: { strategy: providers.length ? "database" : "jwt" },
  secret:
    process.env.AUTH_SECRET ||
    (process.env.NODE_ENV === "development"
      ? "development-only-not-a-production-secret"
      : undefined),
  trustHost: true,
  callbacks: {
    async signIn({ user, account, profile }) {
      if (!user.email || !account) return false;
      if (account.provider === "google") return profile?.email_verified === true;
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
