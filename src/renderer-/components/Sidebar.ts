type Item = { path: string; label: string; emoji: string };

const items: Item[] = [
  { path: '/', label: 'Dashboard', emoji: '🏠' },
  { path: '/automations', label: 'Automations', emoji: '⚙️' },
  { path: '/tasks', label: 'Tasks', emoji: '📋' },
  { path: '/aliases', label: 'Aliases', emoji: '👤' },
  { path: '/agents', label: 'Agents', emoji: '🤖' },
  { path: '/providers', label: 'Providers', emoji: '🔌' },
  { path: '/settings', label: 'Settings', emoji: '⚙︎' },
];

export function mountSidebar(el: HTMLElement) {
  el.innerHTML = `
    <div class="p-4">
      <div class="text-sm text-neutral-500 mb-2">Navigation</div>
      <nav class="space-y-1">
        ${items
          .map(
            (i) =>
              `<a href="#${i.path}" class="block rounded-md px-3 py-2 hover:bg-neutral-100">${i.emoji} ${i.label}</a>`
          )
          .join('')}
      </nav>
    </div>
  `;
}
