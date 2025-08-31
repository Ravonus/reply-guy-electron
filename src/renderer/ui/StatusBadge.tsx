import React from 'react';

export default function StatusBadge({ status }: { status: string }) {
  const cls =
    status === 'succeeded' ? 'bg-green-200' :
    status === 'failed' ? 'bg-red-200' :
    status === 'running' ? 'bg-yellow-200' :
    'bg-neutral-200';
  return <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${cls}`}>{status}</span>;
}
