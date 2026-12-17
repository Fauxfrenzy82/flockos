FROM ghcr.io/ggml-org/llama.cpp:server

# Small CPU-first candidate. The app remains usable without this service.
# Override the model by changing LLAMA_ARG_HF_REPO at deploy time.
ENV LLAMA_ARG_HF_REPO=ggml-org/Qwen3-0.6B-GGUF:Q4_0
ENV LLAMA_ARG_HOST=0.0.0.0
ENV LLAMA_ARG_PORT=10000
ENV LLAMA_ARG_CTX_SIZE=4096
ENV LLAMA_ARG_N_PARALLEL=2
ENV LLAMA_ARG_ALIAS=local-flock-model
ENV LLAMA_ARG_NO_MMAP=0

EXPOSE 10000

# Configure LLAMA_API_KEY as a secret in the Render service settings.
