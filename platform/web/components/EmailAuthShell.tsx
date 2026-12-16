import Link from "next/link";
import type { ReactNode } from "react";

export function EmailAuthShell({ title, description, children }: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return <section className="auth-shell">
    <div className="auth-card">
      <Link className="auth-brand" href="/"><span className="brand-mark" aria-hidden="true">FQ</span>FirmQuarry</Link>
      <h1>{title}</h1>
      <p>{description}</p>
      {children}
      <Link className="text-action" href="/sign-in">Back to sign-in</Link>
    </div>
  </section>;
}
