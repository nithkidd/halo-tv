export function el(className: string, parent?: HTMLElement): HTMLDivElement {
  const node = document.createElement("div");
  node.className = className;
  if (parent) parent.appendChild(node);
  return node;
}

let toastTimer = 0;

export function toast(stage: HTMLElement, message: string): void {
  const node = stage.querySelector<HTMLElement>(".toast") || el("toast", stage);
  node.textContent = message;
  node.offsetWidth; // start from hidden, so a new toast slides in
  node.classList.add("is-on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => node.classList.remove("is-on"), 3000);
}

export function clockTime(at: number): string {
  return new Date(at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}
