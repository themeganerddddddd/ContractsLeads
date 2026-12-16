import "server-only";

type Message = {
  to: string;
  from: string;
  reply_to?: string;
  subject: string;
  text: string;
  html?: string;
};

export async function sendResend(message: Message, apiKey: string): Promise<boolean> {
  const sent = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({ ...message, to: [message.to] }),
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });
  return sent.ok;
}
