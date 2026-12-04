# Prompt for the coding agent

Paste the text below as the task. Pick the strongest model and the highest reasoning level available.

---

Read `AGENTS.md`, then `3d/README.md`, in full, before changing anything.

Your task is the ADU Studio 3D upgrade described in `3d/README.md`, end to end. Do steps 1 to 5 of section 6. The bar is an Awwwards Site of the Day winner: calm, expensive-feeling motion and a look that matches `3d/reference/adu-look-blender.jpg`. The owner's complaints about the current version are:

- option switching is janky;
- the house stretches when the size changes;
- something flickers.

None of that may remain. Concretely:

- 0 flicker and 0 blank frames in `node 3d/tools/motion.cjs`, at 1440x900 and at `VP=390x844`.
- A real size morph: walls extend, the roof follows, and windows and doors keep their real size. Never a scale or stretch.
- Interruptible 350 to 700 ms transitions for every change, with the camera and labels on the same curve.
- 60 fps.
- Homepage loading no worse than before.

How to work:

- **Measure first.** Run `bash 3d/setup.sh` if it has not run, then build, preview and run every check. Save the "before" numbers.
- **Then fix**, in the order of section 6.
- **Commit after each step** on a branch `codex/studio-3d`, and keep the site building after every commit.
- **Look at the recorded frames and screenshots yourself.** Passing the meter is not enough. If a transition looks cheap, keep iterating.
- **Never** deploy, touch `levelupcontractor.com`, commit secrets, or commit raw assets, `.blend` or `.hdr` files.

When done, open a pull request into `claude/level-up-contractor-homepage-2w9uaz` with the report from section 7 of `3d/README.md`:

- what changed;
- the numbers before and after;
- screenshots;
- what you could not verify.
