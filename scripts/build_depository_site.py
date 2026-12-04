#!/usr/bin/env python3
"""Build the deploy folder for the Vercel project 'depository-tracking' (AB, 4 Dec 2026).

    python3 scripts/build_depository_site.py            # writes deploy/depository-tracking/

The same dashboard as dashboard/, with three differences so a second deployment is safe and stays fresh:
  1. No crons and no cron endpoints (api/trigger-*.js): the main ExchangesDash deployment owns the live-poll and
     scheduled triggers; a second copy must never fire them.
  2. No data/ folder: /data/* is proxied to the public upstream repo (sucaanalytics-max/ExchangesDash, main), the
     same files the main site's bots commit each day, so the exchange views are as fresh as the main site.
  3. No ignoreCommand (it is for git-triggered builds; this project is deployed from the CLI).
Brokers and CDSL read Supabase through /api/brokers and /api/cdsl (env BROKERS_SUPABASE_KEY, publishable, read-only).
Sign-in middleware is kept as is: it enforces nothing unless AUTH_REQUIRED=1 (not set: the site is public, AB's choice).
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'dashboard'
OUT = ROOT / 'deploy' / 'depository-tracking'
UPSTREAM_DATA = 'https://raw.githubusercontent.com/sucaanalytics-max/ExchangesDash/main/dashboard/data'
SKIP_DIRS = {'data', '.vercel'}
SKIP_FILES = {'vercel-ignore-build.sh'}


def build():
    if OUT.exists():
        vercel_link = OUT / '.vercel'
        keep = vercel_link.exists() and shutil.copytree(vercel_link, OUT.parent / '.vercel-keep', dirs_exist_ok=True)
        shutil.rmtree(OUT)
    else:
        keep = False
    OUT.mkdir(parents=True)
    for p in SRC.iterdir():
        if p.name in SKIP_DIRS or p.name in SKIP_FILES:
            continue
        if p.is_dir():
            shutil.copytree(p, OUT / p.name, ignore=shutil.ignore_patterns('trigger-*.js') if p.name == 'api' else None)
        else:
            shutil.copy2(p, OUT / p.name)
    if keep:
        shutil.move(str(OUT.parent / '.vercel-keep'), str(OUT / '.vercel'))

    cfg = json.loads((SRC / 'vercel.json').read_text())
    cfg.pop('crons', None)
    cfg.pop('ignoreCommand', None)
    cfg['functions'] = {k: v for k, v in cfg.get('functions', {}).items() if 'trigger-' not in k}
    cfg['rewrites'] = [{'source': '/data/:path*', 'destination': UPSTREAM_DATA + '/:path*'}] + cfg.get('rewrites', [])
    (OUT / 'vercel.json').write_text(json.dumps(cfg, indent=2) + '\n')
    return OUT


if __name__ == '__main__':
    out = build()
    files = [p for p in out.rglob('*') if p.is_file() and '.vercel' not in p.parts]
    print(f'{out}: {len(files)} files, {sum(p.stat().st_size for p in files) / 1e6:.1f} MB')
