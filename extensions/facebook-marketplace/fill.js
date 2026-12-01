// Chrome serializes this function into the Marketplace tab.
export async function fillMarketplace(draft) {
  const fields = [
    ["Title", draft.title],
    ["Price", draft.price],
    ["Description", draft.description],
  ];
  const isListingForm = () => location.origin === "https://www.facebook.com" &&
    /^\/marketplace\/create\/item\/?$/.test(location.pathname);
  const normalize = (text) => text.trim().replace(/\s*[:*]\s*$/, "").toLowerCase();

  function accessibleLabels(element) {
    const references = (element.getAttribute("aria-labelledby") ?? "").split(/\s+/);
    return [
      element.getAttribute("aria-label"),
      ...references.map((id) => document.getElementById(id)?.textContent),
      ...Array.from(element.labels ?? [], (label) => label.textContent),
    ].filter(Boolean).map(normalize);
  }

  function findField(name) {
    const selector = name === "Description" ? "textarea, input[type=text]" : "input[type=text], input[type=number], input:not([type])";
    const matches = Array.from(document.querySelectorAll(selector)).filter(
      (element) => !element.disabled && !element.readOnly &&
        element.getClientRects().length > 0 &&
        getComputedStyle(element).visibility === "visible" &&
        accessibleLabels(element).includes(normalize(name)),
    );
    return matches.length === 1 ? matches[0] : undefined;
  }

  function matchesValue(name, value, expected) {
    if (name !== "Price") return value === expected;
    const amount = value.trim().replace(/^\$\s*/, "").replace(/,/g, "");
    return /^\d+(?:\.\d{1,2})?$/.test(amount) && Number(amount) === Number(expected);
  }

  function setValue(element, value) {
    const prototype = element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(prototype, "value").set.call(element, value);
    element.dispatchEvent(new Event("input", { bubbles: true }));
    element.dispatchEvent(new Event("change", { bubbles: true }));
  }

  const attempted = new Set();
  for (let attempt = 0; attempt < 32 && isListingForm(); attempt++) {
    for (const [name, value] of fields) {
      const element = findField(name);
      if (element && !element.value.trim() && !attempted.has(name) && isListingForm()) {
        attempted.add(name);
        setValue(element, value);
      }
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
    if (fields.every(([name]) => findField(name))) break;
  }

  const filled = isListingForm() ? fields.filter(([name, value]) => {
    const element = findField(name);
    return element && matchesValue(name, element.value, value);
  }).map(([name]) => name) : [];
  return { filled, remaining: fields.map(([name]) => name).filter((name) => !filled.includes(name)) };
}
