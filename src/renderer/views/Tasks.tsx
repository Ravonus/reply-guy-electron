import React, { useEffect, useState } from 'react';
import StatusBadge from '../ui/StatusBadge';

export default function Tasks() {
  const [jobs, setJobs] = useState<any[]>([]);
  const refresh = () => window.api.tasks.list().then(setJobs).catch(()=> setJobs([]));
  useEffect(() => { refresh(); }, []);

  return (
    <div className="bg-white rounded-lg border border-neutral-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-medium">Tasks</div>
        <button className="btn" onClick={refresh}>Refresh</button>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">ID</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Kind</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Provider</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Alias</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Status</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Progress</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {jobs.map(j => (
            <tr key={j.id}>
              <td className="border-b border-neutral-100 py-2 text-xs text-neutral-500">{j.id}</td>
              <td className="border-b border-neutral-100 py-2 text-sm">{j.kind}</td>
              <td className="border-b border-neutral-100 py-2 text-sm">{j.provider}</td>
              <td className="border-b border-neutral-100 py-2 text-sm">{j.alias}</td>
              <td className="border-b border-neutral-100 py-2 text-sm"><StatusBadge status={j.status} /></td>
              <td className="border-b border-neutral-100 py-2 text-sm">{j.progress ? `${j.progress.done}/${j.progress.total ?? '?'}` : '-'}</td>
              <td className="border-b border-neutral-100 py-2 text-sm">
                {(j.status === 'queued' || j.status === 'running') && (
                  <button className="btn" onClick={async () => { await window.api.tasks.cancel(j.id); refresh(); }}>Cancel</button>
                )}
              </td>
            </tr>
          ))}
          {!jobs.length && <tr><td className="py-4 text-neutral-500" colSpan={7}>No tasks.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
