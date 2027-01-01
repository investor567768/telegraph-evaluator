#!/usr/bin/env bash
# The scorer listens inside the container only. If either part stops, the container stops and the host starts it again.
adapterexec --package /app/SECURITY_REVIEW.safetensors --listen 127.0.0.1:9090 &
python /app/front.py "$PORT" http://127.0.0.1:9090/ &
wait -n
exit 1
