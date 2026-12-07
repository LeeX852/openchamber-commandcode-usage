# Command Code usage for OpenChamber

Shows your [Command Code](https://commandcode.ai) plan usage on OpenChamber's Usage page, in the header, in Work Status and in the desktop tray, next to the built-in providers.

It reads the Command Code key OpenCode already stores, so there is nothing to paste and no second login.

## What it shows

| Window | Meaning |
|---|---|
| `5h` | Rolling 5-hour limit: credit value used of the plan's cap, with the reset time |
| `weekly` | Rolling 7-day limit, same shape |
| `credits_balance` | Monthly allowance spent of the plan's pool, in dollars |

The plan name (Go, GOAT, Pro, Max, Ultra, Team Pro) comes from the active subscription and is shown as the card's label.

## Install

Pick either:

- **Folder**: add `/path/to/this/folder` in Settings → Extensions.
- **One click**: `openchamber://extensions/install?url=<encoded git url>`.

OpenChamber asks once: the extension gets the credential OpenCode holds for the `commandcode` provider and nothing else. It has no panel page and no outbound permission beyond the HTTP call below.

## What it reads

Three read-only endpoints with the key as `Authorization: Bearer <key>`:

- `GET https://api.commandcode.ai/alpha/billing/credits` — window limits and remaining monthly credits
- `GET https://api.commandcode.ai/alpha/usage/summary` — credits spent in the current billing period
- `GET https://api.commandcode.ai/alpha/billing/subscriptions` — the plan id

The service runs only while something asks for usage, and stops after ten idle minutes. It never sends the key anywhere else, and it logs nothing.

## Limits

- These `/alpha/*` endpoints are Command Code's own internal API, not a published one. If they change, the card shows an error and the rest of OpenChamber is unaffected.
- The monthly pool per plan (`GOAT` 70, `Pro` 30, `Max` 150, `Ultra` 300, `Go` 10, `Teams Pro` 40) is the published figure, kept in `PLANS` in `service/main.js`. Adjust it there if Command Code changes pricing.

## Files

```
package.json          manifest: service.provides = ["quota"], quota.providers = ["commandcode"]
service/main.js       the provider: POST /quota answers { ok, data }
```

No build step: the service is plain Node ESM.

## License

MIT
