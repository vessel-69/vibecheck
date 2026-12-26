import os
import subprocess
import uuid
from pathlib import Path

from vibecheck.config import Config


class SandboxTimeout(Exception):
    pass


def build_docker_args(job: str, workdir: Path, out_dir: Path, image: str, name: str) -> list[str]:
    uid, gid = os.getuid(), os.getgid()
    if uid == 0:
        uid = gid = 1000
    return [
        "docker", "run",
        "--rm",
        "--network=none",
        "--read-only",
        "--tmpfs", "/tmp",
        "--memory=1g",
        "--cpus=1",
        "--pids-limit=128",
        "--cap-drop=ALL",
        "--security-opt", "no-new-privileges",
        "--user", f"{uid}:{gid}",
        "-e", "HOME=/tmp",
        "-v", f"{workdir}:/src:ro",
        "-v", f"{out_dir}:/out",
        "--name", name,
        image,
        job,
    ]


def _chown_tree(root: Path, uid: int, gid: int) -> None:
    os.chown(root, uid, gid, follow_symlinks=False)
    for dirpath, dirnames, filenames in os.walk(root, followlinks=False):
        for name in dirnames + filenames:
            os.chown(os.path.join(dirpath, name), uid, gid, follow_symlinks=False)


def run_job(job: str, workdir: Path, out_dir: Path, cfg: Config) -> subprocess.CompletedProcess[str]:
    workdir = Path(workdir)
    out_dir = Path(out_dir)
    if os.getuid() == 0:
        _chown_tree(workdir, 1000, 1000)
        os.chown(out_dir, 1000, 1000, follow_symlinks=False)
    name = f"vibecheck-{job}-{uuid.uuid4().hex[:12]}"
    args = build_docker_args(job, workdir, out_dir, cfg.scanner_image, name)
    try:
        return subprocess.run(args, capture_output=True, text=True, timeout=cfg.scan_timeout_s)
    except subprocess.TimeoutExpired:
        try:
            subprocess.run(["docker", "kill", name], capture_output=True, text=True, timeout=10)
        except (OSError, subprocess.TimeoutExpired):
            pass
        raise SandboxTimeout(f"{job} timed out after {cfg.scan_timeout_s}s") from None
