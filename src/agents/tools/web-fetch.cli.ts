#!/usr/bin/env node

import process from "node:process";
import { runWebFetchDirect } from "./web-fetch.js";

function parseBooleanEnv(value: string | undefined): boolean | undefined {
  if (!value) {
    return undefined;
  }
  const v = value.trim().toLowerCase();
  if (["1", "true", "yes", "y", "on"].includes(v)) {
    return true;
  }
  if (["0", "false", "no", "n", "off"].includes(v)) {
    return false;
  }
  return undefined;
}

function parseNumberEnv(value: string | undefined): number | undefined {
  if (!value) {
    return undefined;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : undefined;
}

function usage(exitCode = 0) {
  const text = `Usage:
  node --import tsx src/agents/tools/web-fetch.cli.ts <url> [--text|--markdown] [--max-chars N]

Options:
  --text | --markdown         Extraction mode (default: markdown)
  --max-chars N               Max chars to return (default: 50000)
  --timeout-seconds N         Request timeout (default: 30)
  --max-redirects N           Max redirects (default: 3)
  --max-response-bytes N      Max response bytes (default: 2000000)
  --user-agent UA             Override User-Agent
  --readability[=true|false]  Enable Readability extraction (default: true)

Firecrawl (optional):
  --firecrawl                 Enable Firecrawl fallback (or set FIRECRAWL_API_KEY)
  --firecrawl-api-key KEY     Firecrawl API key (or env FIRECRAWL_API_KEY)
  --firecrawl-base-url URL    Firecrawl base URL (default: https://api.firecrawl.dev)
  --firecrawl-only-main[=b]   Default true
  --firecrawl-max-age-ms N    Default 172800000
  --firecrawl-timeout N       Default 30

Env overrides:
  FIRECRAWL_API_KEY
`;
  process.stderr.write(text);
  process.exit(exitCode);
}

function readFlag(argv: string[], name: string): boolean {
  return argv.includes(name);
}

function readOption(argv: string[], name: string): string | undefined {
  const idx = argv.indexOf(name);
  if (idx === -1) {
    return undefined;
  }
  return argv[idx + 1];
}

function readOptionBool(argv: string[], name: string): boolean | undefined {
  // Supports: --flag, --flag=true, --flag false
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === name) {
      const next = argv[i + 1];
      const parsed = parseBooleanEnv(next);
      return parsed ?? true;
    }
    if (arg.startsWith(`${name}=`)) {
      return parseBooleanEnv(arg.slice(name.length + 1));
    }
  }
  return undefined;
}

function readOptionNumber(argv: string[], name: string): number | undefined {
  const raw = readOption(argv, name);
  if (!raw) {
    return undefined;
  }
  const n = Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

async function main() {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || readFlag(argv, "-h") || readFlag(argv, "--help")) {
    usage(0);
  }

  const url = argv.find((a) => !a.startsWith("-"));
  if (!url) {
    usage(1);
  }

  const extractMode = readFlag(argv, "--text") ? "text" : "markdown";
  const maxChars = readOptionNumber(argv, "--max-chars") ?? 50_000;
  const timeoutSeconds = readOptionNumber(argv, "--timeout-seconds") ?? 30;
  const maxRedirects = readOptionNumber(argv, "--max-redirects") ?? 3;
  const maxResponseBytes = readOptionNumber(argv, "--max-response-bytes") ?? 2_000_000;
  const userAgent = readOption(argv, "--user-agent") ??
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_7_2) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36";
  const readabilityEnabled = readOptionBool(argv, "--readability") ?? true;

  const firecrawlApiKey =
    readOption(argv, "--firecrawl-api-key") ?? process.env.FIRECRAWL_API_KEY;
  const firecrawlEnabled = readFlag(argv, "--firecrawl") || Boolean(firecrawlApiKey);
  const firecrawlBaseUrl =
    readOption(argv, "--firecrawl-base-url") ?? "https://api.firecrawl.dev";
  const firecrawlOnlyMainContent = readOptionBool(argv, "--firecrawl-only-main") ?? true;
  const firecrawlMaxAgeMs = readOptionNumber(argv, "--firecrawl-max-age-ms") ?? 172_800_000;
  const firecrawlTimeoutSeconds = readOptionNumber(argv, "--firecrawl-timeout") ?? timeoutSeconds;

  const result = await runWebFetchDirect({
    url,
    extractMode,
    maxChars,
    maxResponseBytes,
    maxRedirects,
    timeoutSeconds,
    cacheTtlMs: 0,
    userAgent,
    readabilityEnabled,
    firecrawlEnabled,
    firecrawlApiKey: firecrawlApiKey || undefined,
    firecrawlBaseUrl,
    firecrawlOnlyMainContent,
    firecrawlMaxAgeMs,
    firecrawlProxy: "auto",
    firecrawlStoreInCache: false,
    firecrawlTimeoutSeconds,
  });

  process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
}

main().catch((err) => {
  const message = err instanceof Error ? err.message : String(err);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
