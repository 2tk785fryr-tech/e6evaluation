# ITG Eval Toolkit

Brag sheets, AI eval prompts, and a Block 43 checker for nuclear-trained E-5s and E-6s in the Interactive Training Group.

Live site: https://2tk785fryr-tech.github.io/e6evaluation/

Nothing is uploaded anywhere. Every page runs entirely in the browser on the user's own device.

## Pages

| File | What it is |
|---|---|
| `index.html` | Landing page. Links to the three worksheets and shows the current eval periods. |
| `e6.html` | E-6 periodic eval (MMN1/EMN1/ETN1). Period ends 15 November. Closes toward Chief, gated on EWS. |
| `e5.html` | E-5 periodic eval (MMN2/EMN2/ETN2). Period ends 15 March. Closes toward First Class; the recommendation does not depend on RO/EO/ERS qualification. LPOs and assistant LPOs get a division-leadership first bullet. |
| `transfer.html` | Transfer & separation, E-5 and E-6. Detachment eval, End of Tour award package, and civilian résumé bullets for anyone leaving the Navy. |
| `demo.html` | Redirects to `e6.html?demo`. Add `?demo` to any worksheet to load fictional sample data. The demo never touches a real draft. |
| `prompt-template.md` | Text-only version of the E-6 prompt, for anyone who can't use the site. |
| `manifest.json`, `icon-*.png`, `apple-touch-icon.png` | Add to Home Screen support. |

## Every eval ends with

`RSCA:X.XX` as its last line, left for the reporting senior to fill in. The prompt asks for it and the checker confirms it.

## How the periods work

The E-6 and E-5 pages default to the current cycle and roll forward on their own: the period shown is the first 15 November (E-6) or 15 March (E-5) that is no more than 60 days in the past. No yearly edits needed. The transfer page has no default — it runs from the last eval to the detachment date.

## Saved drafts

Each worksheet autosaves on the user's device. The E-6 page keeps the same storage key the original single-page tool used, so drafts made before the reorganization still load.

## Updating

The pages are generated from one template so a fix lands on all three at once. The source is in `src/` (`build.py` plus `parts/`). Edit there, run `python3 src/build.py .` from the repo root, and commit the regenerated pages.
