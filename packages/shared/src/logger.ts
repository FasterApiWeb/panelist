/**
 * Structured JSON logger and telemetry redaction for Panelist (#25).
 *
 * Adheres to `contracts/melt.ts` with zero external runtime dependencies so it
 * is safe across Next.js server actions, API routes, Edge runtime, and browser bundles.
 */

export const LOG_LEVELS = ["debug", "info", "warn", "error"] as const;
export type LogLevel = (typeof LOG_LEVELS)[number];

export const LOG_OUTCOMES = [
  "success",
  "denied",
  "validation_error",
  "rate_limited",
  "not_found",
  "error",
] as const;
export type LogOutcome = (typeof LOG_OUTCOMES)[number];

export interface StructuredLogEntry {
  timestamp: string;
  level: LogLevel;
  service: "panelist-web";
  action: string;
  outcome: LogOutcome;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  actorId?: string;
  eventId?: string;
  durationMs?: number;
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

/**
 * Keys whose values MUST be redacted to `"[REDACTED]"` before emitting logs,
 * trace attributes, or audit snapshots.
 */
export const SENSITIVE_TELEMETRY_KEYS = [
  "password",
  "token",
  "secret",
  "authorization",
  "cookie",
  "set-cookie",
  "accesstoken",
  "refreshtoken",
  "idtoken",
  "qrcode",
  "qr_code",
  "email",
  "phone",
  "dob",
  "apikey",
  "api_key",
  "database_url",
  "database_url_unpooled",
  "better_auth_secret",
  "resend_api_key",
  "upstash_redis_rest_token",
] as const;

export const SENSITIVE_REDACT_KEYS = SENSITIVE_TELEMETRY_KEYS;

const MAX_REDACT_DEPTH = 5;

const SUBSTRING_SENSITIVE_TERMS = [
  "password",
  "passwd",
  "secret",
  "token",
  "authorization",
  "cookie",
  "qrcode",
  "email",
  "phone",
  "apikey",
  "databaseurl",
] as const;

export function isSensitiveKey(key: string): boolean {
  const compact = key.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (!compact) return false;

  if (SUBSTRING_SENSITIVE_TERMS.some((term) => compact.includes(term))) {
    return true;
  }

  // Match `dob` on token boundaries so benign substrings like `adobe` are preserved.
  if (
    compact === "dob" ||
    /(?:^|[^a-z0-9])dob(?:$|[^a-z0-9])/i.test(key) ||
    /[a-z0-9]Dob(?:$|[^a-z0-9])/.test(key)
  ) {
    return true;
  }

  return false;
}

const CONNECTION_STRING_PATTERN =
  /\b(?:postgres(?:ql)?|mysql|mongodb(?:\+srv)?|rediss?|amqps?):\/\/[^\s"'`<>()[\]{}]+/gi;
const URL_CREDENTIALS_PATTERN = /\b(https?:\/\/)[^@\s"'`<>]+@/gi;
const AUTH_SCHEME_PATTERN = /\b(Bearer|Basic)\s+[A-Za-z0-9\-._~+/]+=*/gi;
const ENV_ASSIGNMENT_PATTERN =
  /\b([A-Za-z0-9_]*(?:DATABASE_URL(?:_UNPOOLED)?|BETTER_AUTH_SECRET|RESEND_API_KEY|UPSTASH_REDIS_REST_TOKEN|API_KEY|SECRET|TOKEN|PASSWORD|AUTHORIZATION|COOKIE|QR_CODE)[A-Za-z0-9_]*)\s*([:=])\s*(?:"[^"]*"|'[^']*'|[^\s,;'"`]+)/gi;

function sanitizeErrorMessage(message: string): string {
  return message
    .replace(CONNECTION_STRING_PATTERN, "[REDACTED_URL]")
    .replace(URL_CREDENTIALS_PATTERN, "$1[REDACTED]@")
    .replace(AUTH_SCHEME_PATTERN, "$1 [REDACTED]")
    .replace(ENV_ASSIGNMENT_PATTERN, "$1$2[REDACTED]");
}

function redactError(
  error: Error,
  depth: number,
  seen: WeakSet<object>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {
    name: error.name || "Error",
    message: sanitizeErrorMessage(error.message || ""),
  };

  const errorRecord = error as unknown as Record<string, unknown>;
  if (
    typeof errorRecord.code === "string" ||
    typeof errorRecord.code === "number"
  ) {
    out.code = errorRecord.code;
  }

  if ("cause" in error && errorRecord.cause !== undefined) {
    out.cause = redactInner(errorRecord.cause, depth + 1, seen);
  }

  for (const [k, v] of Object.entries(errorRecord)) {
    if (
      k === "name" ||
      k === "message" ||
      k === "stack" ||
      k === "cause" ||
      k === "code"
    ) {
      continue;
    }
    out[k] = isSensitiveKey(k)
      ? "[REDACTED]"
      : redactInner(v, depth + 1, seen);
  }

  return out;
}

function redactInner(
  input: unknown,
  depth: number,
  seen: WeakSet<object>,
): unknown {
  if (depth > MAX_REDACT_DEPTH) return "[TRUNCATED]";
  if (input === null || input === undefined) return input;

  const valueType = typeof input;
  if (valueType === "bigint") return input.toString();
  if (valueType === "symbol") return input.toString();
  if (valueType === "function") return "[Function]";
  if (valueType !== "object") return input;

  const obj = input as object;
  if (seen.has(obj)) return "[Circular]";

  if (obj instanceof Date) {
    return Number.isNaN(obj.getTime()) ? "[Invalid Date]" : obj.toISOString();
  }
  if (obj instanceof RegExp) {
    return obj.toString();
  }

  seen.add(obj);
  try {
    if (obj instanceof Error) {
      return redactError(obj, depth, seen);
    }

    if (Array.isArray(obj)) {
      return obj.map((item) => redactInner(item, depth + 1, seen));
    }

    if (obj instanceof Set) {
      return Array.from(obj, (item) => redactInner(item, depth + 1, seen));
    }

    if (obj instanceof Map) {
      const mapOut: Record<string, unknown> = {};
      for (const [k, v] of obj.entries()) {
        const keyStr = String(k);
        mapOut[keyStr] = isSensitiveKey(keyStr)
          ? "[REDACTED]"
          : redactInner(v, depth + 1, seen);
      }
      return mapOut;
    }

    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj as Record<string, unknown>)) {
      out[k] = isSensitiveKey(k)
        ? "[REDACTED]"
        : redactInner(v, depth + 1, seen);
    }
    return out;
  } finally {
    seen.delete(obj);
  }
}

/**
 * Recursively redacts sensitive fields from metadata/audit snapshots so secrets
 * and PII never reach stdout logs or telemetry spans.
 */
export function redactTelemetryObject(
  input: unknown,
  depth: number = 0,
): unknown {
  return redactInner(input, depth, new WeakSet<object>());
}

export interface LogFields {
  service?: "panelist-web";
  action?: string;
  /** Optional alias for `action`. */
  event?: string;
  outcome?: LogOutcome;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  actorId?: string;
  /** Optional alias for `actorId`. */
  userId?: string;
  eventId?: string;
  durationMs?: number;
  errorCode?: string;
  metadata?: Record<string, unknown>;
}

export type LogContext = Omit<LogFields, "service">;

export interface Logger {
  debug(entry: LogFields): StructuredLogEntry;
  debug(
    action: string,
    fields?: Omit<LogFields, "action" | "event">,
  ): StructuredLogEntry;
  info(entry: LogFields): StructuredLogEntry;
  info(
    action: string,
    fields?: Omit<LogFields, "action" | "event">,
  ): StructuredLogEntry;
  warn(entry: LogFields): StructuredLogEntry;
  warn(
    action: string,
    fields?: Omit<LogFields, "action" | "event">,
  ): StructuredLogEntry;
  error(entry: LogFields): StructuredLogEntry;
  error(
    action: string,
    fields?: Omit<LogFields, "action" | "event">,
  ): StructuredLogEntry;
  child(context: LogContext): Logger;
}

function mergeMetadata(
  base?: Record<string, unknown>,
  override?: Record<string, unknown>,
): Record<string, unknown> | undefined {
  if (!base && !override) return undefined;
  const merged = { ...base, ...override };
  if (Object.keys(merged).length === 0) return undefined;
  const redacted = redactTelemetryObject(merged);
  if (redacted && typeof redacted === "object" && !Array.isArray(redacted)) {
    return redacted as Record<string, unknown>;
  }
  return { value: redacted };
}

function buildLogEntry(
  level: LogLevel,
  defaultContext: LogContext,
  entryOrAction: LogFields | string,
  maybeFields?: Omit<LogFields, "action" | "event">,
): StructuredLogEntry {
  const fields: LogFields =
    typeof entryOrAction === "string"
      ? { ...maybeFields, action: entryOrAction }
      : entryOrAction;

  const action =
    fields.action ??
    fields.event ??
    defaultContext.action ??
    defaultContext.event ??
    "unknown";

  const outcome: LogOutcome =
    fields.outcome ??
    defaultContext.outcome ??
    (level === "error" ? "error" : "success");

  const entry: StructuredLogEntry = {
    timestamp: new Date().toISOString(),
    level,
    service: "panelist-web",
    action,
    outcome,
  };

  const requestId = fields.requestId ?? defaultContext.requestId;
  const traceId = fields.traceId ?? defaultContext.traceId;
  const spanId = fields.spanId ?? defaultContext.spanId;
  const actorId =
    fields.actorId ??
    fields.userId ??
    defaultContext.actorId ??
    defaultContext.userId;
  const eventId = fields.eventId ?? defaultContext.eventId;
  const durationMs = fields.durationMs ?? defaultContext.durationMs;
  const errorCode = fields.errorCode ?? defaultContext.errorCode;
  const metadata = mergeMetadata(defaultContext.metadata, fields.metadata);

  if (requestId !== undefined) entry.requestId = requestId;
  if (traceId !== undefined) entry.traceId = traceId;
  if (spanId !== undefined) entry.spanId = spanId;
  if (actorId !== undefined) entry.actorId = actorId;
  if (eventId !== undefined) entry.eventId = eventId;
  if (durationMs !== undefined) entry.durationMs = durationMs;
  if (errorCode !== undefined) entry.errorCode = errorCode;
  if (metadata !== undefined) entry.metadata = metadata;

  return entry;
}

function writeLogLine(level: LogLevel, entry: StructuredLogEntry): void {
  let line: string;
  try {
    line = JSON.stringify(entry);
  } catch {
    line = JSON.stringify({
      timestamp: entry.timestamp,
      level: entry.level,
      service: entry.service,
      action: entry.action,
      outcome: entry.outcome,
      errorCode: entry.errorCode ?? "LOG_SERIALIZATION_ERROR",
    });
  }

  switch (level) {
    case "debug":
      console.debug(line);
      break;
    case "info":
      console.info(line);
      break;
    case "warn":
      console.warn(line);
      break;
    case "error":
      console.error(line);
      break;
  }
}

export function createLogger(defaultContext: LogContext = {}): Logger {
  const emit =
    (level: LogLevel) =>
    (
      entryOrAction: LogFields | string,
      maybeFields?: Omit<LogFields, "action" | "event">,
    ): StructuredLogEntry => {
      const entry = buildLogEntry(
        level,
        defaultContext,
        entryOrAction,
        maybeFields,
      );
      writeLogLine(level, entry);
      return entry;
    };

  return {
    debug: emit("debug") as Logger["debug"],
    info: emit("info") as Logger["info"],
    warn: emit("warn") as Logger["warn"],
    error: emit("error") as Logger["error"],
    child(context: LogContext): Logger {
      return createLogger({
        ...defaultContext,
        ...context,
        metadata: mergeMetadata(defaultContext.metadata, context.metadata),
      });
    },
  };
}

export const logger = createLogger();
