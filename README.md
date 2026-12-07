# Agentify Wizard

Turn a website into an **open agentic website**: an agent network described in
JSON, a runtime that executes it in the visitor's browser, a chat interface,
and visitor BYOK (bring your own key) — so the site owner never pays for
visitors' model calls.

The wizard is itself an open agentic website: its own assistant
(`wizard_assistant` network) guides owners through the flow, reads what the
wizard found on their site, edits the action map on request, and generates
the bundle.

## The five steps

1. **Site** — enter an address, or paste page source (works on every site;
   pasted pages merge into one inventory).
2. **Inventory** — business facts (JSON-LD), forms and page structure.
3. **Actions** — the owner approves the action map and each effect mark
   (`read` / `write` / `irreversible`).
4. **Generate** — a downloadable bundle: `agent-manifest.json`, the network
   HOCON, `site-actions.js`, the chat UI, `vercel.json`, and a README.
5. **Ship** — copy the `runtime/` folder from the
   [agentify-website skill](https://github.com/cognizant-ai-labs/agentic-web),
   build with `build_network.mjs`, verify with `--check` and
   `check_partner.mjs`, host on any static host.

## Why this tool exists

Checking tools are everywhere in the open agentic web; creation tools for
non-developers are thin. This wizard automates the hardest manual part —
turning a site's own data and forms into a safe, approved action layer —
which is the difference between a chatbot and an agentic site.

## Proof

A real Nairobi business, [The Olan Alum-int](https://theolanalumint.co.ke),
was agentified with this exact flow: 10 site actions, 4 peer-shared reads,
bookings behind confirmation dialogs, conformance-clean build.

## Development

```bash
npm install
npm run dev      # vite dev server
npm run build    # production build to dist/
```

The generated network must be built with the skill's `build_network.mjs`
(Node 22+). Open spec question: running that builder in the browser, so the
wizard can emit fully-served bundles with no local tooling.
