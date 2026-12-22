export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

const toastEl = $('toast');
let toastTimer: number | undefined;

export function toast(msg: string, isError = false): void {
  toastEl.textContent = msg;
  toastEl.classList.toggle('error', isError);
  toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toastEl.classList.remove('show'), isError ? 6000 : 2600);
}
