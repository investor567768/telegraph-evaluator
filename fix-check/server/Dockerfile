# Serves the Fix Check and Clock Check adapters with Telegraph's own server (adapterexec). Build from the top folder of this repository.
FROM golang:1.25.7-bookworm AS build
ARG KIT=5a91ed1fcb0937a257f9f0107ea617a7f2ad221a
RUN git clone -q https://github.com/telegraphprotocol/telegraph-wasm-baseline /kit && cd /kit && git checkout -q $KIT \
 && bash scripts/download-foundation.sh /foundation \
 && CGO_ENABLED=1 go build -o /adapterexec ./cmd/adapterexec

FROM python:3.12-slim-bookworm
COPY --from=build /foundation /foundation
COPY --from=build /adapterexec /usr/local/bin/adapterexec
RUN adapterexec -h 2>&1 | grep -q package  # the build stops here if the program cannot run
COPY fix-check/server/front.py fix-check/server/start.sh /app/
COPY fix-check/adapter/SECURITY_REVIEW.safetensors clock-check/adapter/SLA_COMPLIANCE.safetensors /app/
ENV FOUNDATION_MODEL_PATH=/foundation/foundation.json \
    FOUNDATION_MODEL_HASH=ec915083f2861de46875bfafee1a9c93070d81d71a91cb22689a4adb4705b726 \
    FOUNDATION_MODEL_VERSION=minicheck-deberta-v3-large \
    FOUNDATION_ENGINE_WASM_PATH=/foundation/foundation_engine.wasm \
    FOUNDATION_ENGINE_WASM_HASH=95436331aebd81ba5db9c21aa77fdf338cafbe270d574dd1299ab98a82f369bf \
    HOST=0.0.0.0 PORT=8081 PYTHONUNBUFFERED=1
CMD ["bash", "/app/start.sh"]
