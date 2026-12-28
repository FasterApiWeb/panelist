function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

const EMAIL_FROM_PATTERN =
  /^(?:[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+|[^<>]+<[^\s<>@]+@[^\s<>@]+\.[^\s<>@]+>)$/;

export async function sendMagicLinkEmail(email: string, url: string) {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    if (process.env.NODE_ENV === "development" && !process.env.VERCEL) {
      console.info(`[auth] Magic link for ${email}: ${url}`);
      return;
    }
    throw new Error("RESEND_API_KEY is not set");
  }

  const from = process.env.EMAIL_FROM?.trim();
  if (!from) {
    throw new Error(
      "EMAIL_FROM is not set; set it to a sender on a Resend-verified domain",
    );
  }
  if (!EMAIL_FROM_PATTERN.test(from)) {
    throw new Error(
      "EMAIL_FROM is not a valid sender address; use name@verified-domain or Name <name@verified-domain>",
    );
  }

  const link = escapeHtml(url);
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from,
      to: email,
      subject: "Your Panelist sign-in link",
      text: `Sign in to Panelist: ${url}\n\nThis link expires in 15 minutes. If you didn't ask for it, ignore this email.`,
      html: `<p><a href="${link}">Sign in to Panelist</a></p><p>This link expires in 15 minutes. If you didn't ask for it, ignore this email.</p>`,
    }),
  });
  if (!response.ok) {
    const detail = await response.text();
    console.error(
      `[auth] Resend rejected magic-link email (${response.status}): ${detail}`,
    );
    throw new Error(`Resend rejected the email (${response.status}): ${detail}`);
  }
}
