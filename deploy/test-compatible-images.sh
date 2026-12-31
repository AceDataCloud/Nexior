#!/usr/bin/env bash
set -euo pipefail

app=${1:?app name is required}
tmp_dir=$(mktemp -d)
bridge_image="acedata/${app}:compat-bridge"
final_image="acedata/${app}:compat-final"
fixture_image="acedata/${app}:compat-previous"
bridge_container=
final_container=
cleanup() {
  [ -z "$bridge_container" ] || docker rm -f "$bridge_container" >/dev/null 2>&1 || true
  [ -z "$final_container" ] || docker rm -f "$final_container" >/dev/null 2>&1 || true
  rm -rf "$tmp_dir" .previous-assets .previous-release-assets
}
trap cleanup EXIT

mkdir -p "$tmp_dir/fixture" .previous-assets
cat > "$tmp_dir/fixture/Dockerfile" <<'DOCKERFILE'
FROM nginx:stable-alpine
RUN rm -rf /usr/share/nginx/html/* && mkdir -p /usr/share/nginx/html/assets /opt/acedata && \
    printf '%s\n' '<!doctype html><script src="/assets/old.js"></script><p>previous-release-marker</p>' > /usr/share/nginx/html/index.html && \
    printf '%s\n' 'console.log("old")' > /usr/share/nginx/html/assets/old.js && \
    printf '%s\n' 'old.js' > /opt/acedata/release-assets
DOCKERFILE
docker build -q -t "$fixture_image" "$tmp_dir/fixture"
printf '%s\n' 'console.log("old")' > .previous-assets/old.js
printf '%s\n' 'old.js' > .previous-release-assets

docker build -q -t "acedata/${app}:compat-default" .
docker build -q --target bridge --build-arg "PREVIOUS_IMAGE=$fixture_image" -t "$bridge_image" .
docker build -q --target final --build-arg "PREVIOUS_IMAGE=$fixture_image" -t "$final_image" .

run_image() {
  local name=$1 image=$2
  shift 2
  docker run -d --name "$name" "$@" "$image"
  for _ in $(seq 1 30); do
    docker exec "$name" wget -qO- http://127.0.0.1/ >/dev/null 2>&1 && return 0
    sleep 1
  done
  docker logs "$name" >&2
  return 1
}

bridge_container="${app}-compat-bridge"
final_container="${app}-compat-final"
run_image "$bridge_container" "$bridge_image"
if [ "$app" = platform-frontend ]; then
  run_image "$final_container" "$final_image" \
    -e AUTH_BACKEND_URL=http://127.0.0.1 \
    -e PLATFORM_BACKEND_URL=http://127.0.0.1 \
    -e DEBUG_AGENT_URL=http://127.0.0.1 \
    -e SHORTURL_BACKEND_URL=http://127.0.0.1 \
    -e AICHAT_BACKEND_URL=http://127.0.0.1 \
    -e EXCHANGE_RATE_BACKEND_URL=http://127.0.0.1
else
  run_image "$final_container" "$final_image"
fi

docker exec "$bridge_container" wget -qO- http://127.0.0.1/ | grep -q previous-release-marker
if docker exec "$final_container" wget -qO- http://127.0.0.1/ | grep -q previous-release-marker; then
  echo 'final image still serves previous HTML' >&2
  exit 1
fi
for container in "$bridge_container" "$final_container"; do
  docker exec "$container" wget -qO- http://127.0.0.1/assets/old.js | grep -q 'console.log'
done
if [ "$app" = studio-frontend ]; then
  docker exec "$final_container" nginx -T > "$tmp_dir/self-hosted.conf" 2>&1
  grep -Fq 'proxy_pass https://platform.acedata.cloud;' "$tmp_dir/self-hosted.conf"
  docker run --rm --add-host platform-frontend.acedatacloud.svc.cluster.local:127.0.0.1 \
    -e NGINX_ENVSUBST_TEMPLATE_DIR=/etc/nginx/studio-templates "$final_image" nginx -T > "$tmp_dir/hosted.conf" 2>&1
  grep -Fq 'proxy_pass http://platform-frontend.acedatacloud.svc.cluster.local:8083;' "$tmp_dir/hosted.conf"
  grep -Fq 'proxy_set_header Client-IP $http_client_ip;' "$tmp_dir/hosted.conf"
  if grep -Fq 'proxy_pass https://platform.acedata.cloud;' "$tmp_dir/hosted.conf"; then
    echo 'hosted Studio still uses the public Platform origin' >&2
    exit 1
  fi
fi
# A final image may serve the old chunk, but must not carry it into a third release.
for container in "$bridge_container" "$final_container"; do
  docker exec "$container" test -s /opt/acedata/release-assets
done
if docker exec "$final_container" cat /opt/acedata/release-assets | grep -Fx old.js >/dev/null; then
  echo 'previous-only chunk leaked into the new release manifest' >&2
  exit 1
fi
current_asset=$(docker exec "$final_container" sed -n '1p' /opt/acedata/release-assets)
[ -n "$current_asset" ]
for container in "$bridge_container" "$final_container"; do
  docker exec "$container" wget -qO- "http://127.0.0.1/assets/$current_asset" >/dev/null
done

# A missing lazy chunk must remain an uncacheable 404, never an HTML success.
for extension in js css; do
  headers=$(printf 'GET /assets/missing-release-asset.%s HTTP/1.0\r\nHost: localhost\r\n\r\n' "$extension" | \
    docker exec -i "$final_container" nc 127.0.0.1 80)
  printf '%s\n' "$headers" | grep 'HTTP/1.1 404' >/dev/null
  printf '%s\n' "$headers" | grep -i 'Cache-Control: no-store' >/dev/null
  if printf '%s\n' "$headers" | grep -i 'immutable' >/dev/null; then
    echo "missing $extension asset is cacheable" >&2
    exit 1
  fi
done
for extension in js css; do
  current_asset=$(docker exec "$final_container" sh -c \
    "grep '\.$extension$' /opt/acedata/release-assets | head -n 1")
  [ -n "$current_asset" ]
  case "$extension" in js) content_type=javascript ;; css) content_type=text/css ;; esac
  for container in "$bridge_container" "$final_container"; do
    headers=$(docker exec "$container" wget -S -O /dev/null \
      "http://127.0.0.1/assets/$current_asset" 2>&1)
    printf '%s\n' "$headers" | grep -i "Content-Type:.*$content_type" >/dev/null
  done
  printf '%s\n' "$headers" | grep -i 'Cache-Control: public, max-age=31536000, immutable' >/dev/null
done

echo "compatible image targets verified for $app"
