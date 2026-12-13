from __future__ import annotations

import json
import os
import subprocess
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SCRIPT = ROOT / "deploy/preflight-release.sh"
REPOSITORY = "example.invalid/frontend"
IMAGE = f"{REPOSITORY}:release"
DIGEST = f"{REPOSITORY}@sha256:012345"
MOCK = """#!/usr/bin/env python3
import json
import os
import sys
from pathlib import Path
fixture = json.loads(Path(os.environ["KUBE_FIXTURE"]).read_text())
resource = sys.argv[sys.argv.index("get") + 1]
if resource == "deployment" and fixture.get("retry"):
    marker = Path(os.environ["KUBE_FIXTURE"]).with_suffix(".seen")
    if not marker.exists():
        marker.touch()
        sys.exit("temporary timeout")
print(json.dumps(fixture[resource]))
"""


class ReleasePreflightTest(unittest.TestCase):
    def run_snapshot(self, *, change_image=False, retry=False, extra_replica=False):
        pods = [
            {"metadata": {"name": name},
             "spec": {"containers": [{"image": IMAGE}]},
             "status": {"containerStatuses": [{"imageID": DIGEST}]}}
            for name in ("first", "second")
        ]
        if change_image:
            pods[1]["spec"]["containers"][0]["image"] = f"{REPOSITORY}:old"
        fixture = {
            "retry": retry,
            "deployment": {
                "metadata": {"generation": 2},
                "spec": {"replicas": 2, "template": {"spec": {"containers": [{"image": IMAGE}]}}},
                "status": {"observedGeneration": 2, "replicas": 3 if extra_replica else 2,
                           "updatedReplicas": 2, "readyReplicas": 2, "availableReplicas": 2},
            },
            "endpoints": {"subsets": [{"addresses": [{"targetRef": {"name": name}}
                                                    for name in ("first", "second")]}]},
            "pods": {"items": pods},
        }
        with tempfile.TemporaryDirectory() as directory:
            tmp = Path(directory)
            (tmp / "kubectl").write_text(MOCK)
            (tmp / "kubectl").chmod(0o755)
            (tmp / "fixture.json").write_text(json.dumps(fixture))
            env = dict(os.environ, PATH=f"{tmp}:{os.environ['PATH']}", KUBE_FIXTURE=str(tmp / "fixture.json"),
                       DEPLOYMENT="frontend", SERVICE="frontend", IMAGE_REPOSITORY=REPOSITORY,
                       GITHUB_ENV=str(tmp / "release.env"))
            result = subprocess.run(["bash", str(SCRIPT)], env=env, text=True, capture_output=True)
            output = (tmp / "release.env").read_text() if (tmp / "release.env").exists() else ""
            return result, output

    def test_retries_a_transient_api_failure(self):
        result, output = self.run_snapshot(retry=True)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertIn(f"PREVIOUS_IMAGE={DIGEST}", output)
        self.assertIn(f"PREVIOUS_TAGGED_IMAGE={IMAGE}", output)

    def test_refuses_mixed_endpoints(self):
        result, output = self.run_snapshot(change_image=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("mixed images", result.stderr)
        self.assertEqual(output, "")

    def test_waits_for_extra_replicas_to_exit(self):
        result, output = self.run_snapshot(extra_replica=True)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("not fully converged", result.stderr)
        self.assertEqual(output, "")
