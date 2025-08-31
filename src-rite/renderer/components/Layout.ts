export function renderLayout(): HTMLElement {
  const root = document.createElement('div');
  root.className = 'container-app';

  const sidebar = document.createElement('aside');
  sidebar.className = 'sidebar';
  sidebar.id = 'sidebar';

  const topbar = document.createElement('header');
  topbar.className = 'topbar';
  topbar.innerHTML = `<div class="font-medium">Social Automation</div><div id="topbar-actions"></div>`;

  const content = document.createElement('main');
  content.className = 'content';
  content.id = 'content';

  root.appendChild(sidebar);
  root.appendChild(topbar);
  root.appendChild(content);
  return root;
}
