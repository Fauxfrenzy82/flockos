# Flock OS inference service

This folder contains the optional CPU inference service used by the Next.js app through `FLOCK_MODEL_URL`.

## Initial model candidate

- Runtime: `llama.cpp` server, CPU container.
- Model: `ggml-org/Qwen3-0.6B-GGUF:Q4_0`.
- Approximate quantized weights: 429 MB.
- API: OpenAI-compatible `POST /v1/chat/completions`, with JSON-schema constrained output.

This is a benchmark candidate, not a claim that a 0.6B model is already accurate enough for production farm records. Keep the deterministic parser active as the fallback and compare model output against a labelled Flock test set before relying on it.

## Render deployment

Create a separate Render **Docker web service** from this repository with root directory `inference`, Dockerfile `./Dockerfile`, region `singapore`, and health check `/health`. The service must have enough RAM for the model weights plus inference context; the 512 MB free instance is not a safe target for this 429 MB model. A 1–2 GB RAM instance is the sensible first benchmark. Render currently lists 1 CPU / 2 GB at $25 per month; a 512 MB instance starts at $7 but is not a safe target for the current 429 MB model. Free web services sleep after 15 minutes and use a shared 750-hour monthly allowance, so keep-alive pings are not a free always-on strategy. Do not provision a paid instance without the owner's approval.

After deployment, set the Vercel environment variable:

- `FLOCK_MODEL_URL=https://<your-render-service>/v1`
- `FLOCK_MODEL_NAME=ggml-org/Qwen3-0.6B-GGUF`
- `FLOCK_MODEL_API_KEY=<same secret configured on the inference service>`

Protect the public inference endpoint with an API key or a private network/reverse proxy before connecting it to the app. Never leave a public model endpoint unauthenticated.

## Operational checks

- `GET /health` should report the model loaded.
- `GET /v1/models` should list the loaded model.
- Test multi-event entries, UGX shorthand, date expressions, partial payments, ambiguous phrases, and unsupported activities.
- Keep all extracted events in editable preview; only confirmed events reach Neon.
