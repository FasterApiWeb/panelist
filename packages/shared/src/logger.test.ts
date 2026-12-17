import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LOG_LEVELS,
  LOG_OUTCOMES,
  SENSITIVE_REDACT_KEYS,
  SENSITIVE_TELEMETRY_KEYS,
  createLogger,
  isSensitiveKey,
  logger,
  redactTelemetryObject,
} from "./index";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("isSensitiveKey", () => {
  it("matches sensitive keys case-insensitively across formats", () => {
    const sensitive = [
      "password",
      "userPassword",
      "hashed_password",
      "secret",
      "betterAuthSecret",
      "BETTER_AUTH_SECRET",
      "token",
      "accessToken",
      "refresh_token",
      "idToken",
      "authorization",
      "Authorization",
      "cookie",
      "set-cookie",
      "email",
      "userEmail",
      "contact_email",
      "phone",
      "qrCode",
      "qr_code",
      "QR_CODE",
      "dob",
      "userDob",
      "user_dob",
      "DATABASE_URL",
      "DATABASE_URL_UNPOOLED",
      "apiKey",
      "api_key",
      "RESEND_API_KEY",
      "UPSTASH_REDIS_REST_TOKEN",
    ];
    for (const key of sensitive) {
      expect(isSensitiveKey(key), `Expected ${key} to be sensitive`).toBe(true);
    }
  });

  it("does not redact benign telemetry keys", () => {
    const safe = [
      "eventId",
      "actorId",
      "userId",
      "requestId",
      "traceId",
      "spanId",
      "action",
      "outcome",
      "durationMs",
      "errorCode",
      "adobeId",
      "status",
    ];
    for (const key of safe) {
      expect(isSensitiveKey(key), `Expected ${key} to be safe`).toBe(false);
    }
  });
});

describe("redactTelemetryObject", () => {
  it("deeply redacts secrets, PII, qrCodes, dob, and tokens", () => {
    const redacted = redactTelemetryObject({
      eventId: "evt-1",
      user: {
        id: "usr-1",
        email: "alice@example.com",
        dob: "1998-04-12",
        profile: {
          phone: "+1-555-0100",
          adobeHandle: "alice",
        },
      },
      ticket: {
        qrCode: "PNL-SECRET-QR-123",
        qr_code: "PNL-SECRET-QR-456",
      },
      headers: {
        authorization: "Bearer secret-jwt",
        cookie: "session=abc",
      },
      env: {
        DATABASE_URL: "postgres://user:pass@host:5432/db",
        apiKey: "re_123",
        api_key: "re_456",
        refreshToken: "rt_789",
        clientSecret: "sec_000",
        password: "hunter2",
      },
    }) as Record<string, unknown>;

    expect(redacted.eventId).toBe("evt-1");
    expect(redacted.user).toEqual({
      id: "usr-1",
      email: "[REDACTED]",
      dob: "[REDACTED]",
      profile: {
        phone: "[REDACTED]",
        adobeHandle: "alice",
      },
    });
    expect(redacted.ticket).toEqual({
      qrCode: "[REDACTED]",
      qr_code: "[REDACTED]",
    });
    expect(redacted.headers).toEqual({
      authorization: "[REDACTED]",
      cookie: "[REDACTED]",
    });
    expect(redacted.env).toEqual({
      DATABASE_URL: "[REDACTED]",
      apiKey: "[REDACTED]",
      api_key: "[REDACTED]",
      refreshToken: "[REDACTED]",
      clientSecret: "[REDACTED]",
      password: "[REDACTED]",
    });
  });

  it("caps recursion depth and handles circular references", () => {
    const deep = { a: { b: { c: { d: { e: { f: "too-deep" } } } } } };
    const redactedDeep = redactTelemetryObject(deep) as {
      a: { b: { c: { d: { e: unknown } } } };
    };
    expect(redactedDeep.a.b.c.d.e).toEqual({ f: "[TRUNCATED]" });

    const circular: Record<string, unknown> = { ok: true };
    circular.self = circular;
    const redactedCircular = redactTelemetryObject(circular) as Record<
      string,
      unknown
    >;
    expect(redactedCircular.ok).toBe(true);
    expect(redactedCircular.self).toBe("[Circular]");
  });

  it("extracts Error name and sanitized message without leaking connection strings or env vars", () => {
    const err = new Error(
      "Failed connecting to postgresql://admin:supersecret@ep-123.neon.tech/panelist?sslmode=require with RESEND_API_KEY=re_secret_123 and Bearer abc.def.ghi",
    );
    const redacted = redactTelemetryObject(err) as Record<string, unknown>;

    expect(redacted.name).toBe("Error");
    expect("stack" in redacted).toBe(false);
    const message = String(redacted.message);
    expect(message).not.toContain("supersecret");
    expect(message).not.toContain("re_secret_123");
    expect(message).not.toContain("abc.def.ghi");
    expect(message).toContain("[REDACTED_URL]");
    expect(message).toContain("RESEND_API_KEY=[REDACTED]");
    expect(message).toContain("Bearer [REDACTED]");
  });
});

describe("createLogger and logger", () => {
  it("exports contract constants", () => {
    expect(LOG_LEVELS).toEqual(["debug", "info", "warn", "error"]);
    expect(LOG_OUTCOMES).toEqual([
      "success",
      "denied",
      "validation_error",
      "rate_limited",
      "not_found",
      "error",
    ]);
    expect(SENSITIVE_REDACT_KEYS).toBe(SENSITIVE_TELEMETRY_KEYS);
  });

  it("emits valid single-line JSON entries with redacted metadata", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const reqLogger = createLogger({
      requestId: "req-123",
      userId: "usr-456",
      eventId: "evt-789",
    });

    reqLogger.info({
      action: "ticket.issued",
      outcome: "success",
      durationMs: 14,
      metadata: {
        email: "winner@example.com",
        qrCode: "PNL-ABCD",
        ticketCount: 1,
      },
    });

    logger.warn("rate_limit.exceeded", {
      outcome: "rate_limited",
      requestId: "req-999",
    });

    reqLogger.error({
      action: "db.query",
      errorCode: "DB_CONN_ERR",
      metadata: {
        err: new Error("postgres://user:pw@localhost:5432/db failed"),
      },
    });

    const infoLine = String(infoSpy.mock.calls[0]?.[0]);
    const warnLine = String(warnSpy.mock.calls[0]?.[0]);
    const errorLine = String(errorSpy.mock.calls[0]?.[0]);

    for (const line of [infoLine, warnLine, errorLine]) {
      expect(line).not.toContain("\n");
      expect(() => JSON.parse(line)).not.toThrow();
    }

    const infoParsed = JSON.parse(infoLine);
    expect(infoParsed.level).toBe("info");
    expect(infoParsed.service).toBe("panelist-web");
    expect(infoParsed.action).toBe("ticket.issued");
    expect(infoParsed.outcome).toBe("success");
    expect(infoParsed.requestId).toBe("req-123");
    expect(infoParsed.actorId).toBe("usr-456");
    expect(infoParsed.eventId).toBe("evt-789");
    expect(infoParsed.durationMs).toBe(14);
    expect(infoParsed.metadata).toEqual({
      email: "[REDACTED]",
      qrCode: "[REDACTED]",
      ticketCount: 1,
    });

    const warnParsed = JSON.parse(warnLine);
    expect(warnParsed.level).toBe("warn");
    expect(warnParsed.outcome).toBe("rate_limited");
    expect(warnParsed.action).toBe("rate_limit.exceeded");

    const errorParsed = JSON.parse(errorLine);
    expect(errorParsed.level).toBe("error");
    expect(errorParsed.outcome).toBe("error");
    expect(errorParsed.errorCode).toBe("DB_CONN_ERR");
    expect(String(errorParsed.metadata.err.message)).not.toContain("pw");
  });

  it("supports child loggers merging default context", () => {
    const infoSpy = vi.spyOn(console, "info").mockImplementation(() => {});
    const base = createLogger({
      requestId: "req-1",
      metadata: { email: "hidden@example.com", serviceTier: "free" },
    });
    const child = base.child({
      actorId: "act-2",
      metadata: { route: "/api/events" },
    });

    child.info("events.list");
    const parsed = JSON.parse(String(infoSpy.mock.calls[0]?.[0]));
    expect(parsed.requestId).toBe("req-1");
    expect(parsed.actorId).toBe("act-2");
    expect(parsed.action).toBe("events.list");
    expect(parsed.metadata).toEqual({
      email: "[REDACTED]",
      serviceTier: "free",
      route: "/api/events",
    });
  });
});
