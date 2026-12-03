import type { InfoCard } from "../content/content";

/**
 * The card that opens when you read a billboard, ad or sign: what it is, a few
 * details and links (which open in a new tab). E, R, Escape, the Close button or
 * a click outside closes it. While it's open the game ignores the movement keys.
 */
export class InfoPanel {
  readonly element = document.createElement("section");
  private readonly body = document.createElement("div");
  private readonly closeButton = document.createElement("button");
  private shown = false;

  constructor() {
    const el = this.element;
    el.className = "info-card";
    el.hidden = true;
    el.tabIndex = -1;
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-modal", "true");
    el.setAttribute("aria-labelledby", "info-card-title");
    this.closeButton.type = "button";
    this.closeButton.className = "hud-button info-card__close";
    this.closeButton.innerHTML = "<kbd>E</kbd> Close";
    this.closeButton.addEventListener("click", () => this.close());
    el.append(this.body, this.closeButton);

    el.addEventListener("keydown", (event) => {
      if (event.code === "Escape" || event.code === "KeyE" || event.code === "KeyR") {
        event.preventDefault();
        this.close();
      }
      // keep the game's keys out while reading (Tab still moves between links)
      event.stopPropagation();
    });
    document.addEventListener("pointerdown", (event) => {
      if (this.shown && !el.contains(event.target as Node)) this.close();
    });
  }

  get isOpen(): boolean {
    return this.shown;
  }

  open(card: InfoCard): void {
    const parts: HTMLElement[] = [];
    const add = <K extends keyof HTMLElementTagNameMap>(tag: K, className: string, text?: string) => {
      const node = document.createElement(tag);
      node.className = className;
      if (text !== undefined) node.textContent = text;
      parts.push(node);
      return node;
    };
    add("p", "info-card__kicker", card.kicker);
    add("h2", "info-card__title", card.title).id = "info-card-title";
    add("p", "info-card__lead", card.lead);
    if (card.points?.length) {
      const list = add("ul", "info-card__points");
      for (const point of card.points) list.append(Object.assign(document.createElement("li"), { textContent: point }));
    }
    if (card.facts?.length) {
      const facts = add("dl", "info-card__facts");
      for (const [label, value] of card.facts) {
        facts.append(Object.assign(document.createElement("dt"), { textContent: label }), Object.assign(document.createElement("dd"), { textContent: value }));
      }
    }
    if (card.links?.length) {
      const links = add("div", "info-card__links");
      for (const link of card.links) {
        const a = document.createElement("a");
        a.className = "hud-button";
        a.href = link.url;
        a.textContent = link.label;
        if (!link.url.startsWith("mailto:")) {
          a.target = "_blank";
          a.rel = "noopener";
        }
        links.append(a);
      }
    }
    this.body.replaceChildren(...parts);
    this.element.hidden = false;
    this.shown = true;
    this.element.focus();
  }

  close(): void {
    if (!this.shown) return;
    this.shown = false;
    this.element.hidden = true;
    if (this.element.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
  }
}
