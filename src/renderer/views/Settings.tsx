import React, { useEffect, useState } from 'react';

export default function Settings() {
  const [s, setS] = useState<any>({ bots: [] });

  useEffect(() => { window.api.settings.get().then(setS); }, []);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    const bots = String(fd.get('bots') || '').split(',').map(s => s.trim()).filter(Boolean);
    const patch = {
      workspaceId: String(fd.get('workspaceId') || ''),
      bots,
      apiUrl: String(fd.get('apiUrl') || ''),
      apiToken: String(fd.get('apiToken') || ''),
    };
    const saved = await window.api.settings.update(patch);
    setS(saved);
    alert('Saved.');
  }

  return (
    <form className="bg-white rounded-lg border border-neutral-200 p-4 space-y-3" onSubmit={onSubmit}>
      <div>
        <label className="block text-sm font-medium">Workspace ID</label>
        <input className="w-full border rounded-md px-3 py-2" name="workspaceId" defaultValue={s.workspaceId || ''} placeholder="dev-workspace"/>
      </div>
      <div>
        <label className="block text-sm font-medium">Bots (aliases, comma separated)</label>
        <input className="w-full border rounded-md px-3 py-2" name="bots" defaultValue={(s.bots || []).join(', ')} placeholder="main, alt1, alt2"/>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium">API URL</label>
          <input className="w-full border rounded-md px-3 py-2" name="apiUrl" defaultValue={s.apiUrl || ''} placeholder="https://your.api"/>
        </div>
        <div>
          <label className="block text-sm font-medium">API Token</label>
          <input className="w-full border rounded-md px-3 py-2" name="apiToken" defaultValue={s.apiToken || ''} placeholder="Bearer xxx.yyy.zzz"/>
        </div>
      </div>
      <div className="flex gap-2">
        <button className="bg-black text-white px-3 py-2 rounded-md" type="submit">Save</button>
      </div>
    </form>
  );
}
