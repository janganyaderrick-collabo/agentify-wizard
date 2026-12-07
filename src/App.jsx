import { useEffect, useState } from "react";
import { zipSync, strToU8 } from "fflate";
import { inventoryFromHtml, mergeInventories } from "./wizard/inventory.js";
import { proposeActionMap } from "./wizard/actions.js";
import { generateBundle } from "./wizard/generate.js";
import { wizardStore } from "./wizard/store.js";

const STEPS = ["Site", "Inventory", "Actions", "Generate", "Ship"];

export default function App() {
  const [step, setStep] = useState(0);
  const [url, setUrl] = useState("");
  const [html, setHtml] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [inventory, setInventory] = useState(null);
  const [actions, setActions] = useState([]);
  const [bundle, setBundle] = useState(null);

  // One source of truth: the agent runtime's actions mutate wizardStore, and
  // their changes land here; the UI's own changes are mirrored into the store.
  useEffect(() => {
    wizardStore.bind((snap) => {
      if (snap.actions.length) {
        // The snapshot is authoritative: rows the UI has not drawn yet still
        // appear, with the store's effect marks.
        setActions((prev) => {
          const byName = new Map(prev.map((a) => [a.name, a]));
          const prevJson = JSON.stringify(prev.map((a) => [a.name, a.effect]));
          const snapJson = JSON.stringify(snap.actions.map((a) => [a.name, a.effect]));
          if (prevJson === snapJson) return prev;
          return snap.actions.map((sa) => ({
            ...(byName.get(sa.name) || { name: sa.name, description: sa.description }),
            effect: sa.effect,
          }));
        });
      }
      if (snap.bundle) setBundle(wizardStore.bundle);
      setStep(snap.step);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    wizardStore.syncSilent({ step, url, inventory, actions, bundle });
  }, [step, url, inventory, actions, bundle]);

  async function fetchSite() {
    setError("");
    let target = url.trim();
    if (!target) return setError("Paste your site's address first.");
    if (!/^https?:\/\//.test(target)) target = `https://${target}`;
    setBusy(true);
    try {
      const res = await fetch(target);
      const text = await res.text();
      setHtml(text);
      runInventory(target, text);
    } catch {
      setError(
        "The browser could not read that site directly (its server did not allow this page to read it, called CORS). Copy the fix: open the site, right-click → View Page Source, select all, paste it in the box below, then press Use pasted source.",
      );
    } finally {
      setBusy(false);
    }
  }

  function runInventory(target, text) {
    setError("");
    try {
      const inv = inventoryFromHtml(text, target);
      setInventory(inv);
      setActions(proposeActionMap(inv));
      setStep(1);
    } catch (e) {
      setError(`Could not read that page: ${e.message}`);
    }
  }

  function usePasted() {
    if (!html.trim()) return setError("Paste the page source first (View Page Source → select all → paste).");
    let target = url.trim();
    if (!/^https?:\/\//.test(target)) target = `https://${target || "example.com"}`;
    try {
      const extra = inventoryFromHtml(html, target);
      if (inventory) {
        const merged = mergeInventories(inventory, extra);
        const mergedActions = proposeActionMap(merged);
        setInventory(merged);
        setActions(mergedActions);
        setError("");
        return;
      }
      runInventory(target, html);
    } catch (e) {
      setError(`Could not read that page: ${e.message}`);
    }
  }

  function setEffect(i, effect) {
    setActions(actions.map((a, j) => (j === i ? { ...a, effect } : a)));
  }

  function doGenerate() {
    const out = generateBundle({ inventory, actions });
    setBundle(out);
    setStep(3);
  }

  function downloadAll() {
    const zipped = zipSync(
      Object.fromEntries(Object.entries(bundle.files).map(([name, text]) => [name, strToU8(text)])),
    );
    const blob = new Blob([zipped], { type: "application/zip" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${bundle.networkName}-agentified.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <div className="wrap">
      <h1>Agentify Wizard</h1>
      <p className="tagline">
        Turn your website into an open agentic website: an agent network that runs in your
        visitor's browser, on their own AI key. You approve every action before anything is
        generated.
      </p>

      <div className="steps" aria-label="Progress">
        {STEPS.map((label, i) => (
          <span key={label} className={`step-pill ${i === step ? "active" : i < step ? "done" : ""}`}>
            {i + 1}. {label}
          </span>
        ))}
      </div>

      {error ? <p className="err" role="alert">{error}</p> : null}

      {step === 0 && (
        <div className="card">
          <h2>1. Which site?</h2>
          <p className="hint">
            The wizard reads the site's public pages — its structured data, forms and
            structure — and proposes what an assistant on it could safely do.
          </p>
          <div className="row">
            <input
              type="url"
              placeholder="https://your-site.com"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              aria-label="Site address"
              style={{ flex: 1, minWidth: 260 }}
            />
            <button className="primary" onClick={fetchSite} disabled={busy}>
              {busy ? "Reading…" : "Read site"}
            </button>
          </div>
          <p className="hint" style={{ marginTop: 14 }}>
            If reading fails (most sites block other pages from reading them), paste the
            page source instead. {inventory ? "Pasting another page's source now merges it into the inventory you already have." : ""}
          </p>
          <textarea
            rows={6}
            placeholder="Open your site → right-click → View Page Source → select all → paste here"
            value={html}
            onChange={(e) => setHtml(e.target.value)}
            aria-label="Pasted page source"
          />
          <div className="row" style={{ marginTop: 10 }}>
            <button onClick={usePasted}>Use pasted source</button>
          </div>
        </div>
      )}

      {step === 1 && inventory && (
        <div className="card">
          <h2>2. What the wizard found</h2>
          {inventory.isThinSpa && (
            <p className="hint">
              This page is a JavaScript app (React and similar), so little text is visible
              in the raw source. The inventory below still works from its structured data
              and forms. For deeper pages, paste each page's source in step 1 later.
            </p>
          )}
          <dl className="kv">
            <dt>Title</dt>
            <dd>{inventory.structure.title || "—"}</dd>
            <dt>Business facts</dt>
            <dd>
              {Object.keys(inventory.facts).length
                ? Object.entries(inventory.facts).map(([k, v]) => (
                    <div key={k}>
                      <strong>{k}:</strong> {Array.isArray(v) ? v.join(" · ") : String(v)}
                    </div>
                  ))
                : "None found (the assistant will rely on page content)"}
            </dd>
            <dt>Forms</dt>
            <dd>{inventory.forms.length}</dd>
            <dt>Headings</dt>
            <dd>{inventory.structure.headings.length}</dd>
            {inventory.pages?.length > 1 ? (
              <>
                <dt>Pages read</dt>
                <dd>{inventory.pages.join(", ")}</dd>
              </>
            ) : null}
          </dl>
          <p className="hint">
            More pages? Go back and paste another page's source — it merges into this
            inventory (facts fill gaps; duplicate forms and headings are dropped).
          </p>
          <nav className="footer-actions">
            <button onClick={() => setStep(0)}>← Back</button>
            <button className="primary" onClick={() => setStep(2)}>
              Continue to actions →
            </button>
          </nav>
        </div>
      )}

      {step === 2 && (
        <div className="card">
          <h2>3. Approve the action map</h2>
          <p className="hint">
            <span className="badge read">read</span> runs freely ·{" "}
            <span className="badge irreversible">irreversible</span> always asks the visitor
            first. Change any mark before generating.
          </p>
          <table>
            <thead>
              <tr>
                <th>Action</th>
                <th>What it does</th>
                <th>Effect</th>
              </tr>
            </thead>
            <tbody>
              {actions.map((a, i) => (
                <tr key={a.name}>
                  <td><code>{a.name}</code></td>
                  <td>{a.description}</td>
                  <td>
                    <select value={a.effect} onChange={(e) => setEffect(i, e.target.value)} aria-label={`Effect for ${a.name}`}>
                      <option value="read">read</option>
                      <option value="irreversible">irreversible</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <nav className="footer-actions">
            <button onClick={() => setStep(1)}>← Back</button>
            <button className="primary" onClick={doGenerate} disabled={!actions.length}>
              Generate bundle →
            </button>
          </nav>
        </div>
      )}

      {step === 3 && bundle && (
        <div className="card">
          <h2>4. Your agentified bundle</h2>
          <p className="ok">
            Generated {Object.keys(bundle.files).length} files for{" "}
            <strong>{bundle.siteName}</strong> (network <code>{bundle.networkName}</code>).
          </p>
          <p className="hint">
            Download the files into one folder, copy the <code>runtime/</code> folder from
            the agentify-website skill next to them, build with{" "}
            <code>build_network.mjs</code>, then host anywhere static (Vercel works).
          </p>
          <div className="filebox">{Object.keys(bundle.files).map((f) => `${f}  (${bundle.files[f].length} bytes)`).join("\n")}</div>
          <nav className="footer-actions">
            <button onClick={() => setStep(2)}>← Back</button>
            <button className="primary" onClick={downloadAll}>
              Download bundle (.zip)
            </button>
          </nav>
        </div>
      )}

      <details className="card" style={{ marginTop: 26 }}>
        <summary style={{ cursor: "pointer", fontWeight: 600 }}>How this works (and what you ship)</summary>
        <div style={{ marginTop: 12 }}>
          <p>
            An <strong>open agentic website</strong> is your existing site plus three public
            things: a <code>agent-manifest.json</code> describing an agent network, a browser{" "}
            <code>runtime/</code> that runs that network in your visitor's browser, and a chat
            panel. Visitors bring their own AI key (BYOK), so <strong>you never pay for their
            model calls</strong>. With the visitor's consent, other sites' agents can call your
            network — and yours can call theirs.
          </p>
          <p>The wizard's five steps:</p>
          <ol>
            <li><strong>Site</strong> — enter your address, or paste page source (works for every site).</li>
            <li><strong>Inventory</strong> — what the wizard read: business facts, forms, structure.</li>
            <li><strong>Actions</strong> — you approve the action map. <em>read</em> runs freely; <em>irreversible</em> always asks your visitor first.</li>
            <li><strong>Generate</strong> — download the bundle: manifest, network, actions, chat UI, hosting config.</li>
            <li><strong>Ship</strong> — copy the <code>runtime/</code> folder from the <a href="https://github.com/cognizant-ai-labs/agentic-web" target="_blank" rel="noreferrer">agentify-website skill</a>, build with <code>build_network.mjs</code>, check with <code>--check</code>, host anywhere static (Vercel, Netlify, GitHub Pages).</li>
          </ol>
          <p className="hint">
            Generated bundles follow the open agentic web specification, so checkers and
            directories (Agent Atlas, NANDA Index) can find and verify your site. This wizard
            is itself an open agentic website — its assistant can walk you through the steps.
          </p>
        </div>
      </details>
    </div>
  );
}
