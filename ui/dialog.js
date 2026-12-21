const QUIET_PERIOD = 450;
const OPENING_DELAY = 650;
const GUARD_INTERVAL = 80;

// The opener cannot activate a choice: wait for all inputs to release and a quiet period,
// then require a fresh pointer/key gesture to select AND a separate gesture to confirm.
export class Dialog {
  constructor(element) {
    this.element = element;
    this.body = element.querySelector(".dialog-body");
    this.held = new Set();
    this.version = 0;
    this.readyAt = 0;
    this.lastInput = 0;
    this.gestures = new WeakMap();
    document.addEventListener(
      "pointerdown",
      (e) => {
        this.held.add("p" + e.pointerId);
        this.lastInput = performance.now();
        const button = e.target.closest("button");
        if (button && this.ready()) this.gestures.set(button, this.version);
      },
      true,
    );
    const release = (e) => {
      this.held.delete("p" + e.pointerId);
      this.lastInput = performance.now();
    };
    document.addEventListener("pointerup", release, true);
    document.addEventListener("pointercancel", release, true);
    document.addEventListener(
      "keydown",
      (e) => {
        if ([" ", "Enter"].includes(e.key)) {
          const button = e.target.closest("button");
          if (!e.repeat && button && this.ready())
            this.gestures.set(button, this.version);
          this.held.add(e.code);
          this.lastInput = performance.now();
        }
      },
      true,
    );
    document.addEventListener(
      "keyup",
      (e) => {
        this.held.delete(e.code);
        this.lastInput = performance.now();
      },
      true,
    );
    window.addEventListener("blur", () => {
      this.held.clear();
      this.version++;
    });
    element.addEventListener("cancel", (e) => e.preventDefault());
    element.addEventListener(
      "click",
      (e) => {
        const button = e.target.closest("button");
        if (!button) return;
        if (this.gestures.get(button) !== this.version || button.disabled) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        this.gestures.delete(button);
      },
      true,
    );
  }

  tryArm() {
    if (
      this.element.open &&
      !this.armed &&
      performance.now() >= this.readyAt &&
      !this.held.size &&
      performance.now() - this.lastInput > QUIET_PERIOD
    ) {
      this.armed = true;
      clearInterval(this.timer);
      this.timer = null;
      this.body
        .querySelectorAll("[data-guard]")
        .forEach(
          (button) => (button.disabled = button.dataset.unavailable === "true"),
        );
      const hint = this.body.querySelector(".input-hint");
      if (hint && this.body.querySelector(".choices"))
        hint.textContent =
          "Choose an option, then confirm. Your project is paused.";
      else if (hint)
        hint.textContent = "Select an available skill to review its cost.";
    }
  }

  startGuardTimer() {
    clearInterval(this.timer);
    this.timer = setInterval(() => this.tryArm(), GUARD_INTERVAL);
  }
  ready() {
    return this.armed && performance.now() >= this.readyAt;
  }
  disarm() {
    this.version++;
    this.armed = false;
    this.readyAt = performance.now() + OPENING_DELAY;
    this.body
      .querySelectorAll("[data-guard]")
      .forEach((button) => (button.disabled = true));
  }
  show(html) {
    this.body.innerHTML = html;
    this.disarm();
    if (!this.element.open) this.element.showModal();
    this.element.scrollTop = 0;
    this.startGuardTimer();
    const heading = this.body.querySelector("h2");
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }
  close() {
    clearInterval(this.timer);
    this.timer = null;
    this.element.close();
    this.version++;
    this.armed = false;
  }
  button(label, action, unavailable = false, className = "primary") {
    const button = document.createElement("button");
    button.textContent = label;
    button.className = className;
    button.dataset.guard = "";
    button.dataset.unavailable = String(unavailable);
    button.disabled = true;
    button.onclick = action;
    return button;
  }
  choices({ eyebrow, title, description, items, onConfirm, extra }) {
    this.show(
      `<p class="eyebrow">${eyebrow}</p>
      <h2 tabindex="-1">${title}</h2>
      <p>${description}</p>
      <p class="input-hint" role="status">Release controls and take a moment to read.</p>
      <div class="choices"></div>
      <div class="dialog-actions"></div>`,
    );
    let selected = null;
    const grid = this.body.querySelector(".choices");
    const actions = this.body.querySelector(".dialog-actions");
    const confirm = this.button(
      "Select an option first",
      () => {
        if (selected === null) return;
        const id = selected;
        selected = null;
        confirm.disabled = true;
        onConfirm(id);
      },
      true,
    );
    items.forEach((item, i) => {
      const button = this.button(
        "",
        () => {
          selected = item.id;
          for (const option of grid.querySelectorAll("button")) {
            const active = option === button;
            option.classList.toggle("selected", active);
            option.setAttribute("aria-pressed", String(active));
          }
          confirm.textContent = `Confirm: ${item.name}`;
          confirm.dataset.unavailable = "false";
          confirm.disabled = false;
        },
        item.disabled,
        "choice",
      );
      button.innerHTML = `<span class="choice-number">0${i + 1}</span><strong>${item.name}</strong><span>${item.description}</span>${item.meta ? `<small>${item.meta}</small>` : ""}`;
      button.setAttribute("aria-pressed", "false");
      grid.append(button);
    });
    actions.append(confirm);
    extra?.(actions);
  }
}
