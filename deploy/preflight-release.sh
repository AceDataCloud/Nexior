#!/usr/bin/env bash
set -euo pipefail

: "${DEPLOYMENT:?DEPLOYMENT is required}"
: "${SERVICE:?SERVICE is required}"
: "${IMAGE_REPOSITORY:?IMAGE_REPOSITORY is required}"
NAMESPACE=${NAMESPACE:-acedatacloud}
ENV_FILE=${GITHUB_ENV:-/dev/stdout}
OUTPUT_PREFIX=${OUTPUT_PREFIX:-PREVIOUS}

python3 - "$DEPLOYMENT" "$SERVICE" "$IMAGE_REPOSITORY" "$NAMESPACE" "$ENV_FILE" "$OUTPUT_PREFIX" <<'PYTHON'
import json
import subprocess
import sys
import time

deployment, service, repository, namespace, env_file, prefix = sys.argv[1:]


def read(*args):
    command = ["kubectl", "--request-timeout=15s", "-n", namespace, "get", *args, "-o", "json"]
    for attempt in range(3):
        result = subprocess.run(command, text=True, capture_output=True)
        if result.returncode == 0:
            return json.loads(result.stdout)
        if attempt < 2:
            time.sleep(2 ** attempt)
    raise RuntimeError(result.stderr.strip() or "kubectl get failed")


def snapshot():
    target = read("deployment", deployment)
    spec, status = target["spec"], target["status"]
    desired = spec["replicas"]
    if (
        desired < 1
        or status.get("observedGeneration") != target["metadata"]["generation"]
        or any(status.get(key) != desired for key in ("updatedReplicas", "readyReplicas", "availableReplicas"))
        or status.get("replicas") != desired
        or status.get("unavailableReplicas", 0) != 0
    ):
        raise RuntimeError(f"{deployment} is not fully converged")

    endpoints = read("endpoints", service)
    names = [
        address["targetRef"]["name"]
        for subset in endpoints.get("subsets", [])
        for address in subset.get("addresses", [])
    ]
    if len(names) != desired or len(set(names)) != desired:
        raise RuntimeError(f"{service} endpoint count does not match {deployment} replicas")

    endpoint_pods = read("pods", *names)
    pods = endpoint_pods.get("items", [endpoint_pods])
    if {pod["metadata"]["name"] for pod in pods} != set(names):
        raise RuntimeError(f"{service} endpoint pods changed during readback")
    images = set()
    for pod in pods:
        if pod["metadata"].get("deletionTimestamp"):
            raise RuntimeError(f'{pod["metadata"]["name"]} is terminating')
        image = pod["spec"]["containers"][0]["image"]
        image_id = pod["status"]["containerStatuses"][0]["imageID"]
        if not image.startswith((repository + ":", repository + "@sha256:")):
            raise RuntimeError(f"Unexpected image: {image}")
        if not image_id.startswith(repository + "@sha256:"):
            raise RuntimeError(f"Unexpected image ID: {image_id}")
        images.add((image, image_id))
    if len(images) != 1:
        raise RuntimeError(f"{service} endpoints run mixed images")
    image, image_id = images.pop()
    if image != spec["template"]["spec"]["containers"][0]["image"]:
        raise RuntimeError(f"{service} endpoints still serve a previous deployment image")
    return names[0], image, image_id


try:
    pod, tagged_image, digest = snapshot()
except (RuntimeError, KeyError, IndexError) as error:
    sys.exit(str(error))

with open(env_file, "a") as output:
    print(f"{prefix}_IMAGE={digest}", file=output)
    print(f"{prefix}_POD={pod}", file=output)
    print(f"{prefix}_TAGGED_IMAGE={tagged_image}", file=output)
print(f"previous_image={digest}")
PYTHON
