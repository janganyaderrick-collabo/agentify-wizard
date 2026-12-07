// Mounts the wizard's assistant. Generated for the Agentify Wizard.
export class AssistantMount {
  static async start() {
    const status = document.querySelector("#assistant-status");
    try {
      const { boot } = await import("./runtime/index.js");
      const booted = await boot("#agent-app", {
        sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", import.meta.url).href,
      });
      status.textContent = booted.engine.byokKey
        ? "Assistant connected to the wizard."
        : "Assistant needs your AI provider key. Add it in AI model settings below.";
    } catch (error) {
      status.textContent = "The assistant could not load. The wizard still works without it.";
      console.error("Assistant startup failed", error);
    }
  }
}

if (typeof window !== "undefined") {
  await AssistantMount.start();
}
