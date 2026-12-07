// Action-map proposal: turns an inventory into proposed agent actions with
// effect marks, the checkpoint the site owner approves before anything is
// generated. Proposal rules mirror the agentify-website skill:
// - reads wrap public data; forms that submit to a server are irreversible;
// - the owner can change each mark, name or description before generating.

const CATEGORY_LABELS = {
  contact: "Contact",
  search: "Search",
  booking: "Booking",
  quote: "Quote / Estimate",
  newsletter: "Newsletter",
  account: "Account",
  order: "Order",
  other: "General",
};

function classifyForm(form) {
  const text = `${form.action} ${form.fields.map((f) => `${f.name} ${f.label}`).join(" ")}`.toLowerCase();
  if (/search|query|filter/.test(text) && form.method === "GET") return "search";
  if (/book|appointment|reserv|visit|schedule/.test(text)) return "booking";
  if (/quote|estimate|calculator|price/.test(text)) return "quote";
  if (/newsletter|subscribe/.test(text)) return "newsletter";
  if (/contact|message|enquir|inquir|support/.test(text)) return "contact";
  if (/order|cart|checkout/.test(text)) return "order";
  if (/login|signup|register|password|account|profile/.test(text)) return "account";
  return "other";
}

function fieldSchema(fields) {
  const properties = {};
  const required = [];
  for (const f of fields) {
    const prop = { type: f.type === "number" ? "number" : f.type === "email" ? "string" : "string", description: f.label };
    if (f.type === "email") prop.format = "email";
    properties[f.name] = prop;
    if (f.required) required.push(f.name);
  }
  return { type: "object", properties, required, additionalProperties: false };
}

// Propose an action map. Business facts become one read action; each form
// becomes an irreversible action proposal (the owner confirms effect marks).
export function proposeActionMap(inventory) {
  const actions = [];
  if (inventory.facts && Object.keys(inventory.facts).length) {
    actions.push({
      name: "get_site_state",
      effect: "read",
      description:
        "Read the business facts on this site: what it offers, its location, hours, phone and email. Changes nothing.",
      source: "json-ld + page",
    });
  }
  if (inventory.structure.headings.length) {
    actions.push({
      name: "get_site_content",
      effect: "read",
      description:
        "Read the page's headings, sections and navigation, so the assistant can describe what the site offers. Changes nothing.",
      source: "page structure",
    });
  }
  for (const form of inventory.forms) {
    const kind = classifyForm(form);
    actions.push({
      name: `submit_${kind === "other" ? "form" : kind}`,
      kind,
      kindLabel: CATEGORY_LABELS[kind],
      effect: form.method === "GET" ? "read" : "irreversible",
      description:
        form.method === "GET"
          ? `Read results from the site's ${CATEGORY_LABELS[kind].toLowerCase()} form. Changes nothing.`
          : `Send the visitor's ${CATEGORY_LABELS[kind].toLowerCase()} details through the site's own form. The browser asks the visitor to confirm first; nothing is sent without it.`,
      fields: form.fields,
      inputSchema: fieldSchema(form.fields),
      source: `form ${form.action || "(this page)"}`,
    });
  }
  return actions;
}
