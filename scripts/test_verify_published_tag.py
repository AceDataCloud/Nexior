import io
import json
import os
from pathlib import Path
import subprocess
import tarfile
import tempfile
import unittest

SCRIPT = Path(__file__).with_name("verify_published_tag.sh").resolve()
PACKAGE = "@acedatacloud/nexior"
VERSION = "3.395.0"
TAG = f"{PACKAGE}_v{VERSION}"


class PublishedTagTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        self.git("init", "-q")
        (self.root / "package.json").write_text(json.dumps({"name": PACKAGE, "version": VERSION}))
        self.git("add", "package.json")
        self.git("-c", "user.name=Publisher", "-c", "user.email=ci@example.com", "-c", "commit.gpgsign=false",
                 "commit", "-qm", "publish")
        self.git("tag", TAG)
        self.git("update-ref", "refs/remotes/origin/main", "HEAD")
        (self.root / "initial-tags").write_text("")
        curl = self.root / "curl"
        curl.write_text('#!/bin/bash\ncp "$FIXTURE" "${!#}"\n')
        curl.chmod(0o755)

    def git(self, *args):
        subprocess.run(["git", *args], cwd=self.root, check=True, capture_output=True)

    def verify(self, name=PACKAGE, version=VERSION, receipt=""):
        content = json.dumps({"name": name, "version": version}).encode()
        with tarfile.open(self.root / "package.tgz", "w:gz") as archive:
            item = tarfile.TarInfo("package/package.json")
            item.size = len(content)
            archive.addfile(item, io.BytesIO(content))
        env = dict(os.environ, PATH=f"{self.root}:{os.environ['PATH']}", FIXTURE=str(self.root / "package.tgz"))
        return subprocess.run(["bash", str(SCRIPT), PACKAGE, VERSION, "initial-tags", receipt],
                              cwd=self.root, env=env, capture_output=True).returncode

    def test_publisher_receipt_handles_an_unavailable_tarball(self):
        # Exercise the actual hook with its documented name/version arguments.
        receipt = self.root / "receipt.json"
        config = SCRIPT.parents[1] / "beachball.config.js"
        subprocess.run(["node", "-e", "require(process.argv[1]).hooks.postpublish('.',process.argv[2],process.argv[3])",
                        str(config), PACKAGE, VERSION], env=dict(os.environ, NEXIOR_NPM_PUBLISH_RECEIPT=str(receipt)), check=True)
        (self.root / "curl").write_text("#!/bin/bash\nexit 22\n")
        self.assertEqual(self.verify(receipt=str(receipt)), 0)
        receipt.write_text(json.dumps({"name": PACKAGE, "version": "3.394.0"}))
        self.assertNotEqual(self.verify(receipt=str(receipt)), 0)

    def test_confirms_new_main_tag_and_exact_public_package(self):
        self.assertEqual(self.verify(), 0)

    def test_rejects_existing_tag_or_unavailable_baseline(self):
        baseline = self.root / "initial-tags"
        baseline.write_text(f"refs/tags/{TAG}\n")
        self.assertNotEqual(self.verify(), 0)
        baseline.unlink()
        self.assertNotEqual(self.verify(), 0)

    def test_rejects_different_public_package_or_version(self):
        self.assertNotEqual(self.verify(name="other"), 0)
        self.assertNotEqual(self.verify(version="3.394.0"), 0)

    def test_rejects_tag_outside_main(self):
        self.git("-c", "user.name=Publisher", "-c", "user.email=ci@example.com", "-c", "commit.gpgsign=false",
                 "commit", "--allow-empty", "-qm", "off main")
        self.git("tag", "-f", TAG)
        self.assertNotEqual(self.verify(), 0)
