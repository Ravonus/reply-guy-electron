import store from '../../store';

const trim = (s?: string) => (s || '').trim();
const normBearer = (t?: string) => {
  const v = trim(t);
  if (!v) return '';
  return /^Bearer\s+/i.test(v) ? v : `Bearer ${v}`;
};

function base(): string {
  const url = trim(store.get('apiUrl') as string | undefined);
  if (!url) throw new Error('API URL not configured (Settings → API URL).');
  return url.replace(/\/+$/, '');
}

function headers(extra?: Record<string, string>) {
  const token = normBearer(store.get('apiToken') as string | undefined);
  return {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: token } : {}),
    ...extra,
  };
}

export async function apiGet<T>(path: string): Promise<T> {
  console.log('API GET', `${base()}${path}`);
  const res = await fetch(`${base()}${path}`, { headers: headers() });
  if (!res.ok)
    throw new Error(`GET ${path} → ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function apiPost<T>(path: string, body: any): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    method: 'POST',
    headers: headers(),
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok)
    throw new Error(`POST ${path} → ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function apiPatch<T>(path: string, body: any): Promise<T> {
  const res = await fetch(`${base()}${path}`, {
    method: 'PATCH',
    headers: headers(),
    body: JSON.stringify(body ?? {}),
  });
  if (!res.ok)
    throw new Error(`PATCH ${path} → ${res.status} ${await res.text()}`);
  return res.json() as Promise<T>;
}

export async function apiDelete(path: string): Promise<boolean> {
  const res = await fetch(`${base()}${path}`, {
    method: 'DELETE',
    headers: headers(),
  });
  if (!res.ok)
    throw new Error(`DELETE ${path} → ${res.status} ${await res.text()}`);
  return true;
}
