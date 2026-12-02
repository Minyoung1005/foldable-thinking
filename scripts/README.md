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

## Conductivity input (December 1 meeting)

Open **Settings → Sensor inputs & replay** in the paper studio, or `/inputs.html#RECORD_ID`.

- **Synthetic:** a new 4×3 test paper, with explicit example wire maps and thresholds. Touch/release buttons generate labelled synthetic readings. These values are not Eleanor's calibration.
- **Recorded:** configure your actual wire IDs and sides, then load CSV exported from Excel. Required header: `at_ms,wire_1,wire_2,conductivity`. Sort by sample timestamp. Up to 1,000 rows per upload, 30-second maximum gap. Playback follows timestamps as network latency permits; raw timestamps are preserved. Use a new paper for another recording or a clock reset.
- **Live:** set `source: "live"` in the wiring configuration and connect Arduino with the browser's **Connect Arduino** button (Web Serial in supported Chrome/Edge, HTTPS or localhost, 115200 baud). The browser keeps its authenticated workspace. Hardware and calibration are not yet validated. A stream silent for five seconds is treated as stale, not as an open circuit.

Example NDJSON wire reading (one per line):

```json
{"sampleId":"frame-101-pair-1","atMs":1234,"wireIds":["W1","W2"],"value":735}
```

`atMs` is a nonnegative acquisition timestamp in milliseconds, strictly increasing per pair. `value` is raw conductivity, not an angle. Sample IDs must remain the same when retrying a failed send. Only configured pairs are accepted. Each pair has independently configurable higher/lower polarity and hysteresis thresholds. Stable changes need the configured sample count and elapsed debounce time. Do not infer a disconnected face's angle from absence of contact.

For the **local, single-user server**, after configuring the record in the browser:

```sh
FOLD_EVENT_TOKEN=YOUR_RECORD_TOKEN python3 scripts/serial-bridge.py --conductivity --record RECORD_ID --device /dev/ttyACM0
```

On macOS choose the actual `/dev/cu.*` device. The terminal bridge is local-mode only; use browser Web Serial for the password-protected shared demo so the correct browser session is retained. Never publish your token.

Raw samples (up to 5,000 per record), input source, wire/side map, thresholds and contact transitions are retained in the full paper export. Only summaries travel in ordinary UI refreshes. Changing wiring/source after recording requires a new paper. Electrical contacts feed abstraction/combination evidence and do not fabricate a geometric fold, hide notes, or advance the recorded fold sequence. Final physical sequences and sculpture mapping remain pending.

The new 4×3 simulator rig uses equal cells and provisional cuts; see its reference diagram. It is not a measured fabrication template. Existing member and toy templates are preserved.

### Guided contact replay

After recording a baseline and contact changes, start a guide with `POST /api/studio/records/:id/guidance`, header `X-Fold-Token`, and JSON `{"direction":"refold"}` or `{"direction":"unfold"}`. The response's `guideView` supplies the phase (`setup`, `active`, `recovery`, `complete`), progress, next action and missing-reading flag. Continue sending ordinary sensor samples; no separate "advance" endpoint exists. The same route guides virtual hinge events without converting contacts into angles. For live inputs, send continuously: after a five-second gap, complete a fresh stable window and restore any requested checkpoint before continuing.

### Final-mode fixtures

Create a new presentation paper at `POST /api/studio/records` with `{"finalDemo":{"preset":"abstraction","notes":"blank"}}`. Presets: `abstraction`, `reexperience`, `creativity`; notes: `blank` or `example`. New papers are unfolded, use the provisional grid, and have automatic AI paused. Example input definitions are in `public/final-presets.js`; these are not the team's measured designs.

Apply an allowed fixture with `POST /api/studio/records/:id/final-input`, `X-Fold-Token`, and `{"action":"focus"}`. Action IDs are scoped to the chosen preset. Synthetic inputs are logged separately and do not invoke the model unless automatic AI is explicitly enabled. The ordinary `/ai/:kind` endpoint remains available for intentional requests. `activeSensorContacts` in record responses contains only current confirmed contacts, so UI highlights expire with live evidence.

### Reviewed front-photo input

Upload the original via `/records/:id/photos` with `stage: "S1"`. A token-authenticated `POST /records/:id/photo-drafts` takes `photoId`, `confirmFront: true`, normalized clockwise `registration.corners`, column boundaries `[0,...,1]` (five entries), row boundaries (four entries), and the labelled registered JPEG's base64 `registeredImage`. The original and registered image remain separate stored photos.

`POST /records/:id/photo-drafts/:draftId/transcribe` requests a real provider call and stores a proposal only. `POST .../:draftId/commit` requires the current `revision` and exactly 12 distinct `cells`, each with `id`, `text`, `status` and `reviewed: true`. Status is `readable`, `uncertain`, `blank` or `unreadable`. The backend rejects stale drafts, locked fronts, incomplete reviews and Study records. All three routes require `X-Fold-Token`; normal shared visitor isolation and model quotas apply. There is no automatic note commit.
