function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export async function sendMagicLinkEmail(email: string, url: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "development" && !process.env.VERCEL) {
      console.info(`[auth] Magic link for ${email}: ${url}`);
      return;
    }
    throw new Error("RESEND_API_KEY is not set");
  }

  const link = escapeHtml(url);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM,
      to: email,
      subject: "Your Panelist sign-in link",
      text: `Sign in to Panelist: ${url}\n\nThis link expires in 15 minutes. If you didn't ask for it, ignore this email.`,
      html: `<p><a href="${link}">Sign in to Panelist</a></p><p>This link expires in 15 minutes. If you didn't ask for it, ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    throw new Error(`Resend rejected the email (${response.status}): ${await response.text()}`);
  }
}
