import React, { useEffect, useState } from 'react';

export default function Providers() {
  const [list, setList] = useState<any[]>([]);
  useEffect(() => { window.api.providers.list().then(setList).catch(()=> setList([])); }, []);

  return (
    <div className="grid grid-cols-1 gap-4">
      {list.map(p => (
        <div key={p.id} className="bg-white rounded-lg border border-neutral-200 p-4 flex items-center justify-between">
          <div>
            <div className="font-medium">{p.name}</div>
            <div className="text-xs text-neutral-500">Capabilities: {p.capabilities.join(', ')}</div>
          </div>
          <div><span className={`text-xs px-2 py-0.5 rounded-full ${p.configured ? 'bg-green-200' : 'bg-neutral-200'}`}>{p.configured ? 'Configured' : 'Not configured'}</span></div>
        </div>
      ))}
      {!list.length && <div className="bg-white rounded-lg border border-neutral-200 p-4 text-sm text-neutral-500">No providers.</div>}
    </div>
  );
}
