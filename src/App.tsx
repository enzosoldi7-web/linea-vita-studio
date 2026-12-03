import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Compass,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  LayoutDashboard,
  Menu,
  Settings,
  Users,
  X,
} from 'lucide-react';
import type { AppDatabase, Client, CompanySettings, Job, RothoblaasProduct } from './types';
import {
  deleteClientApi,
  deleteJobApi,
  fetchDatabase,
  resetDemoApi,
  saveClientApi,
  saveJobApi,
  saveSettingsApi,
} from './utils/api';
import { generateId } from './utils/formatters';
import { DashboardView } from './components/DashboardView';
import { ClientsView } from './components/ClientsView';
import { JobsView } from './components/JobsView';
import { CatalogView } from './components/CatalogView';
import { DesignerView } from './components/DesignerView';
import { QuoteView } from './components/QuoteView';
import { DocumentsView, type DocTab } from './components/DocumentsView';
import { SettingsView } from './components/SettingsView';

type NavTab =
  | 'dashboard'
  | 'jobs'
  | 'clients'
  | 'designer'
  | 'catalog'
  | 'quote'
  | 'documents'
  | 'settings';

const NAV_ITEMS: Array<{
  id: NavTab;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Panoramica', icon: LayoutDashboard },
  { id: 'jobs', label: 'Commesse', icon: FolderKanban },
  { id: 'clients', label: 'Clienti', icon: Users },
  { id: 'designer', label: 'Progettazione 2D/3D', icon: Compass },
  { id: 'catalog', label: 'Catalogo Rothoblaas', icon: BookOpen },
  { id: 'quote', label: 'Preventivi & Computo', icon: FileSpreadsheet },
  { id: 'documents', label: 'Documenti Cantiere', icon: FileText },
  { id: 'settings', label: 'Impostazioni', icon: Settings },
];

export default function App() {
  const [db, setDb] = useState<AppDatabase | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [activeJobId, setActiveJobId] = useState<string>('');
  const [initialDocTab, setInitialDocTab] = useState<DocTab>('etc');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const data = await fetchDatabase();
        setDb(data);
        setActiveJobId(data.jobs[0]?.id ?? '');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Errore caricamento dati.');
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  const handleSaveClient = async (client: Client) => {
    const saved = await saveClientApi(client);
    setDb((prev) => {
      if (!prev) return prev;
      const exists = prev.clients.some((c) => c.id === saved.id);
      return {
        ...prev,
        clients: exists
          ? prev.clients.map((c) => (c.id === saved.id ? saved : c))
          : [saved, ...prev.clients],
      };
    });
  };

  const handleDeleteClient = async (id: string) => {
    await deleteClientApi(id);
    setDb((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        clients: prev.clients.filter((c) => c.id !== id),
      };
    });
  };

  const handleSaveJob = async (job: Job) => {
    const saved = await saveJobApi(job);
    setDb((prev) => {
      if (!prev) return prev;
      const exists = prev.jobs.some((j) => j.id === saved.id);
      return {
        ...prev,
        jobs: exists
          ? prev.jobs.map((j) => (j.id === saved.id ? saved : j))
          : [saved, ...prev.jobs],
      };
    });
    setActiveJobId(saved.id);
  };

  const handleDeleteJob = async (id: string) => {
    await deleteJobApi(id);
    setDb((prev) => {
      if (!prev) return prev;
      const remaining = prev.jobs.filter((j) => j.id !== id);
      if (activeJobId === id) {
        setActiveJobId(remaining[0]?.id ?? '');
      }
      return {
        ...prev,
        jobs: remaining,
      };
    });
  };

  const handleSaveSettings = async (settings: CompanySettings) => {
    const saved = await saveSettingsApi(settings);
    setDb((prev) => (prev ? { ...prev, settings: saved } : prev));
  };

  const handleResetDemo = async () => {
    const fresh = await resetDemoApi();
    setDb(fresh);
    setActiveJobId(fresh.jobs[0]?.id ?? '');
    setActiveTab('dashboard');
  };

  const handleAddProductToActiveQuote = (product: RothoblaasProduct) => {
    if (!db) return;
    const job = db.jobs.find((j) => j.id === activeJobId) ?? db.jobs[0];
    if (!job) return;
    const existing = job.quote.items.find((it) => it.code === product.code);
    const nextItems = existing
      ? job.quote.items.map((it) =>
          it.code === product.code ? { ...it, quantity: it.quantity + 1 } : it
        )
      : [
          ...job.quote.items,
          {
            id: generateId('qitem'),
            code: product.code,
            description: product.name,
            category:
              product.family === 'Accessori & Tenuta'
                ? ('Fissaggi & Tenuta' as const)
                : ('Materiale Rothoblaas' as const),
            unit: product.unit,
            quantity: 1,
            unitPrice: product.unitPrice,
            source: 'manual' as const,
          },
        ];
    void handleSaveJob({
      ...job,
      quote: { ...job.quote, items: nextItems },
    });
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3">
          <div className="h-6 w-48 bg-[#E2E8F0] rounded animate-pulse" />
          <div className="h-32 w-full bg-white border border-[#E2E8F0] rounded-lg animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !db) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="bg-white border border-[#CBD5E1] rounded-lg p-6 max-w-md text-center">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            Errore di Connessione Archivio
          </h2>
          <p className="mt-1 text-sm text-[#64748B]">{error}</p>
        </div>
      </div>
    );
  }

  const activeJob = db.jobs.find((j) => j.id === activeJobId) ?? db.jobs[0];
  const activeClient = activeJob
    ? db.clients.find((c) => c.id === activeJob.clientId)
    : undefined;

  const currentNavLabel =
    NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Panoramica';

  const selectJobAndGo = (
    jobId: string,
    targetTab: 'designer' | 'quote' | 'documents' = 'designer'
  ) => {
    setActiveJobId(jobId);
    setActiveTab(targetTab);
  };

  return (
    <div className="min-h-screen flex bg-[#F8FAFC] text-[#0F172A]">
      {/* Desktop Sidebar */}
      <aside className="no-print hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#E2E8F0]">
        <div className="h-16 px-5 flex items-center border-b border-[#E2E8F0]">
          <button
            onClick={() => setActiveTab('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-[#0F172A] whitespace-nowrap shrink-0"
          >
            LineaVita Studio
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                    : 'text-[#475569] hover:bg-[#F8FAFC] hover:text-[#0F172A]'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-[#1D4ED8]' : 'text-[#64748B]'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#E2E8F0] text-xs text-[#64748B]">
          <div className="font-medium text-[#334155] truncate">
            {db.settings.companyName}
          </div>
          <div className="mt-0.5 font-mono text-[11px] truncate">
            EN 795:2012 · UNI 11578
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#0F172A]/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative w-64 bg-white h-full border-r border-[#E2E8F0] flex flex-col z-10">
            <div className="h-16 px-4 flex items-center justify-between border-b border-[#E2E8F0]">
              <span className="font-display text-lg font-bold text-[#0F172A]">
                LineaVita Studio
              </span>
              <button
                onClick={() => setMobileMenuOpen(false)}
                className="p-1.5 text-[#64748B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-md ${
                      isActive
                        ? 'bg-[#EFF6FF] text-[#1D4ED8] font-semibold'
                        : 'text-[#475569]'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-[248px] flex flex-col min-w-0">
        {/* Contextual Top Bar */}
        <header className="no-print h-16 bg-white border-b border-[#E2E8F0] px-4 md:px-8 flex items-center justify-between gap-8 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-1.5 text-[#475569] hover:text-[#0F172A]"
              aria-label="Apri menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="text-sm text-[#64748B] flex items-center gap-2 truncate">
              <span className="font-medium text-[#0F172A] whitespace-nowrap">
                {currentNavLabel}
              </span>
              {activeJob &&
                (activeTab === 'designer' ||
                  activeTab === 'quote' ||
                  activeTab === 'documents') && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span className="font-mono text-xs text-[#1D4ED8] truncate">
                      {activeJob.code}
                    </span>
                  </>
                )}
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {db.jobs.length > 0 && (
              <select
                value={activeJob?.id ?? ''}
                onChange={(e) => setActiveJobId(e.target.value)}
                aria-label="Commessa attiva"
                className="hidden sm:block max-w-[260px] truncate px-3 py-1.5 text-xs font-medium bg-[#F8FAFC] border border-[#CBD5E1] rounded-md text-[#0F172A]"
              >
                {db.jobs.map((j) => (
                  <option key={j.id} value={j.id}>
                    {j.code} — {j.title}
                  </option>
                ))}
              </select>
            )}
            <button
              onClick={() => setActiveTab('designer')}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              Studio 2D / 3D
            </button>
          </div>
        </header>

        {/* Viewport */}
        <main className="flex-1 p-4 md:p-8 max-w-[1480px] w-full mx-auto">
          {activeTab === 'dashboard' && (
            <DashboardView
              clients={db.clients}
              jobs={db.jobs}
              onSelectJob={selectJobAndGo}
              onNavigate={(tab) => setActiveTab(tab)}
            />
          )}

          {activeTab === 'clients' && (
            <ClientsView
              clients={db.clients}
              jobs={db.jobs}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
              onOpenJob={(id) => selectJobAndGo(id, 'designer')}
            />
          )}

          {activeTab === 'jobs' && (
            <JobsView
              jobs={db.jobs}
              clients={db.clients}
              catalog={db.catalog}
              settings={db.settings}
              activeJobId={activeJob?.id ?? ''}
              onSaveJob={handleSaveJob}
              onDeleteJob={handleDeleteJob}
              onOpenJobWorkspace={(id, tab) => selectJobAndGo(id, tab)}
            />
          )}

          {activeTab === 'catalog' && (
            <CatalogView
              catalog={db.catalog}
              activeJobTitle={activeJob ? `${activeJob.code} · ${activeJob.title}` : 'Nessuna'}
              onAddProductToActiveQuote={handleAddProductToActiveQuote}
            />
          )}

          {activeTab === 'designer' && activeJob && (
            <DesignerView
              job={activeJob}
              catalog={db.catalog}
              onUpdateJob={handleSaveJob}
              onSyncQuoteAndOpen={async (nextJob) => {
                await handleSaveJob(nextJob);
                setActiveTab('quote');
              }}
            />
          )}

          {activeTab === 'quote' && activeJob && (
            <QuoteView
              job={activeJob}
              client={activeClient}
              catalog={db.catalog}
              onUpdateJob={handleSaveJob}
              onPrintQuoteDoc={() => {
                setInitialDocTab('quote');
                setActiveTab('documents');
              }}
            />
          )}

          {activeTab === 'documents' && activeJob && (
            <DocumentsView
              key={`${activeJob.id}-${initialDocTab}`}
              job={activeJob}
              client={activeClient}
              settings={db.settings}
              initialDocTab={initialDocTab}
              onUpdateJob={handleSaveJob}
            />
          )}

          {(activeTab === 'designer' ||
            activeTab === 'quote' ||
            activeTab === 'documents') &&
            !activeJob && (
              <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
                <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                  Nessuna commessa selezionata
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Crea o seleziona una commessa nella sezione Commesse per avviare la progettazione 2D/3D, il preventivo o i documenti di cantiere.
                </p>
                <button
                  onClick={() => setActiveTab('jobs')}
                  className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md"
                >
                  Vai a Commesse
                </button>
              </div>
            )}

          {activeTab === 'settings' && (
            <SettingsView
              settings={db.settings}
              onSaveSettings={handleSaveSettings}
              onResetDemo={handleResetDemo}
            />
          )}
        </main>
      </div>
    </div>
  );
}
