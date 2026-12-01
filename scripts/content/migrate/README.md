# Content migration (one-off)

How `src/content/pages`, `src/content/blog`, `src/assets/photos/site` and `docs/migration/{content-edits,media}.md`
were produced from the WordPress scrape. Kept so every edit can be traced and the run repeated after Ray's answers.
Re-running overwrites those files, so do not re-run once the JSON has been edited by hand or by the admin.

The edit decisions live in `page_specs.py` and `post_specs.py` (one line per deletion or fix, with its rule);
`media.py` holds the photo exclusions. Everything else is mechanical.

```sh
export LU_SRC=/path/to/scrape          # holds content/, blog/, media/ (read-only input)
export LU_WORK=/tmp/content-migrate    # scratch: media plan, dims, logs
python3 scripts/content/migrate/run.py plan                      # build in memory, write the media plan
node scripts/content/migrate/encode.mjs "$LU_WORK/media-plan.json" src/assets/photos/site "$LU_WORK/dims.json"
python3 scripts/content/migrate/run.py final                     # write the JSON with real image sizes
python3 scripts/content/migrate/docs.py                          # write docs/migration/content-edits.md and media.md
node scripts/content/verify.ts --source "$LU_SRC"                # check everything
```

`encode.mjs` runs from the repo root (it loads sharp from `node_modules`), one image at a time.
`match_previews.py` produced the two preview matches hard-coded in `media.py` (`PREVIEW_MATCH`).
Requirements: Python 3 with Pillow and NumPy (only for `match_previews.py` and the letterbox crop), Node 22.
