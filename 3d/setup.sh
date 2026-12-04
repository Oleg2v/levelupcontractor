#!/usr/bin/env bash
# One setup for a cloud agent (Codex environment setup script) and for a local machine.
#
#   bash 3d/setup.sh                 site dependencies + headless browser for the checks
#   BUILD=1 bash 3d/setup.sh         also the first full build. Slow on a fresh machine: it makes
#                                    ~5,300 image variants (about an hour on 4 cores), cached in
#                                    node_modules/.astro afterwards (later builds take ~1 minute)
#   WITH_BLENDER=1 bash 3d/setup.sh  also Blender (bpy 4.2, Python 3.11) and the Poly Haven
#                                    assets (~900 MB) for 3d/blender/render_look.py
#
# Needs internet: registry.npmjs.org, the Playwright browser download, and with WITH_BLENDER
# also pypi.org, files.pythonhosted.org, api.polyhaven.com, dl.polyhaven.org.
# Safe to run again: every step skips what is already there.
set -euo pipefail
cd "$(dirname "$0")/.."

# ---- Node 22.23+ (Astro 7 requires it)
need=22
have=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)
if [ "$have" -lt "$need" ]; then
  if [ -s "${NVM_DIR:-$HOME/.nvm}/nvm.sh" ]; then . "${NVM_DIR:-$HOME/.nvm}/nvm.sh"; nvm install 22 >/dev/null; nvm use 22 >/dev/null
  else echo "Node $need+ is required (found $have). Install Node 22 and run again." >&2; exit 1; fi
fi
echo "node $(node -v)"

# ---- site dependencies
npm ci --no-audit --no-fund

# ---- Playwright + Chromium for 3d/tools/*.cjs and TypeScript for the type check (tools only, kept
# out of package.json; installed in one call because a later `npm i` drops earlier --no-save installs)
if [ ! -d node_modules/playwright ] || [ ! -d node_modules/typescript ]; then
  npm i --no-save --no-audit --no-fund playwright@1.63.0 typescript@7.0.2
fi
if [ ! -d "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}" ] || [ -z "$(ls -A "${PLAYWRIGHT_BROWSERS_PATH:-$HOME/.cache/ms-playwright}" 2>/dev/null)" ]; then
  if [ "$(id -u)" = 0 ]; then npx playwright install --with-deps chromium; else npx playwright install chromium; fi
fi

# ---- first full build (optional, see above); without it, work against `npx astro dev`
if [ "${BUILD:-0}" = 1 ]; then npm run build; fi

# ---- Blender (optional)
if [ "${WITH_BLENDER:-0}" = 1 ]; then
  if [ "$(id -u)" = 0 ] && command -v apt-get >/dev/null; then
    apt-get update -qq && apt-get install -y -qq libxrender1 libxxf86vm1 libxfixes3 libxi6 libxkbcommon0 libsm6 libgl1 >/dev/null || true
  fi
  PY=$(command -v python3.11 || true)
  if [ -z "$PY" ]; then
    command -v uv >/dev/null || pip install -q uv
    uv python install 3.11 && PY=$(uv python find 3.11)
  fi
  [ -x 3d/.cache/venv/bin/python ] || "$PY" -m venv 3d/.cache/venv
  3d/.cache/venv/bin/pip install -q bpy==4.2.0 numpy
  3d/.cache/venv/bin/python -I 3d/blender/fetch_assets.py 3d/.cache/assets
  echo "Blender ready: 3d/.cache/venv/bin/python -I 3d/blender/render_look.py 3d/.cache/assets 3d/.cache/look.png preview"
fi
echo "setup done"
