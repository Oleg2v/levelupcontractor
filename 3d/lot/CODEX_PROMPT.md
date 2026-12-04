# Prompt for the coding agent: ADU Lot Planner

Paste the text below as the task. Pick the strongest model and the highest reasoning level available. This task is independent of the ADU Studio 3D task (`3d/CODEX_PROMPT.md`) and can run at the same time.

---

Read `AGENTS.md`, then `3d/lot/README.md`, in full, before changing anything.

Your task is the ADU Lot Planner described in `3d/lot/README.md`, end to end: steps 1 to 7 of section 8. It is a new page, `/adu-on-your-lot/`:

1. A homeowner types their address.
2. The page flies from a map of the San Fernando Valley down to their street.
3. The block builds itself as an architect's model from Los Angeles County public records: the real lot lines, and every building at its recorded height.
4. An ADU lands in their backyard, to scale.
5. They can move it, turn it, resize it, convert their garage, and watch the real sun's shadows through the day.
6. Then they ask for a consultation, and the lead carries a picture of their plan.

The bar is an Awwwards Site of the Day winner. Every scene has designed, interruptible motion, nothing ever flickers or jumps, and it holds 60 fps. It also has to be honest: it only shows what the records show, and it never promises approval.

What is already done for you:
- **The data sources are verified**, including their terms (commercial use is licensed) and cross-origin access. See section 4 of the brief.
- **`3d/tools/lot/fetch-lot.mjs`** is a working data probe and the reference implementation of "address → lot". Port it to TypeScript.
- **`3d/lot/fixtures/`** holds 8 anonymized real lots (typical, narrow, pie, corner, tight, hillside, large, burbank). Build and test everything against them through the `?lot-debug` hook; tests never call the County services.

How to work:
- **Branch:** work on `codex/lot-planner` from `claude/level-up-contractor-homepage-2w9uaz`.
- **Order:** follow section 8, one commit per step, and keep the site building after every commit.
- **Do not edit the Studio:** nothing under `src/components/studio/`, `3d/tools/motion.cjs` or `3d/README.md`, because another agent is working there. Importing the Studio's pure modules is expected.
- **Measure and look:** write the checks and the motion meter described in section 7, run them at 1440x900 and 390x844, and look at the screenshots and frames yourself. If something looks cheap, keep iterating.
- **Never:**
  - request the County's money fields;
  - show prices or superlatives;
  - invent legal rules or facts about the company;
  - deploy;
  - touch `levelupcontractor.com`;
  - commit secrets or heavy raw assets.

When done, open a pull request into `claude/level-up-contractor-homepage-2w9uaz` with the report from section 9 of `3d/lot/README.md`:
- the fit table for all fixtures;
- screenshots of every scene;
- the motion and Lighthouse numbers;
- bytes per loading stage;
- what you could not verify.
