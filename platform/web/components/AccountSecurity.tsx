import { EmailAuthForm } from "@/components/EmailAuthForm";

const messages: Record<string, string> = {
  invalid: "We couldn’t verify this change. Start again from your account.",
  "google-linked": "Google sign-in is connected to your existing account.",
  "check-email": "Check your email to confirm the change in this browser.",
  "password-added": "You can now sign in with your FirmQuarry email and password.",
};

export function AccountSecurity({ password, google, googleAvailable, status }: {
  password: boolean;
  google: boolean;
  googleAvailable: boolean;
  status?: string;
}) {
  const message = status && Object.hasOwn(messages, status) ? messages[status] : null;
  return <section className="account-card account-security" aria-labelledby="account-security-title">
    <h2 id="account-security-title">Sign-in and security</h2>
    {message ? <p role="status">{message}</p> : null}
    {password ? <details><summary>Change password</summary><EmailAuthForm mode="change" /></details> : null}
    {password && !google && googleAvailable ? <details>
      <summary>Connect Google sign-in</summary>
      <p>Confirm your FirmQuarry password, then choose the Google account with the same verified email address.</p>
      <EmailAuthForm mode="link-google" />
    </details> : null}
    {google ? <p>Google sign-in is connected.</p> : null}
    {!password && google && googleAvailable ? <details>
      <summary>Add an email password</summary>
      <p>Confirm your connected Google account, then follow the link in your email.</p>
      <EmailAuthForm mode="google-reauth" />
    </details> : null}
    {password || (google && googleAvailable) ? <details>
      <summary>Delete account</summary>
      <p>Confirm your identity to request a deletion link. If you have billing records, contact support to resolve your subscription and complete the request.</p>
      <EmailAuthForm mode={password ? "request-delete" : "google-delete"} />
    </details> : <p>Contact <a href="mailto:support@firmquarry.com">FirmQuarry support</a> to manage account deletion.</p>}
  </section>;
}
