import express from 'express';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AppDatabase, Client, CompanySettings, Job } from './src/types.ts';
import { createInitialDatabase } from './src/data/seedData.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolveDataDir(): string {
  const preferred = path.resolve(__dirname, 'data');
  try {
    if (!fs.existsSync(preferred)) {
      fs.mkdirSync(preferred, { recursive: true });
    }
    fs.accessSync(preferred, fs.constants.W_OK);
    return preferred;
  } catch {
    const fallback = path.join(os.tmpdir(), 'lineavita-data');
    if (!fs.existsSync(fallback)) {
      fs.mkdirSync(fallback, { recursive: true });
    }
    return fallback;
  }
}

const DATA_DIR = resolveDataDir();
const DB_FILE = path.join(DATA_DIR, 'db.json');

function ensureDatabase(): AppDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(DB_FILE)) {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
  try {
    const raw = fs.readFileSync(DB_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as AppDatabase;
    if (!parsed.clients || !parsed.jobs || !parsed.catalog || !parsed.settings) {
      throw new Error('Invalid DB structure');
    }
    return parsed;
  } catch {
    const initial = createInitialDatabase();
    fs.writeFileSync(DB_FILE, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }
}

function saveDatabase(db: AppDatabase): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(db, null, 2), 'utf-8');
  fs.renameSync(tmpFile, DB_FILE);
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  // Health & DB read
  app.get('/api/db', (_req, res) => {
    const db = ensureDatabase();
    res.json(db);
  });

  // Clients CRUD
  app.post('/api/clients', (req, res) => {
    const db = ensureDatabase();
    const client = req.body as Client;
    if (!client || !client.id || !client.name) {
      res.status(400).json({ error: 'Dati cliente non validi.' });
      return;
    }
    const idx = db.clients.findIndex((c) => c.id === client.id);
    if (idx >= 0) {
      db.clients[idx] = client;
    } else {
      db.clients.unshift(client);
    }
    saveDatabase(db);
    res.json({ client });
  });

  app.delete('/api/clients/:id', (req, res) => {
    const db = ensureDatabase();
    const { id } = req.params;
    db.clients = db.clients.filter((c) => c.id !== id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Jobs CRUD
  app.post('/api/jobs', (req, res) => {
    const db = ensureDatabase();
    const job = req.body as Job;
    if (!job || !job.id || !job.title) {
      res.status(400).json({ error: 'Dati commessa non validi.' });
      return;
    }
    const idx = db.jobs.findIndex((j) => j.id === job.id);
    if (idx >= 0) {
      db.jobs[idx] = job;
    } else {
      db.jobs.unshift(job);
    }
    saveDatabase(db);
    res.json({ job });
  });

  app.delete('/api/jobs/:id', (req, res) => {
    const db = ensureDatabase();
    const { id } = req.params;
    db.jobs = db.jobs.filter((j) => j.id !== id);
    saveDatabase(db);
    res.json({ ok: true });
  });

  // Company Settings
  app.put('/api/settings', (req, res) => {
    const db = ensureDatabase();
    db.settings = req.body as CompanySettings;
    saveDatabase(db);
    res.json({ settings: db.settings });
  });

  // Reset demo data
  app.post('/api/reset-demo', (_req, res) => {
    const fresh = createInitialDatabase();
    saveDatabase(fresh);
    res.json(fresh);
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);

  // Mount Vite middleware in development, static dist in production
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LineaVita Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
