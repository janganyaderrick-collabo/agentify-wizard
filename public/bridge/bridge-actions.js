// The actions the wizard shares with other agent sites through its bridge.
// The bridge frame has no page, so this is a static description of what the
// wizard does and offers; live state stays on the wizard's own page.
class BridgeActions {
  static EVERY_SITE = ["*"];

  static registerActions(actions) {
    actions.register({
      name: "get_wizard_info",
      description:
        "Read what the Agentify Wizard does, its five steps, and what its generated bundle contains. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: async () => ({
        ok: true,
        wizard: {
          purpose: "Turns a website into an open agentic website: agent network, browser runtime, chat UI, visitor BYOK. The owner approves every action before anything is generated.",
          steps: ["Site", "Inventory", "Actions", "Generate", "Ship"],
          bundle_files: ["agent-manifest.json", "<network>.hocon", "site-actions.js", "index.html", "site.js", "assistant.css", "README.md", "vercel.json"],
          proof: "A real Nairobi aluminium and glass business (The Olan Alum-int) was agentified with this flow.",
        },
      }),
    });
  }
}

export const registerActions = BridgeActions.registerActions;
