# Input adapters

The browser simulator, browser adapter and Arduino bridge all POST the same events.
Open **Connect an input** in the left sidebar to get the record ID and its event token.

```json
{"type":"fold","fragmentId":"F2","source":"simulator"}
{"type":"unfold","fragmentId":"F2","source":"arduino"}
{"type":"angle","fragmentId":"F1","angle":25,"source":"arduino"}
{"type":"contact","fragmentIds":["F3","F4"],"source":"arduino"}
{"type":"surface","fragmentId":"F3","side":"back"}
{"type":"reading","text":"A partial sentence from two panels","fragmentIds":["F1","F3"]}
{"type":"separate"}
```

- `POST /api/studio/records/<record-id>/events`
- `Content-Type: application/json`
- `X-Fold-Token: <token from the record>`
- Optional `eventId`: repeat it when retrying the same event; duplicates have no effect.
- Angles: 180° = open/flat, 0° = closed. Fold at ≤35°, unfold at ≥145°. Intermediate motion does not invoke AI.
- Meaningful events debounce for 900 ms. AI follows the current mode. Study stages block early inference server-side.
- A physical fold clears previously confirmed contact groups and partial readings. Confirm the new group after movement.
- Angles do not identify which panels touch. Use contact sensors or manual confirmation for adjacency.
- Each panel's current front/back surface is explicit; it is not guessed from angles.

## Arduino

`arduino-example.ino` is a four-analog-input example. Its raw-to-angle mapping is a placeholder; calibrate it for your actual sensors. The physical hardware was not available for validation.

On the computer connected to Arduino (Python 3, Linux/macOS, no pip dependencies):

```bash
export FOLD_EVENT_TOKEN='token shown in the app'
python3 scripts/serial-bridge.py --record RECORD_UUID --device /dev/ttyACM0 --url http://127.0.0.1:3017
```

On macOS choose the corresponding `/dev/cu.usbmodem...` path. A remote server can be reached through an SSH localhost tunnel. Do not expose the server directly to the internet; this is a single-user local studio.

To test the same bridge without hardware, omit `--device` and type one JSON event per line. The web simulator is already connected and needs no bridge.


## Prototype-specific inputs

The chooser now includes Eleanor (F1–F4), Rebecca (F1–F4 corners, writable fixed F5 center), Haoran (fixed F1 plus F2–F5 pleats), Linda (F1–F8 tabs, fixed F9 center), and Minyoung’s fortune teller (F1–F8 sectors across four linked pockets). Fixed centers accept text and ink, but reject fold/angle events.

Fortune teller accepts the same authenticated event endpoint and serial bridge, with a new compound input:

```json
{"type":"form","pose":"open-x","source":"arduino"}
```

Supported poses: `flat`, `pockets`, `open-x`, `open-y`. The event atomically saves the pose and its eight foreground-sector signals. `open-x` foregrounds F1/F4/F5/F8; `open-y` foregrounds F2/F3/F6/F7. Version 2 records use this corrected mapping. Existing fortune records migrate once, retain their notes/history, clear old contact confirmations and mark earlier AI results stale. These are explicit semantic states, not an inference from camera occlusion. The existing `angle` input also drives the linked rig; the angles are logical sector inputs and require hardware calibration, not a claim about the exact dihedral angle of every physical crease. Pose and angle changes invalidate previously confirmed contact. Old templates/records continue to work.


The original-photo variants use separate template keys (`*-original`) and panel maps: Eleanor F1–F9 linked sections with F5 fixed (geometry version 2; six cuts); Rebecca F1–F4 corners/F5 center; Linda F1 fixed, F2–F10 articulated sections; Haoran F1–F16 coupled X-fold sectors. Haoran sector inputs control a shared visualization amount, not measured independent crease angles. Original source imagery remains separate from added user notes.


Clean `eleanor-blank`, `rebecca-blank`, `linda-blank` and `haoran-blank` templates use exactly the corresponding `*-original` panel map and event contract above, without inheriting original image content. These are available in New paper → Blank papers & toy examples.
