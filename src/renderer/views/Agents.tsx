import React, { useEffect, useMemo, useState } from 'react';
import { EDEN_MODELS, DEFAULT_MODEL } from '../constants/models';

export default function Agents() {
  const [settings, setSettings] = useState<any>({ bots: [] });
  const [agents, setAgents] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const load = async () => {
    try {
      setLoading(true);
      const s = await window.api.settings.get();
      setSettings(s);
      const data = await window.desktopAPI.listAgents();
      setAgents(Array.isArray(data) ? data : []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const aliasOptions = useMemo(() => (settings.bots || []) as string[], [settings]);

  async function saveAgent(id: string, patch: any) {
    await window.desktopAPI.updateAgent(id, patch);
    await load();
  }
  async function savePostingAlias(id: string, alias: string | null) {
    await window.desktopAPI.updateAgent(id, { postingAlias: alias });
    await load();
  }

  return (
    <div className="bg-white rounded-lg border border-neutral-200 p-4">
      <div className="flex items-center justify-between mb-3">
        <div className="text-sm font-medium">Agents</div>
        <button className="px-3 py-1.5 border rounded-md" onClick={load}>Refresh</button>
      </div>
      <div className="overflow-x-auto">
        <table className="min-w-full text-sm">
          <thead className="text-left text-neutral-600">
            <tr>
              <th className="py-2 pr-3">Agent</th>
              <th className="py-2 pr-3">Model</th>
              <th className="py-2 pr-3">Posting Alias</th>
              <th className="py-2 pr-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {agents.map(a => <AgentRow key={a.id} a={a} aliasOptions={aliasOptions} onSave={saveAgent} onSaveAlias={savePostingAlias} />)}
            {!agents.length && !loading && <tr><td colSpan={4} className="py-3 text-sm text-neutral-500">No agents found</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function AgentRow({ a, aliasOptions, onSave, onSaveAlias } : { a:any; aliasOptions:string[]; onSave:(id:string,patch:any)=>Promise<void>; onSaveAlias:(id:string, alias:string|null)=>Promise<void>; }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(a.name || '');
  const [desc, setDesc] = useState(a.description || '');
  const [base, setBase] = useState(a.basePrompt || '');
  const [model, setModel] = useState(a.model || DEFAULT_MODEL);
  const [alias, setAlias] = useState<string | null>(a.postingAlias || null);

  return (
    <tr className="border-t align-top" data-agent={a.id}>
      <td className="py-2 pr-3">
        <div className="font-medium">{a.name}</div>
        <div className="text-xs text-neutral-500">{a.description || ''}</div>
        <button className="px-3 py-1.5 border rounded-md mt-2" onClick={() => setOpen(v => !v)}>{open ? 'Close' : 'Edit'}</button>
        {open && (
          <div className="mt-2 space-y-2">
            <label className="block text-sm font-medium">Name</label>
            <input className="w-full border rounded-md px-3 py-2" value={name} onChange={e=>setName(e.target.value)} />
            <label className="block text-sm font-medium">Description</label>
            <textarea className="w-full border rounded-md px-3 py-2" rows={2} value={desc} onChange={e=>setDesc(e.target.value)} />
            <label className="block text-sm font-medium">Base Prompt</label>
            <textarea className="w-full border rounded-md px-3 py-2" rows={6} value={base} onChange={e=>setBase(e.target.value)} />
            <label className="block text-sm font-medium">Model</label>
            <select className="w-full border rounded-md px-3 py-2" value={model} onChange={e=>setModel(e.target.value)}>
              {EDEN_MODELS.map(g => (
                <optgroup key={g.provider} label={g.provider}>
                  {g.options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                </optgroup>
              ))}
            </select>
            <div className="flex gap-2 mt-2">
              <button className="bg-black text-white px-3 py-2 rounded-md" onClick={() => onSave(a.id, { name, description: desc, basePrompt: base, model })}>Save Agent</button>
              <button className="px-3 py-2 rounded-md border" onClick={() => { setName(a.name||''); setDesc(a.description||''); setBase(a.basePrompt||''); setModel(a.model||''); setOpen(false); }}>Cancel</button>
            </div>
          </div>
        )}
      </td>
      <td className="py-2 pr-3 text-neutral-700">{a.model}</td>
      <td className="py-2 pr-3">
        <div className="flex items-center gap-2">
          <select className="w-48 border rounded-md px-3 py-2" value={alias ?? ''} onChange={e=>setAlias(e.target.value || null)}>
            <option value="">(none)</option>
            {aliasOptions.map(b => <option key={b} value={b}>{b}</option>)}
          </select>
          <button className="px-3 py-1.5 border rounded-md" onClick={() => onSaveAlias(a.id, alias)}>Save</button>
        </div>
      </td>
      <td className="py-2 pr-3">
        <div className="flex flex-wrap gap-2">
          <button className="px-3 py-1.5 border rounded-md" onClick={() => window.desktopAPI.openBot(alias || '', 'https://x.com/login')}>Open Login</button>
          <button className="px-3 py-1.5 border rounded-md" onClick={() => window.desktopAPI.openBot(alias || '', 'https://x.com/home')}>Open Home</button>
          <button className="px-3 py-1.5 border rounded-md" onClick={() => {
            if (!alias) return alert('Pick alias');
            const txt = prompt('Compose text') || '';
            if (!txt) return;
            window.desktopAPI.composeBot(alias, txt);
          }}>Compose Test</button>
        </div>
      </td>
    </tr>
  );
}
