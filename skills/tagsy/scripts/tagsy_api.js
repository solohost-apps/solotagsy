#!/usr/bin/env node
// tagsy_api.js: helper for the Tagsy public API used by the `tagsy` skill.
// Zero dependencies. Node 18+ (global fetch).
//
// The Tagsy public API needs no key and no sign-in. Responses use an
// { ok: true, ...payload } envelope; errors come back as
// { ok: false, error: "message" } with an HTTP error status.
//
// Commands:
//   node tagsy_api.js get <path>        GET a public endpoint
//   node tagsy_api.js pid               Show the stored Producer ID (or none)
//   node tagsy_api.js set-pid <pid>     Store the user's Producer ID (TGP-XXXX-XXXX)
//   node tagsy_api.js clear-pid         Forget the stored Producer ID
//   node tagsy_api.js config            Show baseUrl, language, pid, config path
//   node tagsy_api.js set-base <url>    Set the API base URL
//   node tagsy_api.js set-language <lang>
//
// Exit codes: 0 ok, 1 error (404 maps to code "not_found").
// Stdout on success is { ok: true, data: <response body> }.
// Errors go to stderr as { ok: false, error: { code, message } }.

const fs = require("fs");
const path = require("path");
const os = require("os");

const DEFAULT_BASE = "https://app.tagsy.org/api";

// Only these public paths may be fetched. Marketplace write paths (/mp/*)
// need a tgk_ key that must never live in this skill, so they are refused.
const COMMUNITY_VIEWS = ["maturity", "pools", "stats", "feed", "leaders", "spotlight", "featured"];
const SEG = "[^/?#\\s]+";
const PUBLIC_GET = new RegExp(
  "^(?:" +
    "spec|contract|" +
    "resources(?:/" + SEG + "(?:/contributors)?)?|" +
    "roots/" + SEG + "/producers|" +
    "verify/" + SEG + "|producers/" + SEG + "|" +
    "sales/" + SEG + "/verify|" +
    "community/(?:" + COMMUNITY_VIEWS.join("|") + ")|" +
    "marketplaces/directory|marketplaces/" + SEG + "/public" +
  ")$"
);

const PID_RE = /^TGP-[0-9A-Z]{4}-[0-9A-Z]{4}$/i;

function configPath() {
  if (process.env.TAGSY_CONFIG) return process.env.TAGSY_CONFIG;
  const state = process.env.OPENCLAW_STATE_DIR || path.join(os.homedir(), ".openclaw");
  return path.join(state, "tagsy", "config.json");
}

function loadConfig() {
  try {
    return JSON.parse(fs.readFileSync(configPath(), "utf8"));
  } catch (e) {
    return {};
  }
}

function saveConfig(cfg) {
  const p = configPath();
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(cfg, null, 2) + "\n", { mode: 0o600 });
}

function baseUrl(cfg) {
  return (cfg.baseUrl || process.env.TAGSY_API_BASE || DEFAULT_BASE).replace(/\/+$/, "");
}

async function apiGet(cfg, apiPath) {
  const url = `${baseUrl(cfg)}/${apiPath.split("/").map(encodeURIComponent).join("/")}`;
  let res;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(20000) });
  } catch (e) {
    fail(1, "network_error", `Cannot reach Tagsy API at ${baseUrl(cfg)}: ${e.message}`);
  }
  let json = null;
  try {
    json = await res.json();
  } catch (e) {}
  if (!res.ok || (json && json.ok === false)) {
    const raw = json && json.error;
    const message = typeof raw === "string" ? raw : (raw && raw.message) || `HTTP ${res.status}`;
    const code = res.status === 404 ? "not_found" : (raw && raw.code) || `http_${res.status}`;
    fail(1, code, message);
  }
  if (json == null || typeof json !== "object") {
    fail(1, "invalid_response", `Tagsy API returned a non-JSON body (HTTP ${res.status})`);
  }
  return json;
}

function fail(code, errCode, message) {
  process.stderr.write(JSON.stringify({ ok: false, error: { code: errCode, message } }) + "\n");
  process.exit(code);
}

function requireArg(args, usage) {
  const v = args[0];
  if (!v) fail(1, "validation_error", `Usage: ${usage}`);
  return v;
}

async function main() {
  const [cmd, ...args] = process.argv.slice(2);
  const cfg = loadConfig();

  switch (cmd) {
    case "get": {
      const p = requireArg(args, "get <path>");
      if (!PUBLIC_GET.test(p)) {
        fail(1, "validation_error",
          `"${p}" is not a public Tagsy endpoint. Allowed: spec, contract, resources[/<key>[/contributors]], roots/<key>/producers, verify/<pid>, producers/<pid>, sales/<id>/verify, community/<view>, marketplaces/directory, marketplaces/<slug>/public`);
      }
      const data = await apiGet(cfg, p);
      console.log(JSON.stringify({ ok: true, data }));
      return;
    }
    case "pid": {
      console.log(JSON.stringify({ ok: true, data: { pid: cfg.pid || null } }));
      return;
    }
    case "set-pid": {
      const pid = requireArg(args, "set-pid <pid>").toUpperCase();
      if (!PID_RE.test(pid)) {
        fail(1, "validation_error", `"${pid}" is not a Producer ID. Expected the form TGP-XXXX-XXXX.`);
      }
      cfg.pid = pid;
      saveConfig(cfg);
      console.log(JSON.stringify({ ok: true, data: { pid: cfg.pid } }));
      return;
    }
    case "clear-pid": {
      delete cfg.pid;
      saveConfig(cfg);
      console.log(JSON.stringify({ ok: true, data: { pid: null } }));
      return;
    }
    case "config": {
      console.log(JSON.stringify({
        ok: true,
        data: {
          baseUrl: baseUrl(cfg),
          language: cfg.language || "en",
          pid: cfg.pid || null,
          configPath: configPath(),
        },
      }));
      return;
    }
    case "set-base": {
      const url = requireArg(args, "set-base <url>");
      cfg.baseUrl = url.replace(/\/+$/, "");
      saveConfig(cfg);
      console.log(JSON.stringify({ ok: true, data: { baseUrl: cfg.baseUrl } }));
      return;
    }
    case "set-language": {
      const lang = requireArg(args, "set-language <lang>");
      cfg.language = lang;
      saveConfig(cfg);
      console.log(JSON.stringify({ ok: true, data: { language: lang } }));
      return;
    }
    default:
      fail(1, "validation_error", `Unknown command "${cmd || ""}". Commands: get, pid, set-pid, clear-pid, config, set-base, set-language`);
  }
}

main().catch((e) => fail(1, "internal_error", e.message));
