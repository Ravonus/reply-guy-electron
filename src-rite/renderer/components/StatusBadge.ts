export function statusBadge(status: string): string {
  const cls =
    status === 'succeeded' ? 'badge badge-ok' :
    status === 'failed' ? 'badge badge-err' :
    status === 'running' ? 'badge badge-warn' :
    status === 'canceled' ? 'badge' : 'badge';
  return `<span class="${cls}">${status}</span>`;
}
