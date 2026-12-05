# ADU Studio baseline

Measured from `0b2a670` on Windows, using Chromium and an NVIDIA GeForce GTX 1660. The unmodified production build generated the site but failed in the first-paint integration because its ignore list used `/` while Windows returned `\` paths. Production figures below use the generated output from that failed build; they are not a substitute for a successful build.

| Check | Before |
| --- | --- |
| Motion, SwiftShader, 1440 × 900 (dev) | Four scenarios flagged flicker; no blanks or console errors |
| Motion, SwiftShader, 390 × 844 (dev) | No flicker or blanks |
| Motion, SwiftShader, both sizes (production preview) | No flicker or blanks |
| Motion, NVIDIA, both sizes (production preview) | No flicker or blanks; view: two cuts and one long frame |
| Studio verification | 15/15 passed (dev and production preview) |
| Section checks | Passed at both sizes on all three pages, including forced GPU path |
| Image sizing | 154/154 passed against generated production output |
| Lighthouse homepage performance, desktop / mobile | 98 / 97 (production preview); 94 / 49 (dev) |
| Lighthouse studio performance, desktop / mobile | 100 / 77 (production preview); 89 / 39 (dev) |

After the Windows path comparison was corrected, the production build and copy lint passed. Sequential Lighthouse performance scores on that passing build were 100 / 97 for the homepage and 100 / 77 for the studio (desktop / mobile). Homepage FCP/LCP were 0.322/0.322 s desktop and 0.970/0.970 s mobile; TBT was 0/202 ms, and CLS 0.0192/0.00022.

The desktop dev motion recording was made under build load. A separate instrumented run found 17 adjacent CDP timestamp inversions in 108 size-change frames, and all three flicker flags in that run coincided with an inversion. A clean production capture found no inversions in 72 size and 33 view frames. This is evidence of a recording-order issue under load, not proof that the scene itself cannot flicker.

Raw reports, Lighthouse JSON, and recorded frames were retained outside the repository in the local baseline workspace. A real phone and Safari were not measured.
