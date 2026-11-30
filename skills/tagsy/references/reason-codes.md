# Tagsy response vocabulary

The public API returns structured fields, not reason codes. The reason-code
layer is planned after the hackathon, so until then phrase statuses with
`scripts/render.js` using the snake_case form of the value the API returned.

| API value | Template code | Plain meaning |
| --- | --- | --- |
| `verified: true` on `verify/<pid>` | `verified` | Confirmed against the Pi ledger. |
| `verdict` on `sales/<id>/verify` | `sale_on_chain`, `sale_archived`, `sale_mismatch`, `sale_not_found` | The four sale verdicts: matches the ledger, matched via Tagsy's archive past RPC retention, record and chain disagree, or nowhere found. |
| Verdict "settled on a previous version" | `settled_on_previous_version` | The sale predates the 28 Nov contract redeploy. It stays verifiable; new sales settle on the current contract. |
| Not found on RPC | `not_on_rpc` | Older than `network.ledgerRetentionWindow` from `get contract`. Check retention before calling anything unreal. |
| `maturity.stage` values | `stage_seedling`, `stage_sapling`, `stage_young_tree`, `stage_mature_tree` | Resource maturity stages. |
| `resource.status` values | `growing`, `matured` | Resource lifecycle state. |
| Deployment | `testnet` | All public data is testnet until mainnet contracts launch. |

Unknown values: `render.js` falls back to the code with underscores turned
into spaces. Say the raw value plainly and never invent an explanation.

Error strings the API returns today include "Unknown product identity"
(bad or unregistered PID), "Unknown resource" (bad resource key), and
"Unknown marketplace" (bad slug). Show them as they are.

Source of truth: the Tagsy OpenAPI spec (`tagsy-openapi.yaml`) in the
contract pack.
