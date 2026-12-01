# Content migration (one-off)

How `src/content/pages`, `src/content/blog`, `src/assets/photos/site` and `docs/migration/{content-edits,media}.md`
were produced from the WordPress scrape. Kept so every edit can be traced and the run repeated after Ray's answers.
Re-running overwrites those files, so do not re-run once the JSON has been edited by hand or by the admin.

The edit decisions live in `page_specs.py` and `post_specs.py` (one line per deletion or fix, with its rule);
`media.py` holds the photo exclusions and the duplicate decisions. Everything else is mechanical.

```sh
export LU_SRC=/path/to/scrape          # holds content/, blog/, media/ (read-only input)
export LU_INLINE=/path/to/inline       # the blog inline originals fetched once by fetch_inline.py (see below)
export LU_WORK=/tmp/content-migrate    # scratch: media plan, dims, logs
python3 scripts/content/migrate/run.py plan                      # build in memory, write the media plan
node scripts/content/migrate/encode.mjs "$LU_WORK/media-plan.json" src/assets/photos/site "$LU_WORK/dims.json"
python3 scripts/content/migrate/run.py final                     # write the JSON with real image sizes
python3 scripts/content/migrate/docs.py                          # write docs/migration/content-edits.md and media.md
node scripts/content/verify.ts --source "$LU_SRC"                # check everything
```

`encode.mjs` runs from the repo root (it loads sharp from `node_modules`), one image at a time.
`match_previews.py` produced the two preview matches hard-coded in `media.py` (`PREVIEW_MATCH`).
Requirements: Python 3 with Pillow and NumPy (only for `match_previews.py`, the letterbox crop and `fetch_inline.py`),
Node 22.

## Blog inline photos (`LU_INLINE`)

The scrape downloaded the pages' photos and the posts' featured images, not the photos inside the posts (52 uses,
42 files, 38 posts). `fetch_inline.py` downloaded exactly those 42 files once, on December 1, 2026, when a one-time
download was allowed: plain GET, one request at a time, at least 1 s apart, only
`https://levelupcontractor.com/wp-content/uploads/`, the unscaled original where WordPress made a `-scaled` copy.
It writes the files, `download-log.jsonl` and the manifest `inline-media.json` into one folder; `media.py` reads that
folder when `LU_INLINE` points at it. Files already on disk are never requested again. Without `LU_INLINE` those
photos are reported missing and dropped from the posts again (and `verify.ts` reports their files as orphans).

In `media.py`, `INLINE_SAME` maps the downloads that are the same photo as one already stored (the stored file is
used), `EXCLUDE` holds the one that was left out (4291, AI-edited), and `RIGHTS_TO_CONFIRM` the photo whose metadata
names another author. Photos used only inside posts go to `blog/inline` at up to 1800 px.
