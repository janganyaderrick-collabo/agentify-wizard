// Registers the wizard's own operations with the agent runtime.
// agent-manifest.json loads this module through "actions.module". Only the
// names in "actions.agentTools" become model tools, called website_<name>.
//
// The wizard's state lives in window.App.wizard (the same store the React UI
// uses), read lazily inside each call.
function store() {
  const s = window.App && window.App.wizard;
  if (!s) throw new Error("The wizard is still loading. Try again in a moment.");
  return s;
}

const STEPS = ["Site", "Inventory", "Actions", "Generate", "Ship"];

class WizardActions {
  static registerActions(actions) {
    actions.register(WizardActions.getStateAction());
    actions.register(WizardActions.getInventoryAction());
    actions.register(WizardActions.getActionMapAction());
    actions.register(WizardActions.getFilesAction());
    actions.register(WizardActions.updateEffectAction());
    actions.register(WizardActions.generateAction());
  }

  static getStateAction() {
    return {
      name: "get_wizard_state",
      description:
        "Read the wizard's current state: which step the owner is on, the site address they are agentifying, whether an inventory and action map exist, and whether a bundle is generated. Call it before answering anything about where the owner is in the flow.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const s = store();
        const snap = s.snapshot();
        return {
          ok: true,
          step_number: snap.step + 1,
          step_name: STEPS[snap.step] || "Site",
          steps: STEPS,
          site_url: snap.url || null,
          has_inventory: snap.hasInventory,
          action_count: snap.actions.length,
          bundle: snap.bundle,
          note: "The owner drives the flow with the wizard's own buttons; you can read it and change effect marks (website_update_action_effect) and regenerate (website_generate_bundle).",
        };
      },
    };
  }

  static getInventoryAction() {
    return {
      name: "get_inventory",
      description:
        "Read the full inventory the wizard found for the owner's site: business facts, forms, page structure, and whether the site is a JavaScript app. Call it when the owner asks what was found on their site. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const s = store();
        if (!s.inventory) {
          return { ok: false, reason: "No site has been read yet. Ask the owner to enter their site address in step 1 and press Read site (or paste the page source if their server blocks reading)." };
        }
        return { ok: true, url: s.url, inventory: s.inventory };
      },
    };
  }

  static getActionMapAction() {
    return {
      name: "get_action_map",
      description:
        "Read the proposed action map: every proposed action, its effect mark (read, write or irreversible) and its description. Call it before discussing or changing an effect mark. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const s = store();
        if (!s.actions.length) {
          return { ok: false, reason: "The action map is empty. Complete steps 1 and 2 first." };
        }
        return {
          ok: true,
          actions: s.actions.map((a) => ({
            name: a.name,
            effect: a.effect,
            description: a.description,
            kind: a.kind || null,
          })),
          effect_meanings: {
            read: "runs freely; it changes nothing",
            write: "runs at once; the owner's visitor can undo it on the page",
            irreversible: "always asks the visitor to confirm first; use it for anything that cannot be undone, such as sending a message or booking",
          },
        };
      },
    };
  }

  static getFilesAction() {
    return {
      name: "get_generated_files",
      description:
        "Read the files of the generated bundle: each file's name, size and full text. Call it when the owner asks what would be added to their site or wants to check a generated file. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const s = store();
        if (!s.bundle) {
          return { ok: false, reason: "No bundle is generated yet. Generate one with website_generate_bundle, or ask the owner to press Generate bundle." };
        }
        return {
          ok: true,
          siteName: s.bundle.siteName,
          networkName: s.bundle.networkName,
          files: s.bundle.files,
        };
      },
    };
  }

  static updateEffectAction() {
    return {
      name: "update_action_effect",
      description:
        "Change the effect mark of one action in the owner's action map: 'read', 'write' or 'irreversible'. The change appears in the wizard's table at once. Call website_get_action_map first. Only change a mark when the owner asks, and say what the mark means.",
      effect: "write",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["name", "effect"],
        properties: {
          name: { type: "string", description: "The action's name, exactly as in website_get_action_map." },
          effect: { type: "string", enum: ["read", "write", "irreversible"], description: "The new effect mark." },
        },
      },
      execute: (args) => store().updateEffect(args.name, args.effect),
    };
  }

  static generateAction() {
    return {
      name: "generate_bundle",
      description:
        "Generate the agentified bundle from the current inventory and action map. The files appear in the wizard's step 4, where the owner downloads them. Confirm the action map with the owner first: ask whether the effect marks are right.",
      effect: "write",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => store().generate(),
    };
  }
}

export const registerActions = WizardActions.registerActions;
