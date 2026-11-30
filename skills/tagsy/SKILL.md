---
name: tagsy
description: Answer questions from the Tagsy public API, the verification layer for the Pi ecosystem. Use when the user asks about TAGC, a Producer ID, whether a sale is real, how close a resource is to maturing, producer standing, the weekly community feed, or marketplaces on Tagsy. Read-only; no keys, no wallets, no sign-in.
metadata:
  openclaw:
    requires:
      bins: [node]
---

# Tagsy

Tagsy verifies Pi sales on the ledger and turns them into public data: producer standing, resource maturity, community stats, and marketplace info. Every number the API returns comes from sales verified on the Pi ledger. This skill reads that data and explains it; it never applies rules itself.

Rule between the parts: this skill asks, Tagsy decides. Never invent numbers, never promise outcomes, never claim a check the API did not return.

## Setup: the user's Producer ID

Public questions need no setup at all. For questions about the user's own standing or products, the skill needs their Producer ID once:

1. Ask the user for their Producer ID, in the form `TGP-XXXX-XXXX`. They can find it in the Tagsy app.
2. Run: `node scripts/tagsy_api.js set-pid <pid>`
3. Confirm with `node scripts/tagsy_api.js get producers/<pid>` and tell the user what the API reports: standing, products, verified sales, maturity stage per resource.

There is no account linking, no token, and no sign-in. The public API is open. The PID is stored in the skill config under the OpenClaw state dir at `tagsy/config.json`. `pid` shows the stored value, `clear-pid` forgets it, `config` shows status without secrets.

## Commands

All commands run from this skill's directory. Use `node`, not `python`.

- `node scripts/tagsy_api.js get <path>`: GET a public endpoint.
- `node scripts/tagsy_api.js pid` / `set-pid <pid>` / `clear-pid`: manage the stored Producer ID.
- `node scripts/tagsy_api.js config` / `set-base <url>` / `set-language <lang>`.
- `node scripts/render.js --code <code> [--lang <lang>] [--data '<json>']`: turn a status or verdict into user-facing text from `locales/<lang>.json`.

Allowed `get` paths (anything else is rejected):

- `spec`, `contract`
- `resources`, `resources/<key>`, `resources/<key>/contributors`
- `roots/<key>/producers`
- `verify/<pid>`, `producers/<pid>`
- `sales/<id>/verify`
- `community/maturity`, `community/pools`, `community/stats`, `community/feed`, `community/leaders`, `community/spotlight`
- `marketplaces/directory`, `marketplaces/<slug>/public`

Responses come back as `{ ok: true, ...fields }`; the helper prints the body under `data`. Errors come back as `{ ok: false, error: "message" }`; show the error text plainly.

## Workflows

### Is this producer real, and what is their standing

- `get verify/<pid>` returns the producer's standing, products with verified sales counts, total verified sales, and `provenance` (how often and through how many resellers the goods were resold).
- `get producers/<pid>` adds per-resource detail: maturity stage, score, totals.
- If no PID is stored and the question is about the user, ask for it first (see Setup). If the question names a PID, use it directly.

### Is this sale real

`get sales/<id>/verify` re-reads the sale from the Pi ledger and diffs the recorded values against the on-chain reading, with a verdict. Explain the verdict and any differences line by line, citing the fields that differ.

The verdict is one of four values:

- `on-chain`: the recorded sale matches the ledger reading.
- `archived`: the sale is older than the RPC retention window, so it was matched against Tagsy's archive of the event instead of live RPC data.
- `mismatch`: Tagsy's record and the chain disagree. Say exactly which fields differ.
- `not-found`: not on RPC and not in Tagsy's archive either.

If the response says the sale settled on a previous contract version, say so plainly: old sales stay verifiable, but new sales settle on the current contract.

Before calling any sale missing, run `get contract` and read `network.ledgerRetentionWindow`: the RPC only keeps recent ledgers, so "not on RPC" can simply mean "older than the retention window". Tagsy's own record is the source for older sales. Say which case applies.

### How close is a resource to maturing

- `get resources` lists every resource with its key, pool, producer count, and verified sales. Find the right `key` from the user's words (for example "Coconut" may map to a specific resource name; if unsure, show the list).
- `get resources/<key>` returns the maturity stage and score, `missing` and `next` hints (what the resource still needs), pool balances, and activity counts.
- `get contract` returns the terms the contract enforces (`terms.maturity.minSales`, `minVolumePi`, `minAgeDays`, `decayHalfLifeDays`, `pairCapPi`, `externalCapBps`). Use them to cross-check and explain the thresholds.
- `get community/maturity` gives the same progress for all resources at once.

### What happened this week

- `get community/feed` lists recent events: sales by PID, new resources and product types, new marketplaces, with timestamps.
- `get community/maturity` adds the progress picture, and `get community/spotlight` shows what producers placed with TAGC this week.
- `get community/stats` adds the totals.

### Browse and lookups

- `get community/pools`: pool balances per resource.
- `get community/leaders`: top resources by sales.
- `get community/spotlight`: products producers placed with TAGC, ranked by placement score (weight share times breadth). Say "placed with TAGC, ordered by breadth", never "sponsored".
- `get marketplaces/directory`: approved marketplaces with verified sales counts.
- `get marketplaces/<slug>/public`: one marketplace, built from ledger-verified sales only.
- `get resources/<key>/contributors`: pool contributors by PID with share, sales, and TAGC.
- `get roots/<key>/producers`: listings under a resource (PID plus sku).
- `get spec`: protocol constants: economics, splits, caps, perks, maturity rules, payments.

## Rules

- Read-only. No keys, no wallets, no signing, no moving Pi.
- Name producers by PID (`TGP-XXXX-XXXX`), never by Pi username. Public responses never carry usernames; if one ever appears, that is a bug: say so and tell the user.
- Cite the endpoint you used. Where you cross-checked the chain (`get contract`), say so. If Tagsy and the chain disagree, say so.
- "Not on RPC" does not mean "not real". Check the ledger retention window first.
- Never price TAGC or give financial advice. TAGC has no market value by design, cannot be transferred or withdrawn, and a pool share is not an investment: it is earned by selling, cannot be bought, and can fall.
- This data is Tagsy testnet until mainnet contracts launch. Say so when it matters.

### Facts the contract guarantees

These are enforced on-chain, so state them as facts, not as Tagsy's claims:

- A sale paid the seller, the pool, the protocol, and the marketplace in one transaction, or it did not happen. Say "settled atomically on Pi".
- A Producer ID is registered to the producer's own wallet; `sell` refuses otherwise. Say "registered to this wallet".
- TAGC is issued at 0.02 per Pi, only for a verified buyer, only within a per-buyer-per-producer pair cap per 30 days.
- The contribution record is written by the split contract in the same transaction, never by Tagsy. Say "Tagsy cannot edit this record".
- A resource matures on fixed thresholds (sales, volume, age) that anyone may trigger. Say "maturity is mechanical, read from terms".
- After maturity, weight decays on a 180-day half-life. Say "share follows recent sales".
- Outside money (membership fees) is capped at 0.7% of a resource's gross. Say "faking a sale loses money".

## Language

- Default language comes from config (`set-language`). The user's chat language wins: if they write in another language, answer in it.
- Templates live in `locales/<lang>.json`. Only `en` ships initially; more locales are added as translations land. If the user's language has no file, answer in English and say so once.
- Numbers, IDs, PIDs (`TGP-XXXX-XXXX`), SKUs, and resource keys are never translated.
- For a status or verdict worth templating, render it with `render.js`. Unknown codes fall back to the code with underscores as spaces; say the raw value plainly and never invent an explanation.

## Error handling

- `not_found` with "Unknown product identity": the PID is wrong or not registered. Check the `TGP-XXXX-XXXX` format and ask the user to confirm.
- `not_found` with "Unknown resource": run `get resources` and pick the correct key.
- `not_found` on `sales/<id>/verify`: the sale id is wrong, or Tagsy has no record of it.
- `not_found` on `marketplaces/<slug>/public`: run `get marketplaces/directory` for valid slugs.
- `validation_error` on `get`: the path is not a public endpoint. Use the allowed list above. Marketplace reporting endpoints (`/mp/*`) need a `tgk_` key that this skill never holds.
- `network_error`: the API is unreachable. Say so and suggest trying again later. Do not retry in a loop.

## Reference

- `references/reason-codes.md` lists the status vocabulary the API returns and how to phrase it.
- The full endpoint schemas live in the Tagsy OpenAPI spec (`tagsy-openapi.yaml`) in the contract pack. If a response shape is unclear, re-read the endpoint with `get` and answer from the fields it actually returns.
