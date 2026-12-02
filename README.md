# Foldable Thinking

A 3D paper interface for writing, folding and reflecting with a live multimodal AI collaborator. Developed for MAS.834.

![Paper studio](docs/studio.png)

## Run on your computer

Install Node.js 22 or newer. Download this repository or clone it, then:

```sh
npm ci
cp .env.example .env
npm start
```

Open **http://localhost:3017** (the port in `.env.example`). No GPU server is required for the browser simulator. Draw, write, fold, rotate and save papers locally. Each new paper begins unfolded; saved papers resume their state.

### Connect your own AI account

Choose one server-side provider in `.env`:

- **Claude Code login:** install Claude Code separately, run `claude login`, and use `FOLD_RECALL_PROVIDER=claude-code`.
- **Claude API:** set `FOLD_RECALL_PROVIDER=api`, your own `ANTHROPIC_API_KEY`, and `FOLD_RECALL_MODEL` to a model available to your account.

Without credentials, the paper tools still work; AI actions show a connection error. No prerecorded or invented AI response is substituted. Credentials stay on the server and are never committed or embedded in browser code.

## Try it

1. Choose **New paper** and a blank template.
2. Use **Write** for text or **Draw** for pen strokes on each panel's front/back.
3. Drag to rotate; use Fold, angle controls and shape presets to change the sheet.
4. Click **Read this paper** for a live interpretation, or confirm selected fragments for combination.
5. Keep, edit or pass AI suggestions. Save your own ideas separately.

The **Scenarios** menu plays authored demonstrations with live model calls. The human actor appears on the left and the AI actor on the right. Current modes cover abstraction, revisiting, replay cues, new combinations and reflection. See the [one-page pipeline brief](docs/AI-Pipeline.pdf).

## Shared deployment

The default is a single-user localhost app. For a shared demonstration, enable password-protected shared mode: each browser gets a signed session and separate records, with provider-level request limits. [Deployment and Docker instructions](deploy/README.md). Do not expose the default local mode as a public server.

## Final presentation modes

Click **Final modes** in the header, or open `/?final=1`. Choose **Abstraction**, **Re-experience**, or **New combinations**. Each choice creates a separate, unfolded provisional 4×3 sheet; the default starts blank. Optional authored notes are explicitly labelled examples. The normal homepage still opens directly into the paper studio, and **Scenarios** retains the original toy stories.

- **Abstraction:** write first, fold an example layer, request a live AI framing, then bring one detail back.
- **Re-experience:** record your own actions or use the one-time synthetic example path. Choose refold or unfold; the guide waits for actual input and preserves the original history. AI cues are optional. Recording the path does not automatically call AI.
- **New combinations:** the two example contact buttons connect specified front sides through the synthetic conductivity adapter. Contacted panels are highlighted without changing their 3D geometry. Ask AI to explore that pair; release or choose another contact when ready.

Input presets are demonstration fixtures, not Linda’s/Haoran’s final sculptures, Eleanor’s measured wiring, or participant data. Their source labels survive exports and AI snapshots. Example buttons refuse to inject data into a modified/live calibration. Use **Sensor inputs & replay** for real mappings and incoming readings. AI starts paused and no prerecorded response is substituted.

## Conductivity workbench

Open **Settings → Sensor inputs & replay**, or `/inputs.html`. Create a synthetic 4×3 paper to test contact events, or configure a recorded/live input with wire-to-panel/side mappings and measured thresholds. CSV replay and browser Arduino USB serial input feed the same backend adapter. Input source, raw readings and contact transitions are preserved in exports; electrical contacts do not pretend to measure 3D angles or visibility. [Input format and integration instructions](scripts/README.md#conductivity-input-december-1-meeting).

The 4×3 cut-and-hinge rig is provisional, with equal cells. It is not the team's final sculpture or a fabrication template. Hardware validation and actual wiring/calibration remain pending.

## Guided re-experience

Record your first fold/unfold actions in **Find a meaning**, then choose **Retrace my folds**. **Refold path** follows that action history; **Unfold path** runs the inverse actions in reverse order. For a path that includes intermediate unfolds, its inverse can include folding again. Neither direction resets or moves the paper automatically.

The guide first asks you to prepare its starting state. It advances only after the expected action is received. An unexpected action displays the correction needed to restore the last confirmed state; recovery actions do not count as progress. The blue guide is deterministic software; the purple AI response offers an optional contextual cue. Completing the path is not a memory or creativity score.

The sensor workbench supports the same guide for **known contact transitions**. First record a stable separate or touching state, then change it. Unknown-to-known readings establish a baseline, not an invented action. Refold/unfold here means following/inverting contact changes, not reconstructing hinge angles. Live readings expire after five seconds; a full stable window is required after a gap. Synthetic and CSV replay retain their source labels. Never use their outcomes as hardware measurements.

Original recordings and attempted/recovered actions remain in the record export. Old records with fold IDs only are labelled as legacy; ambiguous repeated-fold histories require a new recording. The existing toy scenario player and Study protocol remain separate.

## Review a front photo

Open **Settings → Review a front photo**, **Import a front photo** in a final-mode paper, or `/photo.html`. This currently supports an unfolded **4×3 demo sheet**. It does not apply to the old member templates, locked original fronts, or Study records.

1. Save a JPG/PNG/WebP under 2 MB; its original file bytes are retained.
2. Mark top-left, top-right, bottom-right and bottom-left corners. Adjust the three column boundaries and two row boundaries to match the real writing cells; equal spacing is only a default. Confirm that the photo shows the front.
3. Save the projective registration. Optionally request live AI transcription, or enter text manually. The labelled crops remain visible beside each cell.
4. Correct the text, choose readable/uncertain/blank/unreadable, and confirm every cell individually. Only **Replace front with reviewed notes** changes the front. Blank and unreadable cells stay empty; back notes and existing drawing strokes are preserved.

The export retains original/registered images, registration coordinates, model proposals, before-notes and human-reviewed corrections. A paper edit during review makes the draft stale and blocks commitment. AI proposals never write notes directly, and transcription uses the same shared-demo quota. No back-side text is inferred. This is a user-registered planar grid, not automatic 3D reconstruction; crop resolution and handwriting can limit recognition, so review is required.

## Projection and presentation

Open **Project** from the studio header (or Settings → Open projection view). Use a second window of the **same browser profile** for the projector. The view follows input and AI status without editing the paper or requesting another model call. Human activity appears on the left; the AI reading appears in a contrasting purple panel on the right.

Use Full screen, A+/A− and Hide controls. Source labels remain visible. Pinning an earlier result also shows its recorded source snapshot; a saved response is never labelled as a new live call. Lost connections and results from earlier arrangements are marked explicitly. Historical drawings remain available in the studio; the projection does not replace them with newer strokes.

See the [live demonstration and two-minute video runbook](docs/Final-Demo-Runbook.md). The plan requires the team's actual sculptures and calibrated wiring before a physical integration claim. Current presets remain synthetic, provisional examples.

## Study workflow

Create a separate Study record in **Study & details**. AI is blocked during S1-S5; S6 performs paper analysis, and S7 runs an independent question-only chatbot. The initial writing, folding and waiting period are not replaced by a scenario video. Export records to retain the question, notes, event history, model metadata and interpretations.

## Prototype accuracy

The member models are photo-informed interaction reconstructions, not measured replicas or general paper-physics solvers. The fortune teller uses a zero-thickness rigid linkage. Contact/visibility inputs are explicit recorded signals, not inferred from arbitrary 3D overlap or webcam footage.

**Linda's simulator still uses the earlier simplified 10-panel model.** The newer [unequal 5 by 5 Letter-size folding guide](docs/Linda-Letter-Folding-Guide.pdf) is a separate, photo-derived fabrication draft and has not been incorporated into the simulator.

## Hardware and validation

The simulator and future Arduino adapter share the same event format. See [input adapters](scripts/README.md). The serial bridge and Arduino sketch are starters; physical sensors and calibration have not been validated.

Run `npm test` for state, geometry, playback, AI validation and shared-session isolation checks. Tests use explicit test doubles; application AI responses come from a configured real provider.

## Files and credits

Records live in ignored `data/`. Source reference images are team-provided prototype materials. Three.js and OrbitControls are vendored with their MIT license in `public/vendor/`. Do not commit `.env`, credentials or participant study records.
