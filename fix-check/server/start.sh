#!/usr/bin/env bash
# The two scorers, Fix Check and Clock Check, listen inside the container only. If any part stops, the container stops and the host starts it again.
adapterexec --package /app/SECURITY_REVIEW.safetensors --listen 127.0.0.1:9090 &
adapterexec --package /app/SLA_COMPLIANCE.safetensors --listen 127.0.0.1:9091 &
python /app/front.py "$PORT" http://127.0.0.1:9090/ http://127.0.0.1:9091/ &
wait -n
exit 1
