import { fmtDate, t } from "../../i18n";

/**
 * Prints a recovery kit: the code, what it is for, how to use it and its limits, on one page. The
 * Windows print dialog also offers "Save as PDF". The page exists only while printing: a block added
 * to the body that the print styles (vault.css) show alone, then removed. Built from text nodes, never
 * HTML, so nothing in a translation can turn into markup.
 */
export function printRecoveryKit(code: string) {
  const kit = document.createElement("div");
  kit.id = "print-kit";
  kit.dir = document.documentElement.dir || "ltr";
  kit.lang = document.documentElement.lang;
  const add = (parent: HTMLElement, tag: string, text?: string, cls?: string) => {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (cls) el.className = cls;
    parent.append(el);
    return el;
  };
  add(kit, "h1", t("kit.title"));
  add(kit, "p", t("kit.made", { when: fmtDate(Date.now(), { dateStyle: "long", timeStyle: "short" }) }), "kit-meta");
  const box = add(kit, "div", undefined, "kit-code");
  add(box, "span", t("vault.recovery.code"), "kit-label");
  const c = add(box, "span", code, "kit-value");
  c.dir = "ltr";
  add(kit, "p", t("kit.what"));
  add(kit, "h2", t("kit.howTitle"));
  const steps = add(kit, "ol");
  for (const k of ["kit.step1", "kit.step2", "kit.step3", "kit.step4"] as const) add(steps, "li", t(k, { link: t("vault.recovery.forgotLink") }));
  add(kit, "h2", t("kit.limitsTitle"));
  const limits = add(kit, "ul");
  add(limits, "li", t("kit.keepSafe"));
  add(limits, "li", t("vault.recovery.limitPc"));
  add(limits, "li", t("kit.backups"));
  add(kit, "p", t("kit.notes"), "kit-notes");
  for (let i = 0; i < 3; i++) add(kit, "div", undefined, "kit-line");

  document.body.append(kit);
  try {
    window.print(); // Waits for the print dialog to close.
  } finally {
    kit.remove();
  }
}
