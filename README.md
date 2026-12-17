# Flock OS

A broiler-first flock and farm ledger. Natural-language entries are interpreted into reviewable events; deterministic PostgreSQL-backed accounting calculates flock counts, expenses, sales, and batch performance.

## Stack
- Next.js App Router + TypeScript
- Neon PostgreSQL
- Vercel deployment
- Flock-specific deterministic parser with multi-event splitting, UGX shorthand, number words, date hints, and explicit unmatched-language prompts
- Optional CPU-hosted model via llama.cpp using schema-constrained JSON and the OpenAI-compatible chat endpoint

## Intelligence architecture
1. Farmer submits a journal entry with the selected active batch.
2. The deterministic parser extracts known poultry activities and provides unmatched phrases for clarification.
3. If configured, the model receives the entry, deterministic hints, and active batch bird count. It may interpret flexible phrasing but cannot calculate accounts.
4. Model output is checked against event types and numeric constraints. Invalid suggestions are excluded; sale cash is never inferred from sale value.
5. The farmer edits and explicitly confirms each event before it is written to Neon.

The rules engine works without a model key. A model endpoint must be protected with `LLAMA_API_KEY` and connected through `FLOCK_MODEL_URL` plus `FLOCK_MODEL_API_KEY`. See [inference/README.md](inference/README.md) before provisioning the optional inference service.

## Accounting model
- Bird balance includes chick purchases, additions and transfers in, less mortality, sales, personal consumption and transfers out.
- Feed purchases create stock; feed usage reduces stock and is valued at weighted-average purchase cost per unit.
- Chick, feed and operating costs are allocated across sold, lost and retained birds for production-cost valuation.
- Cash received/paid is separate from sale value and incurred cost; unknown payment status is not silently treated as cash.
- Opening flock value and the cost of each addition/transfer are captured where known; batch profit remains unavailable when any required cost basis, feed valuation, or stock balance is incomplete.
- Batch event submission validates bird/feed balances and writes a multi-event entry atomically.

## Access mode
PIN activation is disabled temporarily at the owner's request. The dashboard and API are currently open to anyone with the URL; restore authentication before using this with private or financially sensitive records.

## Checks
Run `npm run typecheck`, `npm run test:intelligence`, and `npm run build`.
