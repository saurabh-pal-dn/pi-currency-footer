/**
 * Currency Cost Footer — Display pi cost in any currency.
 *
 * Replaces pi's default footer with one that converts USD costs to your
 * chosen currency using live exchange rates (cached daily).
 *
 * Commands:
 *   /convert:INR   Switch cost display to Indian Rupees (default)
 *   /convert:EUR   Switch to Euros
 *   /convert:GBP   Switch to British Pounds
 *   /convert:JPY   Switch to Japanese Yen
 *   ...any standard 3-letter currency code works
 *
 * Rates are fetched from the free Frankfurter API (no key required) and
 * cached in ~/.pi/agent/exchange-rates.json for 24 hours.
 */

import type { AssistantMessage } from "@mariozechner/pi-ai";
import type { ExtensionAPI } from "@mariozechner/pi-coding-agent";
import { truncateToWidth, visibleWidth } from "@mariozechner/pi-tui";
import * as fs from "node:fs";
import * as path from "node:path";
import * as os from "node:os";

// ── Configuration ──────────────────────────────────────────────────────────

const CACHE_FILE = path.join(
  os.homedir(),
  ".pi",
  "agent",
  "exchange-rates.json",
);
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 1 day
const API_URL = "https://api.frankfurter.dev/latest?from=USD";
const DEFAULT_CURRENCY = "INR";

// ── Currency symbols (fallback when Intl doesn't give a nice symbol) ──────

const SYMBOLS: Record<string, string> = {
  USD: "$",
  EUR: "€",
  GBP: "£",
  INR: "₹",
  JPY: "¥",
  AUD: "A$",
  CAD: "C$",
  CHF: "CHF",
  CNY: "¥",
  KRW: "₩",
  SGD: "S$",
  HKD: "HK$",
  NZD: "NZ$",
  SEK: "kr",
  NOK: "kr",
  DKK: "kr",
  MXN: "MX$",
  BRL: "R$",
  ZAR: "R",
  RUB: "₽",
  TRY: "₺",
};

// ── Cache ──────────────────────────────────────────────────────────────────

interface CacheEntry {
  base: string;
  rates: Record<string, number>;
  timestamp: number;
}

function loadCache(): CacheEntry | null {
  try {
    if (!fs.existsSync(CACHE_FILE)) return null;
    const raw = fs.readFileSync(CACHE_FILE, "utf-8");
    const entry = JSON.parse(raw) as CacheEntry;
    if (
      typeof entry.base === "string" &&
      entry.rates &&
      typeof entry.timestamp === "number"
    ) {
      return entry;
    }
  } catch {
    // corrupted cache — ignore
  }
  return null;
}

function saveCache(entry: CacheEntry): void {
  try {
    const dir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify(entry, null, 2), "utf-8");
  } catch {
    // silently ignore write failures
  }
}

function isStale(entry: CacheEntry): boolean {
  return Date.now() - entry.timestamp > CACHE_TTL_MS;
}

async function fetchRates(): Promise<Record<string, number> | null> {
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10_000);
  try {
    const res = await fetch(API_URL, { signal: ac.signal });
    clearTimeout(timer);
    if (!res.ok) return null;
    const body = (await res.json()) as { rates: Record<string, number> };
    if (body.rates && typeof body.rates === "object") {
      body.rates["USD"] = 1; // ensure USD is in the map
      saveCache({ base: "USD", rates: body.rates, timestamp: Date.now() });
      return body.rates;
    }
  } catch {
    clearTimeout(timer);
    // network error or timeout — fall back to cache or hardcoded
  }
  return null;
}

async function getRates(): Promise<Record<string, number>> {
  const cached = loadCache();

  // Fresh cache
  if (cached && !isStale(cached)) return cached.rates;

  // Try to refresh
  const fresh = await fetchRates();
  if (fresh) return fresh;

  // API failed — use stale cache if available
  if (cached) return cached.rates;

  // No cache, no network — hardcoded fallback (approximate, May 2026)
  return {
    USD: 1,
    EUR: 0.88,
    GBP: 0.76,
    INR: 85.0,
    JPY: 145.0,
    AUD: 1.55,
    CAD: 1.38,
    CHF: 0.85,
    CNY: 7.25,
    KRW: 1350.0,
    SGD: 1.33,
    HKD: 7.78,
    NZD: 1.72,
    SEK: 10.1,
    NOK: 10.5,
    DKK: 6.55,
    MXN: 18.5,
    BRL: 5.5,
    ZAR: 17.8,
    RUB: 88.0,
    TRY: 34.0,
  };
}

// ── Formatting ─────────────────────────────────────────────────────────────

function symbolFor(code: string): string {
  return SYMBOLS[code] ?? code;
}

function formatCost(usd: number, rate: number, code: string): string {
  const converted = usd * rate;
  // Use compact notation for large amounts
  if (converted >= 1000) {
    return `${symbolFor(code)}${(converted / 1000).toFixed(2)}k`;
  }
  return `${symbolFor(code)}${converted.toFixed(2)}`;
}

// ── Top 10 currencies registered as proper commands (for autocomplete) ────

const TOP_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "JPY",
  "AUD",
  "CAD",
  "CHF",
  "CNY",
  "KRW",
];

// ── Extension ──────────────────────────────────────────────────────────────

export default async function (pi: ExtensionAPI) {
  // Pre-fetch rates at startup (async factory)
  const rates = await getRates();
  let currency = DEFAULT_CURRENCY;

  // Validate default currency exists in rates
  if (!rates[currency]) {
    currency = "USD";
  }

  // Shared switch logic
  function switchCurrency(code: string, ctx: {
    ui: { notify: (msg: string, level: string) => void; setStatus: (id: string, text: string | undefined) => void; theme: { fg: (color: string, text: string) => string } };
  }) {
    currency = code;
    const rate = rates[code];
    ctx.ui.setStatus(
      "currency",
      ctx.ui.theme.fg("muted", `${code} 1 USD = ${rate.toFixed(4)} ${code}`),
    );
    ctx.ui.notify(
      `Cost display switched to ${code} (${symbolFor(code)})`,
      "success",
    );
  }

  // ── Register /convert:XXX commands for top 10 (autocomplete works) ───
  for (const code of TOP_CURRENCIES) {
    pi.registerCommand(`convert:${code}`, {
      description: `Switch cost display to ${code} (${symbolFor(code)})`,
      handler: async (_args, ctx) => {
        switchCurrency(code, ctx);
      },
    });
  }

  // ── Catch-all: /convert:XXX for any other ISO code via input event ───
  pi.on("input", async (event, ctx) => {
    const match = event.text.match(/^\/convert:([A-Za-z]{3})$/);
    if (!match) return { action: "continue" };

    const code = match[1].toUpperCase();

    // Skip top currencies — they're already registered as commands
    if (TOP_CURRENCIES.includes(code)) return { action: "continue" };

    if (!rates[code]) {
      ctx.ui.notify(
        `Unknown or unsupported currency: ${code}`,
        "error",
      );
      return { action: "handled" };
    }

    switchCurrency(code, ctx);
    return { action: "handled" };
  });

  // ── Footer replacement ────────────────────────────────────────────────
  pi.on("session_start", (_event, ctx) => {
    ctx.ui.setFooter((tui, theme, footerData) => {
      const unsub = footerData.onBranchChange(() => tui.requestRender());

      return {
        dispose: unsub,
        invalidate() {},
        render(width: number): string[] {
          let input = 0,
            output = 0,
            costUsd = 0;
          for (const e of ctx.sessionManager.getBranch()) {
            if (e.type === "message" && e.message.role === "assistant") {
              const m = e.message as AssistantMessage;
              input += m.usage.input;
              output += m.usage.output;
              costUsd += m.usage.cost.total;
            }
          }

          const rate = rates[currency] ?? 1;
          const fmt = (n: number) =>
            n < 1000 ? `${n}` : `${(n / 1000).toFixed(1)}k`;

          const costStr = formatCost(costUsd, rate, currency);
          const branch = footerData.getGitBranch();

          const left = theme.fg(
            "dim",
            `↑${fmt(input)} ↓${fmt(output)} ${costStr}`,
          );
          const branchStr = branch ? ` (${branch})` : "";
          const modelStr = ctx.model?.id || "no-model";
          const right = theme.fg("dim", `${modelStr}${branchStr}`);

          const pad = " ".repeat(
            Math.max(1, width - visibleWidth(left) - visibleWidth(right)),
          );
          return [truncateToWidth(left + pad + right, width)];
        },
      };
    });

    // Initial status line showing rate
    const rate = rates[currency] ?? 1;
    ctx.ui.setStatus(
      "currency",
      ctx.ui.theme.fg("muted", `${currency} 1 USD = ${rate.toFixed(4)} ${currency}`),
    );
  });
}
