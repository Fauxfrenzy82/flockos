# Flock OS

A broiler-first flock and farm ledger. Natural-language entries are interpreted into reviewable events; deterministic PostgreSQL-backed accounting calculates flock counts, expenses, sales, and batch performance.

## Stack
- Next.js App Router + TypeScript
- Neon PostgreSQL
- Vercel deployment
- Flock-specific deterministic parser with multi-event splitting, UGX shorthand, number words, date hints, and explicit unmatched-language prompts
- FlockTiny: a 4,307-parameter, int8-quantized phrase classifier trained from scratch and executed locally inside the Next.js server

## Intelligence architecture
1. Farmer submits a journal entry with the selected active batch.
2. Deterministic rules parse known events, quantities, UGX values, dates and units.
3. FlockTiny classifies unfamiliar phrasing into one of 18 farm event types or unknown. It runs in-process; no separate inference service, model API, paid token usage or keep-alive ping is required.
4. Deterministic extraction and validation handle all numeric fields. Low-confidence language remains unmatched; the model never calculates accounts or invents payment values.
5. The farmer edits and explicitly confirms every draft before it is written to Neon.

FlockTiny is a narrow phrase classifier, not a generative LLM. It currently trains on synthetic examples. Its synthetic validation score is not a real-farm accuracy claim. Real-world evaluation and farmer-correction data are required before treating it as dependable.

Train with `python model/train.py --output lib/flock-tiny-model.json`. See [model/README.md](model/README.md).

## Accounting model
- Bird balance includes chick purchases, additions and transfers in, less mortality, sales, personal consumption and transfers out.
- Feed purchases create stock; feed usage reduces stock and is valued at weighted-average purchase cost per unit.
- Chick, feed and operating costs are allocated across sold, lost and retained birds for production-cost valuation.
- Cash received/paid is separate from sale value and incurred cost; unknown payment status is not silently treated as cash.
- Opening flock value and the cost of each addition/transfer are captured where known; batch profit remains unavailable when any required cost basis, feed valuation, or stock balance is incomplete.
- Event submission checks bird and feed balances in date order (including backdated entries) before inserting a multi-event journal entry in one SQL statement. Simultaneous writes still need a database-level per-batch lock before multi-user use.

## Access mode
PIN activation is disabled temporarily at the owner's request. The dashboard and API are currently open to anyone with the URL; restore authentication before using this with private or financially sensitive records.

## Checks
Run `npm run typecheck`, `npm run test:intelligence`, and `npm run build`.
