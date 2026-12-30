# Alfred Encrypted Bug-Report Gatekeeper (Cloudflare Worker)

Receives sealed, text-only bug reports (`<= 8 KB`, zero attachments) from Alfred on tester PCs and writes them into a **separate private GitHub repo** (e.g. `YourName/alfred-reports`).

## Security guarantees
- Zero GitHub tokens ever ship inside Alfred.
- Only accepts valid RSA-OAEP-256 + AES-256-GCM sealed text envelopes (`<= 8 KB`).
- **10 reports/hour per IP** and **50 reports/day global cap** (returns `429`).
- Duplicate encrypted payloads dropped automatically.
- Optional revocable tester codes via `TESTER_CODES` secret (`X-Alfred-Tester` header).

## Setup (once, ~3 minutes)
1. Create a **separate private** GitHub repository named `alfred-reports`.
2. Create a Fine-Grained GitHub Personal Access Token scoped **only** to `alfred-reports` with `Contents: Read and write` (no access to the main Alfred code repo).
3. Run `node tools/keygen.js` on PC A to create your RSA keypair:
   - Public key goes into `core/public-keys.json` (safe for GitHub).
   - Private key stays only on PC A at `%APPDATA%\Alfred Desk Buddy\dev-keys\private.pem`.
4. Deploy this folder to Cloudflare Workers (`npx wrangler deploy`) using a thin ESM wrapper (`export { default }` or `import { createHandler } from './worker.js'; export default { fetch: createHandler() };`) and set secrets:
   - `npx wrangler secret put GH_TOKEN`
   - `npx wrangler secret put GH_REPO` (e.g. `YourName/alfred-reports`)
   - Optional: `npx wrangler secret put TESTER_CODES` (comma-separated, e.g. `friend1-2027,friend2-2027`)
5. Paste the Worker HTTPS URL into `bugRelayUrl` inside `core/public-keys.json`.
