import React, { useEffect, useState } from 'react';

export default function Aliases() {
  const [aliases, setAliases] = useState<string[]>([]);

  const load = async () => {
    const s = await window.api.settings.get();
    setAliases(s.bots || []);
  };

  useEffect(() => { load(); }, []);

  async function addAlias(e: React.FormEvent) {
    e.preventDefault();
    const fd = new FormData(e.target as HTMLFormElement);
    const alias = String(fd.get('alias') || '').trim();
    if (!alias) return;
    const next = Array.from(new Set([...(aliases||[]), alias]));
    await window.api.settings.update({ bots: next });
    (e.target as HTMLFormElement).reset();
    load();
  }

  async function removeAlias(a: string) {
    const next = (aliases || []).filter(x => x !== a);
    await window.api.settings.update({ bots: next });
    load();
  }

  return (
    <div className="bg-white rounded-lg border border-neutral-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-medium">Aliases</div>
        <form className="flex gap-2" onSubmit={addAlias}>
          <input className="w-48 border rounded-md px-3 py-2" name="alias" placeholder="new-alias"/>
          <button className="bg-black text-white px-3 py-2 rounded-md" type="submit">Add</button>
        </form>
      </div>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Alias</th>
            <th className="text-left text-xs uppercase tracking-wide text-neutral-500 border-b border-neutral-200 py-2">Actions</th>
          </tr>
        </thead>
        <tbody>
          {aliases.map(a => (
            <tr key={a}>
              <td className="border-b border-neutral-100 py-2 text-sm">{a}</td>
              <td className="border-b border-neutral-100 py-2 text-sm">
                <div className="flex gap-2">
                  <button className="px-3 py-1.5 border rounded-md" onClick={() => window.desktopAPI.openBot(a, 'https://x.com/login')}>Log in</button>
                  <button className="px-3 py-1.5 border rounded-md" onClick={() => window.desktopAPI.openBot(a, 'https://x.com/home')}>Open Home</button>
                  <button className="px-3 py-1.5 border rounded-md" onClick={() => removeAlias(a)}>Remove</button>
                </div>
              </td>
            </tr>
          ))}
          {!aliases.length && <tr><td className="py-3 text-sm text-neutral-500" colSpan={2}>No aliases.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}
