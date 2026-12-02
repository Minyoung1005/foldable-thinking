# Deployment

## Local use

Use Node.js 22+, run `npm ci`, copy `.env.example` to `.env`, configure your own Claude credentials, then `npm start`. The server defaults to localhost. Drawing, folding and saving work without an AI login; asking AI requires a configured provider.

## Shared demo

Set `FOLD_RECALL_SHARED=true`, a random `DEMO_PASSWORD` (12+ characters) and a separate `DEMO_SESSION_SECRET` (32+ characters). Use HTTPS and leave `DEMO_SECURE_COOKIES=true`. Login username is `demo`. Share the password separately from the URL.

Each browser receives its own signed, HttpOnly session cookie and separate record directory. Paper IDs, exports and live streams are scoped to that session. Returning in the same browser restores its papers for seven days. Clearing cookies or switching browsers starts a new workspace. There is no account recovery, and the server operator can read stored data; this is a small-group research demo, not a production account system.

All actual model calls, including validation retries and automatic fold-triggered requests, count toward the limits: 20 per visitor/hour and 100 total/hour by default. A server restart resets the counters. Provider concurrency is separately limited to 2. Defaults also cap the active visitor pool at 100 and papers per browser at 30. Export papers before clearing cookies.

The old single-user records stay separate. Legacy inference endpoints are unavailable in shared mode. The basic login protects both frontend assets and API routes. Simulator visibility and contact signals remain explicit inputs; the server does not infer geometry from a webcam.

## Docker

Use the API provider inside Docker: set `FOLD_RECALL_PROVIDER=api`, `ANTHROPIC_API_KEY` and `FOLD_RECALL_MODEL` to a model available to your account. Keep credentials only in `.env`. Remove `HOST=127.0.0.1` from `.env` or set it to `0.0.0.0` for Docker; the published host port remains bound to localhost.

```sh
docker compose up --build -d
```

Compose stores records in a named volume. Put an HTTPS reverse proxy or tunnel in front of `http://127.0.0.1:3017`. If testing shared mode over local HTTP only, set `DEMO_SECURE_COOKIES=false`; restore true before sharing an HTTPS URL. Do not publish an unprotected local-mode service.

For a temporary demo on an existing server with a configured Claude Code login, Node.js can run directly under a user service. An HTTPS tunnel can forward to its localhost port. Temporary tunnel URLs may change after restart; use your own domain and named tunnel/reverse proxy for a stable URL.

## Update an existing demonstration

Export important records and back up the data volume/directory before an update. Keep its existing `.env`, session secret and data location; changing the session secret invalidates returning visitors' cookies. Deploy source files only. Never copy test records, local photos, tokens or `.private` into a release.

Run `npm ci` and `npm test` in a separate checkout before switching the active service. For Docker, rebuild the image from the current source (`docker compose up --build -d`); an older image will not gain the newer input, photo-review or projection features automatically. Do not remove the named data volume. Restart only the app when the tunnel's configuration has not changed, to avoid replacing a temporary URL.

After rollout, check the HTTPS studio, `/?final=1`, `/inputs.html`, `/photo.html` and `/project.html`. Open projection from a paper in the same browser profile and confirm that another browser cannot access that paper. The photo workflow requires an unlocked 4×3 demo record and complete per-cell review. Photo transcription consumes the shared model quota; merely opening projection does not call AI. Use synthetic presets for a software smoke test and retain their source labels.

The container can be smoke-tested without credentials: the simulator should work and `/api/status` should report the missing provider clearly. This verifies packaging only, not successful AI generation. Test actual AI separately using the deployment's chosen provider. USB serial permission, calibration and physical sculptures still need on-device validation.
