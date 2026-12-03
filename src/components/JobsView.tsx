import React, { useState } from 'react';
import {
  Compass,
  Edit3,
  FileSpreadsheet,
  FileText,
  FolderKanban,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  Client,
  CompanySettings,
  Job,
  JobStatus,
  RoofCoverType,
  RoofPreset,
  RothoblaasProduct,
  SubstrateType,
} from '../types';
import {
  buildPresetPolygon,
  computeRoofSlopeAreaM2,
  generateQuoteItemsFromProject,
  recommendTowerCode,
} from '../utils/roofGeometry';
import {
  computeQuoteTotals,
  formatCurrency,
  formatDateIT,
  generateId,
  getStatusTextClass,
} from '../utils/formatters';

interface JobsViewProps {
  jobs: Job[];
  clients: Client[];
  catalog: RothoblaasProduct[];
  settings: CompanySettings;
  activeJobId: string;
  onSaveJob: (job: Job) => Promise<void>;
  onDeleteJob: (id: string) => Promise<void>;
  onOpenJobWorkspace: (jobId: string, tab: 'designer' | 'quote' | 'documents') => void;
}

const JOB_STATUSES: JobStatus[] = [
  'Sopralluogo',
  'Progettazione',
  'Preventivato',
  'In Installazione',
  'Collaudato',
  'Manutenzione',
];

export const JobsView: React.FC<JobsViewProps> = ({
  jobs,
  clients,
  catalog,
  settings,
  activeJobId,
  onSaveJob,
  onDeleteJob,
  onOpenJobWorkspace,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Tutte' | JobStatus>('Tutte');
  const [editing, setEditing] = useState<Job | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = jobs.filter((j) => {
    const matchesStatus = statusFilter === 'Tutte' || j.status === statusFilter;
    const client = clients.find((c) => c.id === j.clientId);
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      j.title.toLowerCase().includes(q) ||
      j.code.toLowerCase().includes(q) ||
      j.siteCity.toLowerCase().includes(q) ||
      (client && client.name.toLowerCase().includes(q));
    return matchesStatus && matchesQuery;
  });

  const createNewJob = (): Job => {
    const nextNum = jobs.length + 25;
    const code = `COM-2026-0${nextNum}`;
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = `${Number(today.slice(0, 4)) + 1}${today.slice(4)}`;
    const defaultClientId = clients[0]?.id || '';
    const defaultSubstrate: SubstrateType = 'Legno';
    const defaultInsulation = 140;
    const defaultPreset: RoofPreset = 'capanna';
    const width = 14;
    const depth = 10;

    const baseProject = {
      preset: defaultPreset,
      width,
      depth,
      eaveHeight: 6.2,
      pitchDeg: 20,
      ridgeDirection: 'x' as const,
      polygon: buildPresetPolygon(defaultPreset, width, depth),
      accessPoint: { x: -5.2, z: 3.4 },
      lifelines: [
        {
          id: generateId('ll'),
          name: 'LV-01 Linea Colmo',
          series: 'PATROL' as const,
          supportCode: recommendTowerCode(defaultInsulation),
          absorberMode: 'double' as const,
          maxUsers: 2,
          maxSpanMeters: 15,
          points: [
            { x: -5.8, z: 0 },
            { x: 5.8, z: 0 },
          ],
        },
      ],
      anchors: [
        {
          id: generateId('anc'),
          label: 'A-01',
          productCode: 'HOOKEVO',
          x: -5.2,
          z: 2.5,
          purpose: 'Accesso' as const,
        },
      ],
      notes: '',
    };

    const newJob: Job = {
      id: '',
      code,
      clientId: defaultClientId,
      title: '',
      siteAddress: '',
      siteCity: '',
      status: 'Sopralluogo',
      substrate: defaultSubstrate,
      insulationThicknessMm: defaultInsulation,
      roofCover: 'Tegole / Coppi',
      dueDate: today,
      nextInspectionDate: nextYear,
      createdAt: today,
      roofProject: baseProject,
      quote: {
        quoteNumber: `PRV-2026-0${nextNum + 35}`,
        date: today,
        validUntil: nextYear,
        status: 'Bozza',
        discountPct: 0,
        vatPct: 10,
        items: [],
        notes: 'Computo generato automaticamente dal modello di copertura.',
      },
      documents: {
        quoteIssued: false,
        etcIssued: false,
        correctInstallationIssued: false,
        maintenanceRegistryActive: false,
        installerCompany: settings.companyName,
        installerLead: settings.defaultInstaller,
        designerName: settings.defaultDesigner,
        designerQualification: settings.defaultQualification,
        installationDate: '',
        tighteningTorqueNm: 35,
        pullTestKn: 6.0,
        rescueProcedureNotes:
          'Accesso sicuro tramite punto di ancoraggio A-01. Recupero assistito mediante dispositivi di soccorso dedicati.',
      },
      inspections: [],
      attachments: [],
    };
    newJob.quote.items = generateQuoteItemsFromProject(newJob, catalog);
    return newJob;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.title.trim()) return;
    setSaving(true);
    try {
      const isNew = !editing.id;
      const updatedJob: Job = {
        ...editing,
        id: editing.id || generateId('job'),
      };
      if (isNew) {
        updatedJob.quote.items = generateQuoteItemsFromProject(updatedJob, catalog);
      }
      await onSaveJob(updatedJob);
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Gestione Cantieri · Sopralluogo, Struttura Copertura e Stati Lavorazione
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Commesse e Cantieri Linea Vita
          </h1>
        </div>
        <button
          onClick={() => setEditing(createNewJob())}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nuova Commessa</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca codice commessa, cantiere, città o cliente..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-md overflow-x-auto">
          {(['Tutte', ...JOB_STATUSES] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Jobs Table */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <FolderKanban className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">
            Nessuna commessa trovata
          </h3>
          <p className="mt-1 text-sm text-[#64748B]">
            Crea una nuova commessa per configurare il tetto 2D/3D, calcolare il preventivo e generare i documenti.
          </p>
          <button
            onClick={() => setEditing(createNewJob())}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF]"
          >
            Crea Prima Commessa
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 px-4">Codice / Cantiere</th>
                  <th className="py-3 px-4">Cliente</th>
                  <th className="py-3 px-4">Dati Tecnici Copertura</th>
                  <th className="py-3 px-4 text-right">Preventivo</th>
                  <th className="py-3 px-4">Stato</th>
                  <th className="py-3 px-4 text-right">Moduli Operativi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filtered.map((job) => {
                  const client = clients.find((c) => c.id === job.clientId);
                  const area = computeRoofSlopeAreaM2(job.roofProject);
                  const totals = computeQuoteTotals(job.quote);
                  const isActive = job.id === activeJobId;

                  return (
                    <tr
                      key={job.id}
                      className={`transition-colors ${
                        isActive ? 'bg-[#EFF6FF]/40' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-[#1D4ED8]">
                            {job.code}
                          </span>
                          <span className="font-semibold text-[#0F172A]">{job.title}</span>
                        </div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          {job.siteAddress}, {job.siteCity} · Scad. {formatDateIT(job.dueDate)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#334155]">
                        {client ? client.name : '—'}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#334155]">
                        <div>
                          {job.substrate} · Isolante{' '}
                          <span className="font-mono tabular-nums">{job.insulationThicknessMm} mm</span>
                        </div>
                        <div className="text-[#64748B]">
                          {job.roofCover} · {area.toFixed(1)} m² · {job.roofProject.lifelines.length} linee
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                        {formatCurrency(totals.taxable)}
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-semibold ${getStatusTextClass(job.status)}`}>
                        {job.status}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => onOpenJobWorkspace(job.id, 'designer')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                            title="Apri Progettazione 2D/3D"
                          >
                            <Compass className="w-3.5 h-3.5" />
                            <span>2D/3D</span>
                          </button>
                          <button
                            onClick={() => onOpenJobWorkspace(job.id, 'quote')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                            title="Apri Preventivo"
                          >
                            <FileSpreadsheet className="w-3.5 h-3.5" />
                            <span>Preventivo</span>
                          </button>
                          <button
                            onClick={() => onOpenJobWorkspace(job.id, 'documents')}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                            title="Apri Documenti Cantiere"
                          >
                            <FileText className="w-3.5 h-3.5" />
                            <span>Doc</span>
                          </button>
                          <button
                            onClick={() => setEditing(JSON.parse(JSON.stringify(job)) as Job)}
                            className="p-1.5 text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded transition-colors"
                            title="Modifica dati commessa"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => onDeleteJob(job.id)}
                            className="p-1.5 text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded transition-colors"
                            title="Elimina commessa"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Job Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#CBD5E1] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                {editing.id ? `Modifica Commessa ${editing.code}` : 'Nuova Commessa di Cantiere'}
              </h2>
              <button
                onClick={() => setEditing(null)}
                className="p-1.5 text-[#64748B] hover:text-[#0F172A] rounded"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Codice Commessa
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Titolo Cantiere *
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.title}
                    onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                    placeholder="Es. Residenza Rossi — Linea Vita Colmo"
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Cliente Associato
                  </label>
                  <select
                    value={editing.clientId}
                    onChange={(e) => setEditing({ ...editing, clientId: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="">Seleziona cliente...</option>
                    {clients.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Stato Avanzamento
                  </label>
                  <select
                    value={editing.status}
                    onChange={(e) =>
                      setEditing({ ...editing, status: e.target.value as JobStatus })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    {JOB_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Indirizzo Cantiere
                  </label>
                  <input
                    type="text"
                    value={editing.siteAddress}
                    onChange={(e) => setEditing({ ...editing, siteAddress: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Comune / Provincia
                  </label>
                  <input
                    type="text"
                    value={editing.siteCity}
                    onChange={(e) => setEditing({ ...editing, siteCity: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Sottostruttura Portante
                  </label>
                  <select
                    value={editing.substrate}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        substrate: e.target.value as SubstrateType,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="Legno">Legno</option>
                    <option value="Calcestruzzo">Calcestruzzo</option>
                    <option value="Acciaio">Acciaio</option>
                    <option value="Lamiera Grecata">Lamiera Grecata</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Manto di Copertura
                  </label>
                  <select
                    value={editing.roofCover}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        roofCover: e.target.value as RoofCoverType,
                      })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="Tegole / Coppi">Tegole / Coppi</option>
                    <option value="Lamiera Grecata">Lamiera Grecata</option>
                    <option value="Pannello Sandwich">Pannello Sandwich</option>
                    <option value="Guaina Bituminosa">Guaina Bituminosa</option>
                    <option value="Aggraffata">Aggraffata</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Spessore Isolante (mm)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={400}
                    value={editing.insulationThicknessMm}
                    onChange={(e) =>
                      setEditing({
                        ...editing,
                        insulationThicknessMm: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Data Consegna / Fine Posa Prevista
                  </label>
                  <input
                    type="date"
                    value={editing.dueDate}
                    onChange={(e) => setEditing({ ...editing, dueDate: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Scadenza Prossima Ispezione Periodica
                  </label>
                  <input
                    type="date"
                    value={editing.nextInspectionDate}
                    onChange={(e) =>
                      setEditing({ ...editing, nextInspectionDate: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E2E8F0]">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 text-xs font-semibold text-[#475569] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC]"
                >
                  Annulla
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] disabled:opacity-60"
                >
                  {saving ? 'Salvataggio...' : 'Salva Commessa'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
