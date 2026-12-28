import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { sendMagicLinkEmail } from "./email";

describe("sendMagicLinkEmail", () => {
  beforeEach(() => {
    vi.stubEnv("RESEND_API_KEY", "test-key");
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("VERCEL", "1");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("fails before calling Resend when EMAIL_FROM is missing", async () => {
    vi.stubEnv("EMAIL_FROM", "");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      sendMagicLinkEmail("user@example.com", "https://example.com/verify"),
    ).rejects.toThrow("EMAIL_FROM is not set");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("fails before calling Resend when EMAIL_FROM is malformed", async () => {
    vi.stubEnv("EMAIL_FROM", "Panelist <not-an-email>");
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      sendMagicLinkEmail("user@example.com", "https://example.com/verify"),
    ).rejects.toThrow("EMAIL_FROM is not a valid sender address");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sends from the configured verified sender", async () => {
    vi.stubEnv("EMAIL_FROM", "Panelist <login@panelist.example>");
    const fetchMock = vi.fn().mockResolvedValue({ ok: true });
    vi.stubGlobal("fetch", fetchMock);

    await sendMagicLinkEmail("user@example.com", "https://example.com/verify");

    expect(fetchMock).toHaveBeenCalledOnce();
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.from).toBe("Panelist <login@panelist.example>");
    expect(body.to).toBe("user@example.com");
  });

  it("logs and surfaces the Resend rejection detail", async () => {
    vi.stubEnv("EMAIL_FROM", "login@panelist.example");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () => "domain is not verified",
      }),
    );
    const error = vi.spyOn(console, "error").mockImplementation(() => {});

    await expect(
      sendMagicLinkEmail("user@example.com", "https://example.com/verify"),
    ).rejects.toThrow("Resend rejected the email (403): domain is not verified");
    expect(error).toHaveBeenCalledWith(
      expect.stringContaining("domain is not verified"),
    );
  });
});
