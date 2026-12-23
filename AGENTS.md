# Boardplan

A planner for one real basement room. Setup, tests and what the numbers mean are in `README.md`.

## Before asking the owner to measure anything

1. Look in `survey/survey.json`. It lists every known measurement with its source and accuracy.
2. If it isn't there, measure the scan with `survey/measure.py`. It needs `uv`, runs in seconds, and prints its commands when run without arguments.
3. Ask for a tape reading only if the answer has to be better than about 1 inch and no tape value exists. Ask for everything in one go.

Add new tape readings and scan findings to `survey/survey.json`. If a value also sits in `initial` in `room.js`, change both; a test compares them.

## Coordinates

Inches, the same as the app: x runs right from the left wall, y runs from the back wall to the front, z runs up from the floor. Seen in 3D this is left-handed, so flip y for camera maths. The door is on the diagonal between (131,128) and (91,158). The front wall read left to right from inside starts at the door end.

## What to trust

| Source | Use it for | Accuracy |
|---|---|---|
| Tape | Heights, wall lengths, anything that gets cut | As read |
| Mesh | Where things are across the room | About 1 inch, 1.5 for pipes and vent |
| Mesh heights | Only when there is no tape value | Reads 0.4 to 0.9 inch high at the duct |
| Point cloud | Seeing what something is | Drifts 2 to 3 inches and shows some walls twice |
| RoomPlan | Rough shape | A few inches |

- Never move a taped value to match a scan. If they disagree by more than the accuracy above, add it to `unsettled` in the survey and tell the owner.
- The room is not square. Measure from the nearest wall, not from the far side.
- `span` reports the first surface it hits, which may be stored items, plastic or wiring. Check with `slice` before relying on it.
- Nothing from a scan is good enough to cut to. Say so when a cut depends on one.

## Scans

The scans stay in `~/Documents/Basement Scans` in iCloud Drive and are never changed or committed. This repository is public, so do not commit scans, photos or pictures made from them. The tool writes to `artifacts/survey/`, which is ignored by git.

To use a new scan, export a mesh and a point cloud as `.ply` into that folder, then run `survey/measure.py fit` and `survey/measure.py check`. Alignment is automatic and uses the newest of each.
