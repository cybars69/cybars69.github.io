// Filter chips for a list, with the filter state kept in the URL.
// Items carry data-<name>="a|b|c" and match if any checked value is in the list. Groups with nothing to show are hidden.
// Without JS the full list renders and the chips are hidden.
export function selector(form: HTMLFormElement, list: HTMLElement, name: string, aliases: Record<string, string> = {}) {
  const items = [...list.querySelectorAll<HTMLElement>('[data-item]')];
  const groups = [...list.querySelectorAll<HTMLElement>('[data-group]')];
  const boxes = [...form.querySelectorAll<HTMLInputElement>(`input[name="${name}"]`)];
  const all = form.querySelector<HTMLButtonElement>('button[type=reset]');
  const count = form.querySelector<HTMLElement>('[data-count]');

  const apply = (push: boolean) => {
    const want = boxes.filter((b) => b.checked).map((b) => b.value);
    let shown = 0;
    for (const i of items) {
      i.hidden = want.length > 0 && !(i.dataset[name] ?? '').split('|').some((v) => want.includes(v));
      if (!i.hidden) shown++;
    }
    for (const g of groups) g.hidden = !g.querySelector('[data-item]:not([hidden])');
    all?.setAttribute('aria-pressed', String(!want.length));
    if (count) count.textContent = want.length ? `Showing ${shown} of ${items.length}` : '';
    if (push) {
      const q = new URLSearchParams(want.map((v) => [name, v]));
      history.replaceState(null, '', `${location.pathname}${want.length ? `?${q}` : ''}${location.hash}`);
    }
  };

  const asked = new URLSearchParams(location.search).getAll(name).map((v) => aliases[v] ?? v);
  for (const b of boxes) {
    b.checked = asked.includes(b.value);
    const more = b.closest('details');
    if (b.checked && more) more.open = true;
  }
  form.hidden = false;
  form.addEventListener('change', () => apply(true));
  form.addEventListener('reset', () => setTimeout(() => apply(true)));
  apply(false);
}
