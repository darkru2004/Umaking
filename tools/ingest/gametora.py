#!/usr/bin/env python3
"""P02: manifest inventory and opt-in local payload acquisition (stdlib only)."""
import argparse
import datetime as dt
import hashlib
import json
import re
import tempfile
import time
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

BASE = "https://gametora.com/data/"
MANIFEST = BASE + "manifests/umamusume.json"
KEYS = (
    "ko/skills", "skills", "racetracks", "racetracks_extended", "races",
    "ko/layout_data", "layout_data", "ko/events/champions-meeting",
    "ko/events/league-of-heroes", "events/champions-meeting",
    "events/league-of-heroes", "static/skill_conditions",
    "static/skill_condition_values", "static/skill_effect_values",
    "character-cards", "characters", "support-cards", "support_effects",
    "ko/gacha/char-standard", "ko/gacha/support-standard",
    "ko/db-files/succession_relation", "ko/db-files/succession_relation_member",
    "db-files/succession_relation", "db-files/succession_relation_member",
    "factors", "evolutions", "scenarios", "ko/foresight/timeline",
    "ko/foresight/predicted_releases",
)

def fetch(url):
    with urlopen(Request(url, headers={"User-Agent": "Umaking-data-research/0.1",
                                       "Accept": "application/json"}), timeout=45) as response:
        body = response.read(64 * 1024 * 1024 + 1)
    if len(body) > 64 * 1024 * 1024:
        raise ValueError("payload exceeds 64 MiB")
    obj = json.loads(body)
    if not isinstance(obj, (dict, list)):
        raise ValueError("unexpected JSON root")
    return body, obj

def atomic(path, body):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as f:
        f.write(body)
        temp = Path(f.name)
    temp.replace(path)

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("--cache", type=Path, default=Path.home() / ".cache/umaking/gametora")
    p.add_argument("--download", action="store_true", help="fetch selected JSON into local cache")
    p.add_argument("--key", action="append", choices=KEYS, help="limit selected documents")
    args = p.parse_args()
    cache = args.cache.expanduser().resolve()
    repo = Path(__file__).resolve().parents[2]
    if cache == repo or repo in cache.parents:
        p.error("raw cache must be outside repository")
    raw, manifest = fetch(MANIFEST)
    keys = args.key or KEYS
    if not isinstance(manifest, dict):
        raise ValueError("manifest is not an object")
    missing = [k for k in keys if not re.fullmatch(r"[a-fA-F0-9]{8}", str(manifest.get(k, "")))]
    if missing:
        raise ValueError("missing or changed manifest entries: " + ", ".join(missing))
    digest = hashlib.sha256(raw).hexdigest()
    inventory = {"manifest": MANIFEST, "sha256": digest,
                 "asOf": dt.datetime.now(dt.timezone.utc).isoformat(),
                 "documents": []}
    for key in keys:
        h = manifest[key]
        filename = key + "." + h + ".json"
        url = BASE + "umamusume/" + quote(filename, safe="/")
        row = {"key": key, "upstreamHash": h, "url": url, "status": "listed"}
        if args.download:
            dest = cache / "payloads" / filename
            if dest.exists():
                body = dest.read_bytes()
                obj = json.loads(body)
                if not isinstance(obj, (dict, list)):
                    raise ValueError("invalid cached JSON")
                row["status"] = "cached"
            else:
                time.sleep(1.0)
                body, _ = fetch(url)
                atomic(dest, body)
                row["status"] = "downloaded"
            row["sha256"] = hashlib.sha256(body).hexdigest()
        inventory["documents"].append(row)
    if args.download:
        atomic(cache / "manifests" / (digest + ".json"), raw)
        atomic(cache / "inventory.json", json.dumps(inventory, ensure_ascii=False, indent=2).encode())
    print(json.dumps(inventory, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
