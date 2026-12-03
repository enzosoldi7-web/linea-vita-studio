import React from 'react';
import {
  ArrowUpRight,
  Compass,
  FileCheck2,
  FolderKanban,
  ShieldAlert,
  Users,
} from 'lucide-react';
import type { Client, Job } from '../types';
import { analyzeLifelineRun, computeRoofSlopeAreaM2 } from '../utils/roofGeometry';
import { computeQuoteTotals, formatCurrency, formatDateIT, getStatusTextClass } from '../utils/formatters';

interface DashboardViewProps {
  clients: Client[];
  jobs: Job[];
  onSelectJob: (jobId: string, targetTab?: 'designer' | 'quote' | 'documents') => void;
  onNavigate: (tab: 'jobs' | 'clients' | 'catalog') => void;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  clients,
  jobs,
  onSelectJob,
  onNavigate,
}) => {
  const totalQuotesValue = jobs.reduce(
    (sum, j) => sum + computeQuoteTotals(j.quote).taxable,
    0
  );
  const certifiedCount = jobs.filter((j) => j.status === 'Collaudato').length;
  const pendingDocsCount = jobs.filter(
    (j) => !j.documents.etcIssued || !j.documents.correctInstallationIssued
  ).length;
  const totalLifelineMeters = jobs.reduce((sum, j) => {
    const m = j.roofProject.lifelines.reduce(
      (acc, l) => acc + analyzeLifelineRun(l, j.roofProject).totalLengthM,
      0
    );
    return sum + m;
  }, 0);

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col gap-2 border-b border-[#E2E8F0] pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Quadro Operativo Impianti Anticaduta · EN 795 / UNI 11578
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A] md:text-3xl">
            Panoramica Cantieri e Progettazione
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => onNavigate('catalog')}
            className="px-4 py-2 text-xs font-semibold text-[#334155] bg-white border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] transition-colors whitespace-nowrap shrink-0"
          >
            Consulta Catalogo Rothoblaas
          </button>
          <button
            onClick={() => onNavigate('jobs')}
            className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
          >
            Gestisci Commesse
          </button>
        </div>
      </div>

      {/* KPI Strip — Single-level flat containers with hairline borders */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Commesse Attive</span>
            <FolderKanban className="w-4 h-4 text-[#1D4ED8]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {jobs.length}
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            {clients.length} clienti in anagrafica · {certifiedCount} impianti collaudati
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Portafoglio Preventivi (Imponibile)</span>
            <ArrowUpRight className="w-4 h-4 text-[#16A34A]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {formatCurrency(totalQuotesValue)}
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            Calcolato da distinta materiali Rothoblaas e posa
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Estensione Linee Vita Progettate</span>
            <Compass className="w-4 h-4 text-[#EA580C]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {totalLifelineMeters.toFixed(1)} m
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            Fune Ø8 AISI 316 su sistemi PATROL / TOWER / SHIELD
          </p>
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5">
          <div className="flex items-center justify-between text-xs font-medium text-[#64748B]">
            <span>Fascicoli da Completare</span>
            <FileCheck2 className="w-4 h-4 text-[#D97706]" />
          </div>
          <div className="mt-3 font-mono text-3xl font-semibold text-[#0F172A] tabular-nums">
            {pendingDocsCount}
          </div>
          <p className="mt-1.5 text-xs text-[#64748B]">
            In attesa di collaudo o Dichiarazione Corretta Posa
          </p>
        </div>
      </div>

      {/* Main Split: Active Jobs Table + Upcoming Inspections */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="xl:col-span-2 bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-[#E2E8F0]">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Cantieri Recenti e Accesso Rapido Studio 2D/3D
              </h2>
              <p className="text-xs text-[#64748B]">
                Seleziona una commessa per aprire il configuratore falde, il preventivo o i documenti.
              </p>
            </div>
            <button
              onClick={() => onNavigate('jobs')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline whitespace-nowrap shrink-0"
            >
              Vedi tutte
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 px-4">Commessa / Cantiere</th>
                  <th className="py-3 px-4">Copertura</th>
                  <th className="py-3 px-4 text-right">Superficie</th>
                  <th className="py-3 px-4 text-right">Imponibile</th>
                  <th className="py-3 px-4">Stato</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {jobs.map((job) => {
                  const client = clients.find((c) => c.id === job.clientId);
                  const area = computeRoofSlopeAreaM2(job.roofProject);
                  const totals = computeQuoteTotals(job.quote);
                  return (
                    <tr key={job.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-medium text-[#0F172A]">{job.title}</div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          <span className="font-mono">{job.code}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{client ? client.name : 'Cliente non associato'}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#334155]">
                        <div>{job.substrate}</div>
                        <div className="text-[#64748B]">{job.roofCover}</div>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs text-[#0F172A] tabular-nums">
                        {area.toFixed(1)} m²
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-[#0F172A] tabular-nums">
                        {formatCurrency(totals.taxable)}
                      </td>
                      <td className={`py-3.5 px-4 text-xs font-semibold ${getStatusTextClass(job.status)}`}>
                        {job.status}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => onSelectJob(job.id, 'designer')}
                            className="px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
                          >
                            2D / 3D
                          </button>
                          <button
                            onClick={() => onSelectJob(job.id, 'quote')}
                            className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                          >
                            Preventivo
                          </button>
                          <button
                            onClick={() => onSelectJob(job.id, 'documents')}
                            className="px-2.5 py-1 text-xs font-medium text-[#334155] bg-[#F1F5F9] rounded hover:bg-[#E2E8F0] transition-colors whitespace-nowrap"
                          >
                            Documenti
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

        {/* Right Column: Safety Checks & Inspections Schedule */}
        <div className="bg-white border border-[#E2E8F0] rounded-lg flex flex-col">
          <div className="px-5 py-4 border-b border-[#E2E8F0] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Verifiche Tirante d’Aria e Scadenze
              </h2>
              <p className="text-xs text-[#64748B]">
                Controllo rapido conformità geometrica e revisioni annuali
              </p>
            </div>
            <ShieldAlert className="w-4 h-4 text-[#EA580C]" />
          </div>

          <div className="divide-y divide-[#E2E8F0] flex-1">
            {jobs.map((job) => {
              const analyses = job.roofProject.lifelines.map((l) =>
                analyzeLifelineRun(l, job.roofProject)
              );
              const allClearanceOk =
                analyses.length === 0 || analyses.every((a) => a.clearanceOk && !a.overSpanWarning);

              return (
                <div key={job.id} className="p-4 flex flex-col gap-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-mono text-[#64748B]">{job.code}</div>
                      <div className="text-sm font-medium text-[#0F172A]">{job.title}</div>
                    </div>
                    <span
                      className={`text-xs font-semibold whitespace-nowrap ${
                        allClearanceOk ? 'text-[#16A34A]' : 'text-[#DC2626]'
                      }`}
                    >
                      {allClearanceOk ? 'Verifica OK' : 'Verifica Richiesta'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-xs text-[#64748B]">
                    <span>
                      Gronda: <span className="font-mono tabular-nums text-[#0F172A]">{job.roofProject.eaveHeight.toFixed(1)} m</span>
                    </span>
                    <span>
                      Prossima ispezione: <span className="font-mono tabular-nums text-[#0F172A]">{formatDateIT(job.nextInspectionDate)}</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="p-4 border-t border-[#E2E8F0] bg-[#F8FAFC] flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs text-[#475569]">
              <Users className="w-4 h-4 text-[#64748B]" />
              <span>{clients.length} clienti attivi</span>
            </div>
            <button
              onClick={() => onNavigate('clients')}
              className="text-xs font-medium text-[#1D4ED8] hover:underline"
            >
              Apri Anagrafica
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
