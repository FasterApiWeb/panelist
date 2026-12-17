import { createHash, randomUUID } from "node:crypto";

export type RateLimitTierId =
  | "public_read"
  | "handle_check"
  | "export_csv"
  | "auth_magic_link"
  | "mutation_action";

export interface RateLimitTierConfig {
  id: RateLimitTierId;
  /** Maximum requests allowed within `windowSeconds`. */
  limit: number;
  /** Sliding/fixed window duration in seconds. */
  windowSeconds: number;
  /** Partition key strategy. */
  keyBy: "ip" | "user_or_ip" | "user_and_event";
  /** Route or action scope covered by this tier. */
  appliesTo: readonly string[];
}

export const RATE_LIMIT_TIERS: Record<RateLimitTierId, RateLimitTierConfig> = {
  public_read: {
    id: "public_read",
    limit: 60,
    windowSeconds: 60,
    keyBy: "ip",
    appliesTo: ["GET /api/events"],
  },
  handle_check: {
    id: "handle_check",
    limit: 20,
    windowSeconds: 60,
    keyBy: "ip",
    appliesTo: ["GET /api/handle-check"],
  },
  export_csv: {
    id: "export_csv",
    limit: 10,
    windowSeconds: 60,
    keyBy: "user_and_event",
    appliesTo: ["GET /api/events/[eventId]/export"],
  },
  auth_magic_link: {
    id: "auth_magic_link",
    limit: 5,
    windowSeconds: 300,
    keyBy: "ip",
    appliesTo: ["POST /api/auth/sign-in/magic-link"],
  },
  mutation_action: {
    id: "mutation_action",
    limit: 30,
    windowSeconds: 60,
    keyBy: "user_or_ip",
    appliesTo: [
      "registerForEvent",
      "inviteToEvent",
      "submitSponsorshipRequest",
      "submitReport",
      "castVote",
      "checkIn",
    ],
  },
} as const;

export interface RateLimitDecision {
  allowed: boolean;
  tier: RateLimitTierId;
  limit: number;
  remaining: number;
  /** Unix epoch timestamp (seconds) when the current window resets. */
  resetEpochSeconds: number;
  /** Seconds until retry when `allowed === false`. */
  retryAfterSeconds: number;
}

export type RateLimitResult = RateLimitDecision;

export interface RateLimitHeaders {
  "X-RateLimit-Limit": string;
  "X-RateLimit-Remaining": string;
  "X-RateLimit-Reset": string;
  "Retry-After"?: string;
}

export function buildRateLimitHeaders(
  decision: RateLimitDecision,
): RateLimitHeaders {
  const headers: RateLimitHeaders = {
    "X-RateLimit-Limit": String(decision.limit),
    "X-RateLimit-Remaining": String(Math.max(0, decision.remaining)),
    "X-RateLimit-Reset": String(decision.resetEpochSeconds),
  };

  if (!decision.allowed) {
    headers["Retry-After"] = String(Math.max(1, decision.retryAfterSeconds));
  }

  return headers;
}

export interface RateLimitErrorResponse {
  error: string;
  code: "RATE_LIMIT_EXCEEDED";
  tier: RateLimitTierId;
  retryAfterSeconds: number;
}

export function buildRateLimitErrorBody(
  decision: RateLimitDecision,
): RateLimitErrorResponse {
  return {
    error: "Too many requests. Please try again later.",
    code: "RATE_LIMIT_EXCEEDED",
    tier: decision.tier,
    retryAfterSeconds: Math.max(1, decision.retryAfterSeconds),
  };
}

export interface RateLimiterBackendContract {
  check(key: string, tier: RateLimitTierConfig): Promise<RateLimitDecision>;
}

const DEFAULT_MAX_MEMORY_ENTRIES = 10_000;
const SWEEP_EVERY_N_WRITES = 256;
const UPSTASH_TIMEOUT_MS = 2_500;
const HASH_PREFIX_HEX_LENGTH = 32;

const SLIDING_WINDOW_LUA = `
local key = KEYS[1]
local now = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local limit = tonumber(ARGV[3])
local member = ARGV[4]
local cutoff = now - window

redis.call("ZREMRANGEBYSCORE", key, "-inf", cutoff)
local count = redis.call("ZCARD", key)

if count >= limit then
  local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
  local resetMs = now + window
  if oldest[2] then
    resetMs = tonumber(oldest[2]) + window
  end
  return {0, 0, resetMs}
end

redis.call("ZADD", key, now, member)
redis.call("PEXPIRE", key, window)
local oldest = redis.call("ZRANGE", key, 0, 0, "WITHSCORES")
local resetMs = now + window
if oldest[2] then
  resetMs = tonumber(oldest[2]) + window
end
return {1, limit - (count + 1), resetMs}
`;

interface MemoryEntry {
  timestamps: number[];
  expiresAtMs: number;
}

export class InMemoryRateLimiter implements RateLimiterBackendContract {
  private readonly store = new Map<string, MemoryEntry>();
  private readonly maxEntries: number;
  private writesSinceSweep = 0;

  constructor(maxEntries = DEFAULT_MAX_MEMORY_ENTRIES) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  async check(
    key: string,
    tier: RateLimitTierConfig,
    nowMs = Date.now(),
  ): Promise<RateLimitDecision> {
    return this.checkSync(key, tier, nowMs);
  }

  checkSync(
    key: string,
    tier: RateLimitTierConfig,
    nowMs = Date.now(),
  ): RateLimitDecision {
    const windowMs = tier.windowSeconds * 1000;
    const cutoff = nowMs - windowMs;

    this.writesSinceSweep += 1;
    if (this.writesSinceSweep >= SWEEP_EVERY_N_WRITES) {
      this.sweepExpired(nowMs);
      this.writesSinceSweep = 0;
    }

    const existing = this.store.get(key);
    const active = existing
      ? existing.timestamps.filter((ts) => ts > cutoff && ts <= nowMs)
      : [];

    if (active.length >= tier.limit) {
      const oldest = active[0] ?? nowMs;
      const resetMs = oldest + windowMs;
      if (existing) {
        this.store.delete(key);
        this.store.set(key, { timestamps: active, expiresAtMs: resetMs });
      }
      return {
        allowed: false,
        tier: tier.id,
        limit: tier.limit,
        remaining: 0,
        resetEpochSeconds: Math.ceil(resetMs / 1000),
        retryAfterSeconds: Math.max(1, Math.ceil((resetMs - nowMs) / 1000)),
      };
    }

    active.push(nowMs);
    if (active.length > 1 && active[active.length - 1] < active[active.length - 2]) {
      active.sort((a, b) => a - b);
    }

    const oldest = active[0] ?? nowMs;
    const resetMs = oldest + windowMs;

    if (existing) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      this.sweepExpired(nowMs);
      while (this.store.size >= this.maxEntries) {
        const oldestKey = this.store.keys().next().value;
        if (oldestKey === undefined) break;
        this.store.delete(oldestKey);
      }
    }

    this.store.set(key, { timestamps: active, expiresAtMs: resetMs });

    return {
      allowed: true,
      tier: tier.id,
      limit: tier.limit,
      remaining: Math.max(0, tier.limit - active.length),
      resetEpochSeconds: Math.ceil(resetMs / 1000),
      retryAfterSeconds: 0,
    };
  }

  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
    this.writesSinceSweep = 0;
  }

  sweepExpired(nowMs = Date.now()): number {
    let removed = 0;
    for (const [entryKey, entry] of this.store) {
      if (entry.expiresAtMs <= nowMs) {
        this.store.delete(entryKey);
        removed += 1;
      }
    }
    return removed;
  }
}

export interface UpstashRateLimiterOptions {
  url: string;
  token: string;
  failOpen?: boolean;
  timeoutMs?: number;
}

interface UpstashPipelineEntry {
  result?: unknown;
  error?: string;
}

export class UpstashRateLimiter implements RateLimiterBackendContract {
  private readonly baseUrl: string;
  private readonly token: string;
  private readonly failOpen: boolean;
  private readonly timeoutMs: number;

  constructor(options: UpstashRateLimiterOptions) {
    this.baseUrl = options.url.replace(/\/+$/, "");
    this.token = options.token;
    this.failOpen = options.failOpen ?? true;
    this.timeoutMs = options.timeoutMs ?? UPSTASH_TIMEOUT_MS;
  }

  async check(
    key: string,
    tier: RateLimitTierConfig,
    nowMs = Date.now(),
  ): Promise<RateLimitDecision> {
    const windowMs = tier.windowSeconds * 1000;
    const member = `${nowMs}:${randomUUID()}`;

    try {
      const signal =
        typeof AbortSignal !== "undefined" && "timeout" in AbortSignal
          ? AbortSignal.timeout(this.timeoutMs)
          : undefined;

      const response = await fetch(`${this.baseUrl}/pipeline`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.token}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify([
          [
            "EVAL",
            SLIDING_WINDOW_LUA,
            "1",
            key,
            String(nowMs),
            String(windowMs),
            String(tier.limit),
            member,
          ],
        ]),
        cache: "no-store",
        signal,
      });

      if (!response.ok) {
        throw new Error(`Upstash REST returned HTTP ${response.status}`);
      }

      const payload = (await response.json()) as UpstashPipelineEntry[];
      const first = Array.isArray(payload) ? payload[0] : undefined;
      if (!first || first.error || !Array.isArray(first.result) || first.result.length < 3) {
        throw new Error(first?.error ?? "Malformed Upstash pipeline response");
      }

      const allowed = Number(first.result[0]) === 1;
      const remaining = Math.max(0, Number(first.result[1]));
      const resetMs = Number(first.result[2]);

      if (!Number.isFinite(remaining) || !Number.isFinite(resetMs)) {
        throw new Error("Non-numeric Upstash rate limit response");
      }

      return {
        allowed,
        tier: tier.id,
        limit: tier.limit,
        remaining: allowed ? remaining : 0,
        resetEpochSeconds: Math.ceil(resetMs / 1000),
        retryAfterSeconds: allowed
          ? 0
          : Math.max(1, Math.ceil((resetMs - nowMs) / 1000)),
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn(
        `[rate-limit] Upstash backend error for tier=${tier.id}; ${
          this.failOpen ? "failing open" : "failing closed"
        }: ${message}`,
      );

      const resetEpochSeconds = Math.ceil((nowMs + windowMs) / 1000);
      if (this.failOpen) {
        return {
          allowed: true,
          tier: tier.id,
          limit: tier.limit,
          remaining: tier.limit,
          resetEpochSeconds,
          retryAfterSeconds: 0,
        };
      }

      return {
        allowed: false,
        tier: tier.id,
        limit: tier.limit,
        remaining: 0,
        resetEpochSeconds,
        retryAfterSeconds: Math.max(1, tier.windowSeconds),
      };
    }
  }
}

const defaultMemoryBackend = new InMemoryRateLimiter();

export function resetInMemoryRateLimiter(): void {
  defaultMemoryBackend.clear();
}

export function getRateLimiterBackend(): RateLimiterBackendContract {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (url && token) {
    return new UpstashRateLimiter({ url, token });
  }

  return defaultMemoryBackend;
}

/**
 * Extracts client IP from proxy headers without trusting spoofable client headers
 * beyond Vercel's edge proxy (`x-real-ip` first, then first hop of `x-forwarded-for`).
 */
export function extractClientIp(headers: Pick<Headers, "get">): string {
  const realIp = headers.get("x-real-ip")?.trim();
  if (realIp) {
    return realIp;
  }

  const forwardedFor = headers.get("x-forwarded-for");
  if (forwardedFor) {
    const firstHop = forwardedFor.split(",")[0]?.trim();
    if (firstHop) {
      return firstHop;
    }
  }

  return "unknown";
}

export function hashRateLimitKey(raw: string): string {
  return createHash("sha256")
    .update(raw)
    .digest("hex")
    .slice(0, HASH_PREFIX_HEX_LENGTH);
}

function buildStorageKey(tier: RateLimitTierId, scopeKey: string): string {
  return `rl:${tier}:${hashRateLimitKey(scopeKey)}`;
}

export async function checkRateLimit(
  tier: RateLimitTierId,
  scopeKey: string,
  nowMs = Date.now(),
): Promise<RateLimitResult> {
  const config = RATE_LIMIT_TIERS[tier];
  if (!config) {
    throw new Error(`Unknown rate limit tier: ${String(tier)}`);
  }

  const storageKey = buildStorageKey(tier, scopeKey);
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();

  if (url && token) {
    const upstash = new UpstashRateLimiter({ url, token });
    return upstash.check(storageKey, config, nowMs);
  }

  return defaultMemoryBackend.check(storageKey, config, nowMs);
}

export function rateLimitResponse(result: RateLimitResult): Response {
  const rlHeaders = buildRateLimitHeaders(result);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "X-RateLimit-Limit": rlHeaders["X-RateLimit-Limit"],
    "X-RateLimit-Remaining": rlHeaders["X-RateLimit-Remaining"],
    "X-RateLimit-Reset": rlHeaders["X-RateLimit-Reset"],
  };

  if (rlHeaders["Retry-After"]) {
    headers["Retry-After"] = rlHeaders["Retry-After"];
  }

  return new Response(JSON.stringify(buildRateLimitErrorBody(result)), {
    status: 429,
    headers,
  });
}
