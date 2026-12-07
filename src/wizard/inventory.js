// Inventory engine: turns a site's HTML into a structured inventory the user
// can approve. Runs fully in the browser (DOMParser). This automates the
// manual inventory the agentify-website skill requires (its step 1).

export function parseHtml(htmlText, baseUrl) {
  const doc = new DOMParser().parseFromString(htmlText, "text/html");
  const base = doc.createElement("base");
  base.href = baseUrl;
  doc.head.prepend(base);
  return doc;
}

// Facts from JSON-LD structured data (LocalBusiness and similar). These are the
// same facts the reference examples put in a read action, not in instructions.
export function extractBusinessFacts(doc) {
  const facts = {};
  for (const script of doc.querySelectorAll('script[type="application/ld+json"]')) {
    let data;
    try {
      data = JSON.parse(script.textContent);
    } catch {
      continue;
    }
    const nodes = Array.isArray(data) ? data : [data, ...(data["@graph"] || [])];
    for (const node of nodes) {
      if (!node || typeof node !== "object") continue;
      if (/@type/.test(JSON.stringify(node))) {
        if (node.name) facts.name = node.name;
        if (node.description) facts.description = node.description;
        if (node.telephone) facts.phone = node.telephone;
        if (node.email) facts.email = node.email;
        if (node.slogan) facts.slogan = node.slogan;
        if (node.foundingDate) facts.founded = node.foundingDate;
        if (node.address) {
          const a = node.address;
          facts.address = [a.streetAddress, a.addressLocality, a.addressCountry]
            .filter(Boolean)
            .join(", ");
        }
        if (node.areaServed?.name) facts.area_served = node.areaServed.name;
        if (Array.isArray(node.openingHoursSpecification)) {
          facts.hours = node.openingHoursSpecification.map((h) => {
            const days = Array.isArray(h.dayOfWeek) ? h.dayOfWeek.join(", ") : h.dayOfWeek;
            return `${days}: ${h.opens} - ${h.closes}`;
          });
        }
      }
    }
  }
  return facts;
}

// Forms are candidate operations: a contact form is a write, a search form a read.
export function extractForms(doc) {
  const forms = [];
  for (const form of doc.querySelectorAll("form")) {
    const fields = [];
    for (const el of form.querySelectorAll("input, select, textarea")) {
      const type = (el.getAttribute("type") || el.tagName.toLowerCase()).toLowerCase();
      if (["submit", "button", "hidden", "file"].includes(type)) continue;
      fields.push({
        name: el.name || el.id || "field",
        type: type === "select" ? "select" : type === "textarea" ? "text" : type,
        required: el.required || el.hasAttribute("aria-required"),
        label:
          el.labels?.[0]?.textContent?.trim() ||
          el.getAttribute("placeholder") ||
          el.name ||
          el.id,
      });
    }
    forms.push({
      action: form.action || "",
      method: (form.method || "get").toUpperCase(),
      fieldCount: fields.length,
      fields,
    });
  }
  return forms;
}

// Page structure hints: headings, nav labels and visible text keywords that
// suggest what services or operations the site offers.
export function extractStructure(doc) {
  const headings = [...doc.querySelectorAll("h1, h2, h3")]
    .map((h) => h.textContent.trim())
    .filter((t) => t && t.length < 120)
    .slice(0, 25);
  const nav = [...doc.querySelectorAll("nav a, header a")]
    .map((a) => ({ label: a.textContent.trim(), href: a.getAttribute("href") }))
    .filter((x) => x.label)
    .slice(0, 25);
  return { title: doc.title || "", headings, nav };
}

export function inventoryFromHtml(htmlText, baseUrl) {
  const doc = parseHtml(htmlText, baseUrl);
  const facts = extractBusinessFacts(doc);
  const forms = extractForms(doc);
  const structure = extractStructure(doc);
  // SPA detection: an empty body with a script bundle means the readable
  // inventory is thin, and the wizard should say so and ask for a source
  // bundle or rendered pages instead.
  const bodyText = (doc.body?.textContent || "").trim();
  const isThinSpa = bodyText.length < 400 && doc.querySelectorAll("script[type=module]").length > 0;
  return { url: baseUrl, facts, forms, structure, isThinSpa, scrapedAt: new Date().toISOString() };
}

// Merge another page's inventory into an existing one (multi-page sites: paste
// each page's source in turn). Facts merge key-by-key (new values fill gaps,
// and win for scalars except when the old one is longer); forms and headings
// and nav append, deduplicated by a simple text key.
export function mergeInventories(base, extra) {
  const facts = { ...base.facts };
  for (const [k, v] of Object.entries(extra.facts || {})) {
    if (facts[k] === undefined || facts[k] === "" || (String(facts[k]).length < String(v).length && k !== "name")) {
      facts[k] = v;
    }
  }
  const seenForm = new Set((base.forms || []).map((f) => `${f.method} ${f.action} ${f.fields.map((x) => x.name).join(",")}`));
  const forms = [...(base.forms || [])];
  for (const f of extra.forms || []) {
    const key = `${f.method} ${f.action} ${f.fields.map((x) => x.name).join(",")}`;
    if (!seenForm.has(key)) {
      seenForm.add(key);
      forms.push(f);
    }
  }
  const seenH = new Set((base.structure?.headings || []).map((h) => h.toLowerCase()));
  const headings = [...(base.structure?.headings || [])];
  for (const h of extra.structure?.headings || []) {
    if (!seenH.has(h.toLowerCase())) {
      seenH.add(h.toLowerCase());
      headings.push(h);
    }
  }
  const seenN = new Set((base.structure?.nav || []).map((n) => n.href));
  const nav = [...(base.structure?.nav || [])];
  for (const n of extra.structure?.nav || []) {
    if (n.href && !seenN.has(n.href)) {
      seenN.add(n.href);
      nav.push(n);
    }
  }
  return {
    ...base,
    facts,
    forms,
    structure: { title: base.structure?.title || extra.structure?.title || "", headings, nav },
    isThinSpa: base.isThinSpa && (extra.isThinSpa ?? true),
    pages: [...(base.pages || [base.url]), extra.url],
    scrapedAt: new Date().toISOString(),
  };
}
