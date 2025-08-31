import React, { useEffect, useState } from 'react';
import StatusBadge from '../ui/StatusBadge';

export default function Dashboard() {
  const [jobs, setJobs] = useState<any[]>([]);

  useEffect(() => { window.api.tasks.list().then(setJobs).catch(()=> setJobs([])); }, []);

  const counts = jobs.reduce((acc, j) => ({ ...acc, [j.status]: (acc[j.status] || 0) + 1 }), {} as Record<string, number>);

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-3 gap-4">
        {['queued','running','succeeded','failed','canceled'].map(s => (
          <div key={s} className="bg-white rounded-lg border border-neutral-200 p-4">
            <div className="text-sm text-neutral-500 mb-1">{s}</div>
            <div className="text-2xl font-semibold">{counts[s] || 0}</div>
          </div>
        ))}
      </div>
      <div className="bg-white rounded-lg border border-neutral-200 p-4">
        <div className="text-sm font-medium mb-3">Recent tasks</div>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Kind</th>
              <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Provider</th>
              <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Status</th>
              <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Created</th>
            </tr>
          </thead>
          <tbody>
            {jobs.slice(0,8).map(j => (
              <tr key={j.id}>
                <td className="border-b border-neutral-100 py-2 text-sm">{j.kind}</td>
                <td className="border-b border-neutral-100 py-2 text-sm">{j.provider}</td>
                <td className="border-b border-neutral-100 py-2 text-sm"><StatusBadge status={j.status} /></td>
                <td className="border-b border-neutral-100 py-2 text-sm">{new Date(j.createdAt).toLocaleString()}</td>
              </tr>
            ))}
            {!jobs.length && <tr><td className="py-4 text-neutral-500" colSpan={4}>No tasks yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
