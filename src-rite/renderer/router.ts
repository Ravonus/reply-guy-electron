type RouteHandler = (root: HTMLElement) => Promise<void> | void;

const routes = new Map<string, RouteHandler>();
let notFound: RouteHandler = (root)=> { root.innerHTML = '<p class="text-sm text-neutral-500">Not found</p>'; };

export function registerRoute(path: string, handler: RouteHandler) {
  routes.set(path, handler);
}

export function registerNotFound(handler: RouteHandler) { notFound = handler; }

export function startRouter(root: HTMLElement) {
  async function render() {
    const hash = location.hash.replace(/^#/, '') || '/';
    const handler = routes.get(hash) || notFound;
    await handler(root);
  }
  window.addEventListener('hashchange', render);
  render();
}
