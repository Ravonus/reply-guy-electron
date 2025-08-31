import React, { useEffect, useState } from 'react';

export default function Automations() {
  const [aliases, setAliases] = useState<string[]>([]);
  const [providers, setProviders] = useState<any[]>([]);

  useEffect(() => {
    window.api.settings.get().then(s => setAliases((s.bots||[]) as string[]));
    window.api.providers.list().then(setProviders).catch(()=> setProviders([]));
  }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    const input = {
      provider: String(fd.get('provider')),
      alias: String(fd.get('alias')),
      params: {
        query: String(fd.get('query') || 'home'),
        maxActions: Number(fd.get('maxActions') || 10),
        minDelayMs: Number(fd.get('minDelayMs') || 2000),
        maxDelayMs: Number(fd.get('maxDelayMs') || 6000),
      },
    };
    await window.api.tasks.createAutoLike(input);
    location.hash = '#/tasks';
  }

  return (
    <div className="grid grid-cols-1 gap-4">
      <div className="bg-white rounded-lg border border-neutral-200 p-4">
        <div className="font-medium mb-2">Auto Like</div>
        <form className="grid grid-cols-2 gap-3" onSubmit={onSubmit}>
          <div>
            <label className="block text-sm font-medium text-neutral-700">Provider</label>
            <select className="w-full border rounded-md px-3 py-2" name="provider">
              {providers.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700">Alias</label>
            <select className="w-full border rounded-md px-3 py-2" name="alias">
              {aliases.map(a => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div className="col-span-2">
            <label className="block text-sm font-medium text-neutral-700">Query</label>
            <input className="w-full border rounded-md px-3 py-2" name="query" placeholder="home | following | search query"/>
          </div>
          <div>
            <label className="block text-sm font-medium text-neutral-700">Max actions</label>
            <input className="w-full border rounded-md px-3 py-2" name="maxActions" type="number" defaultValue={10} min={1}/>
          </div>
          <div className="flex gap-2">
            <div>
              <label className="block text-sm font-medium text-neutral-700">Min delay (ms)</label>
              <input className="w-full border rounded-md px-3 py-2" name="minDelayMs" type="number" defaultValue={2000}/>
            </div>
            <div>
              <label className="block text-sm font-medium text-neutral-700">Max delay (ms)</label>
              <input className="w-full border rounded-md px-3 py-2" name="maxDelayMs" type="number" defaultValue={6000}/>
            </div>
          </div>
          <div className="col-span-2">
            <button className="bg-black text-white px-3 py-2 rounded-md" type="submit">Start</button>
          </div>
        </form>
      </div>
    </div>
  );
}
