// The wizard's shared store. The React UI and the agent runtime's actions
// (public/site-actions.js, via window.App.wizard) read and mutate the same
// state, so the assistant and the manual UI share one set of rules.
import { generateBundle } from "./generate.js";

export const wizardStore = {
  version: 0,
  step: 0,
  url: "",
  inventory: null,
  actions: [],
  bundle: null,
  _listener: null,

  // The React app registers a listener; store mutations push updates into it.
  bind(fn) {
    this._listener = fn;
  },

  // The React app pushes its own UI-driven changes here silently (no listener
  // call), so the store never loops back into the state that set it.
  syncSilent(patch) {
    Object.assign(this, patch);
    this.version++;
  },

  snapshot() {
    const { version, step, url, inventory, actions, bundle } = this;
    return {
      version,
      step,
      url,
      hasInventory: !!inventory,
      actions: actions.map((a) => ({ name: a.name, effect: a.effect, description: a.description })),
      bundle: bundle
        ? { siteName: bundle.siteName, networkName: bundle.networkName, files: Object.fromEntries(Object.entries(bundle.files).map(([k, v]) => [k, v.length])) }
        : null,
    };
  },

  updateEffect(name, effect) {
    if (!["read", "write", "irreversible"].includes(effect)) {
      return { ok: false, reason: "effect must be one of: read, write, irreversible." };
    }
    if (!this.actions.length) {
      return { ok: false, reason: "The action map is empty. Complete steps 1 and 2 first: read a site in the wizard, then continue to actions." };
    }
    const actions = this.actions.map((a) => (a.name === name ? { ...a, effect } : a));
    if (!actions.some((a) => a.name === name && a.effect === effect)) {
      return {
        ok: false,
        reason: `No action named "${name}". The current actions are: ${this.actions.map((a) => a.name).join(", ")}.`,
      };
    }
    this.actions = actions;
    this.version++;
    this._listener?.(this.snapshot());
    return { ok: true, name, effect, note: "The change is visible in the wizard's action table." };
  },

  generate() {
    if (!this.inventory) {
      return { ok: false, reason: "No site has been read yet. Complete steps 1 and 2 first." };
    }
    if (!this.actions.length) {
      return { ok: false, reason: "The action map is empty. Complete step 3 first." };
    }
    const out = generateBundle({ inventory: this.inventory, actions: this.actions });
    this.bundle = out;
    this.step = 3;
    this.version++;
    this._listener?.(this.snapshot());
    return {
      ok: true,
      siteName: out.siteName,
      networkName: out.networkName,
      files: Object.fromEntries(Object.entries(out.files).map(([k, v]) => [k, v.length])),
      note: "The bundle is shown in the wizard's step 4, where the owner downloads it.",
    };
  },
};
