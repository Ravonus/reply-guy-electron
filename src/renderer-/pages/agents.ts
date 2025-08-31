import { api } from '../lib/ipc';
import { EDEN_MODELS, DEFAULT_MODEL } from '../constants/models';

export async function pageAgents(root: HTMLElement) {
  const list = await api.agents.list();
  root.innerHTML = `
    <div class="flex items-center justify-between mb-3">
      <div class="text-sm font-medium">Agents</div>
      <button id="new" class="btn btn-primary">New Agent</button>
    </div>
    <div id="cards" class="grid grid-cols-1 gap-4"></div>
  `;
  const cards = root.querySelector('#cards') as HTMLElement;
  cards.innerHTML =
    list.map(card).join('') ||
    `<div class="card text-sm text-neutral-500">No agents yet.</div>`;

  root.querySelector('#new')!.addEventListener('click', async () => {
    await api.agents.create({
      name: 'New Agent',
      model: DEFAULT_MODEL,
      temperature: 1,
      system: '',
    });
    location.hash = '/agents';
  });

  cards.addEventListener('click', async (e) => {
    const t = e.target as HTMLElement;
    if (t.dataset.save) {
      const id = t.dataset.save!;
      const el = document.getElementById(`agent-${id}`)!;
      const name = (el.querySelector('input[name="name"]') as HTMLInputElement)
        .value;
      const model = (
        el.querySelector('select[name="model"]') as HTMLSelectElement
      ).value;
      const temperature = Number(
        (el.querySelector('input[name="temperature"]') as HTMLInputElement)
          .value
      );
      const system = (
        el.querySelector('textarea[name="system"]') as HTMLTextAreaElement
      ).value;
      await api.agents.update({ id, name, model, temperature, system });
      alert('Saved.');
    } else if (t.dataset.remove) {
      await api.agents.remove(t.dataset.remove!);
      location.hash = '/agents';
    }
  });

  function card(a: any) {
    return `
      <div class="card" id="agent-${a.id}">
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="label">Name</label>
            <input class="input" name="name" value="${esc(a.name)}"/>
          </div>
          <div>
            <label class="label">Model</label>
            <select class="input" name="model">${options(a.model)}</select>
          </div>
          <div>
            <label class="label">Temperature</label>
            <input class="input" type="number" name="temperature" min="0" max="2" step="0.1" value="${
              a.temperature ?? 1
            }"/>
          </div>
          <div class="col-span-2">
            <label class="label">System Prompt</label>
            <textarea class="input" name="system" rows="4">${esc(
              a.system || ''
            )}</textarea>
          </div>
        </div>
        <div class="mt-3 flex gap-2">
          <button class="btn btn-primary" data-save="${a.id}">Save</button>
          <button class="btn" data-remove="${a.id}">Delete</button>
        </div>
      </div>`;
  }
  function options(selected: string) {
    return EDEN_MODELS.map(
      (g) => `
      <optgroup label="${esc(g.label)}">
        ${g.models
          .map(
            (m) =>
              `<option value="${m.id}" ${
                m.id === selected ? 'selected' : ''
              }>${esc(m.label)}</option>`
          )
          .join('')}
      </optgroup>`
    ).join('');
  }
  function esc(s: string) {
    return s.replace(
      /[&<>"']/g,
      (c) =>
        ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;',
        }[c]!)
    );
  }
}
