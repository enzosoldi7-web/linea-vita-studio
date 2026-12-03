import type { AppDatabase, Client, CompanySettings, Job } from '../types';

export async function fetchDatabase(): Promise<AppDatabase> {
  const res = await fetch('/api/db');
  if (!res.ok) throw new Error('Impossibile caricare il database locale.');
  return res.json() as Promise<AppDatabase>;
}

export async function saveClientApi(client: Client): Promise<Client> {
  const res = await fetch('/api/clients', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(client),
  });
  if (!res.ok) throw new Error('Errore salvataggio cliente.');
  const data = (await res.json()) as { client: Client };
  return data.client;
}

export async function deleteClientApi(id: string): Promise<void> {
  const res = await fetch(`/api/clients/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Errore eliminazione cliente.');
}

export async function saveJobApi(job: Job): Promise<Job> {
  const res = await fetch('/api/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(job),
  });
  if (!res.ok) throw new Error('Errore salvataggio commessa.');
  const data = (await res.json()) as { job: Job };
  return data.job;
}

export async function deleteJobApi(id: string): Promise<void> {
  const res = await fetch(`/api/jobs/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!res.ok) throw new Error('Errore eliminazione commessa.');
}

export async function saveSettingsApi(settings: CompanySettings): Promise<CompanySettings> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(settings),
  });
  if (!res.ok) throw new Error('Errore salvataggio impostazioni.');
  const data = (await res.json()) as { settings: CompanySettings };
  return data.settings;
}

export async function resetDemoApi(): Promise<AppDatabase> {
  const res = await fetch('/api/reset-demo', { method: 'POST' });
  if (!res.ok) throw new Error('Errore ripristino dati demo.');
  return res.json() as Promise<AppDatabase>;
}
