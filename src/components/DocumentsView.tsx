import React, { useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Download,
  FileCheck2,
  FileSpreadsheet,
  FolderArchive,
  Paperclip,
  Plus,
  Printer,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  Client,
  CompanySettings,
  InspectionRecord,
  Job,
  SiteAttachment,
} from '../types';
import {
  analyzeLifelineRun,
  computeRoofSlopeAreaM2,
} from '../utils/roofGeometry';
import { computeQuoteTotals, formatCurrency, formatDateIT, generateId } from '../utils/formatters';
import { RoofCanvas2D } from './RoofCanvas2D';

export type DocTab =
  | 'quote'
  | 'etc'
  | 'correct_pose'
  | 'maintenance'
  | 'attachments';

interface DocumentsViewProps {
  job: Job;
  client: Client | undefined;
  settings: CompanySettings;
  initialDocTab?: DocTab;
  onUpdateJob: (next: Job) => Promise<void>;
}

export const DocumentsView: React.FC<DocumentsViewProps> = ({
  job,
  client,
  settings,
  initialDocTab = 'etc',
  onUpdateJob,
}) => {
  const [activeDoc, setActiveDoc] = useState<DocTab>(initialDocTab);
  const [attCategory, setAttCategory] =
    useState<SiteAttachment['category']>('Foto Sopralluogo');
  const [newInspection, setNewInspection] = useState<Omit<InspectionRecord, 'id'>>({
    date: new Date().toISOString().slice(0, 10),
    inspector: job.documents.designerName || settings.defaultDesigner,
    type: 'Ispezione Periodica Annuale',
    outcome: 'Conforme',
    cableTensionOk: true,
    fastenersTorqueOk: true,
    absorberIntactOk: true,
    signagePresentOk: true,
    notes: '',
  });

  const totals = computeQuoteTotals(job.quote);
  const slopeArea = computeRoofSlopeAreaM2(job.roofProject);
  const lifelineAnalyses = job.roofProject.lifelines.map((run) => ({
    run,
    analysis: analyzeLifelineRun(run, job.roofProject),
  }));

  const updateDocs = (patch: Partial<typeof job.documents>) => {
    void onUpdateJob({
      ...job,
      documents: { ...job.documents, ...patch },
    });
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeKb = Math.round(file.size / 1024);
    const sizeLabel = sizeKb > 1024 ? `${(sizeKb / 1024).toFixed(1)} MB` : `${sizeKb} KB`;

    const saveAttachment = (dataUrl?: string) => {
      const nextAtt: SiteAttachment = {
        id: generateId('att'),
        name: file.name,
        category: attCategory,
        uploadedAt: new Date().toISOString().slice(0, 10),
        sizeLabel,
        dataUrl,
      };
      void onUpdateJob({
        ...job,
        attachments: [nextAtt, ...job.attachments],
      });
    };

    if (file.size <= 3_500_000) {
      const reader = new FileReader();
      reader.onload = () => saveAttachment(typeof reader.result === 'string' ? reader.result : undefined);
      reader.readAsDataURL(file);
    } else {
      saveAttachment(undefined);
    }
    e.target.value = '';
  };

  const handleAddInspection = (e: React.FormEvent) => {
    e.preventDefault();
    const record: InspectionRecord = {
      ...newInspection,
      id: generateId('insp'),
    };
    const nextYear = `${Number(record.date.slice(0, 4)) + 1}${record.date.slice(4)}`;
    void onUpdateJob({
      ...job,
      nextInspectionDate: nextYear,
      documents: {
        ...job.documents,
        maintenanceRegistryActive: true,
      },
      inspections: [record, ...job.inspections],
    });
    setNewInspection({ ...newInspection, notes: '' });
  };

  const docTabs: Array<{
    id: DocTab;
    label: string;
    issued?: boolean;
    icon: React.FC<{ className?: string }>;
  }> = [
    {
      id: 'quote',
      label: 'Preventivo e Computo',
      issued: job.documents.quoteIssued,
      icon: FileSpreadsheet,
    },
    {
      id: 'etc',
      label: 'Relazione ed ETC Copertura',
      issued: job.documents.etcIssued,
      icon: FileCheck2,
    },
    {
      id: 'correct_pose',
      label: 'Dichiarazione Corretta Posa',
      issued: job.documents.correctInstallationIssued,
      icon: ClipboardCheck,
    },
    {
      id: 'maintenance',
      label: 'Registro Manutenzioni',
      issued: job.documents.maintenanceRegistryActive,
      icon: CheckCircle2,
    },
    {
      id: 'attachments',
      label: `Allegati Cantiere (${job.attachments.length})`,
      icon: FolderArchive,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Screen-Only Toolbar & Document Navigation */}
      <div className="no-print space-y-5">
        <div className="flex flex-col gap-3 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs font-medium text-[#64748B]">
              Fascicolo Tecnico di Cantiere · <span className="font-mono">{job.code}</span> · {job.title}
            </p>
            <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
              Gestione Documentale ed Emissione Stampe
            </h1>
          </div>

          {activeDoc !== 'attachments' && (
            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-4 h-4" />
              <span>Stampa / Esporta PDF A4</span>
            </button>
          )}
        </div>

        {/* Document Switcher & Emission Status */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {docTabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeDoc === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveDoc(tab.id)}
                className={`text-left p-3.5 rounded-lg border transition-colors flex flex-col justify-between gap-2 ${
                  isActive
                    ? 'bg-white border-[#1D4ED8] ring-1 ring-[#1D4ED8]'
                    : 'bg-white border-[#E2E8F0] hover:border-[#CBD5E1]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Icon
                    className={`w-4 h-4 ${isActive ? 'text-[#1D4ED8]' : 'text-[#64748B]'}`}
                  />
                  {tab.issued !== undefined && (
                    <span
                      className={`text-[11px] font-semibold ${
                        tab.issued ? 'text-[#16A34A]' : 'text-[#D97706]'
                      }`}
                    >
                      {tab.issued ? 'Emesso' : 'Bozza'}
                    </span>
                  )}
                </div>
                <div className="text-xs font-semibold text-[#0F172A]">{tab.label}</div>
              </button>
            );
          })}
        </div>

        {/* Technical Sign-Off Metadata Controls */}
        {activeDoc !== 'attachments' && (
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F1F5F9] pb-3">
              <span className="text-xs font-semibold text-[#0F172A]">
                Dati Tecnici & Stati Emissione Fascicolo
              </span>
              <div className="flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={job.documents.quoteIssued}
                    onChange={(e) => updateDocs({ quoteIssued: e.target.checked })}
                    className="accent-[#16A34A]"
                  />
                  <span>Preventivo Emesso</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={job.documents.etcIssued}
                    onChange={(e) => updateDocs({ etcIssued: e.target.checked })}
                    className="accent-[#16A34A]"
                  />
                  <span>ETC Emesso</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={job.documents.correctInstallationIssued}
                    onChange={(e) =>
                      updateDocs({ correctInstallationIssued: e.target.checked })
                    }
                    className="accent-[#16A34A]"
                  />
                  <span>Corretta Posa Firmata</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={job.documents.maintenanceRegistryActive}
                    onChange={(e) =>
                      updateDocs({ maintenanceRegistryActive: e.target.checked })
                    }
                    className="accent-[#16A34A]"
                  />
                  <span>Registro Attivo</span>
                </label>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Tecnico Progettista
                </label>
                <input
                  type="text"
                  value={job.documents.designerName}
                  onChange={(e) => updateDocs({ designerName: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Iscrizione Albo / Ordine
                </label>
                <input
                  type="text"
                  value={job.documents.designerQualification}
                  onChange={(e) => updateDocs({ designerQualification: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Caposquadra Installatore
                </label>
                <input
                  type="text"
                  value={job.documents.installerLead}
                  onChange={(e) => updateDocs({ installerLead: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Coppia Serraggio (Nm)
                </label>
                <input
                  type="number"
                  value={job.documents.tighteningTorqueNm}
                  onChange={(e) =>
                    updateDocs({ tighteningTorqueNm: Number(e.target.value) || 0 })
                  }
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Data Ultima Posa
                </label>
                <input
                  type="date"
                  value={job.documents.installationDate}
                  onChange={(e) => updateDocs({ installationDate: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded"
                />
              </div>
            </div>

            {activeDoc === 'etc' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                  Procedura di Accesso e Soccorso (ETC)
                </label>
                <textarea
                  rows={2}
                  value={job.documents.rescueProcedureNotes}
                  onChange={(e) => updateDocs({ rescueProcedureNotes: e.target.value })}
                  className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded"
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* TAB 5: Site Attachments Manager */}
      {activeDoc === 'attachments' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[#0F172A]">
                Archivio Documentale Cantiere
              </h2>
              <p className="text-xs text-[#64748B]">
                Carica fotografie del sopralluogo, planimetrie strutturali o certificazioni bulloneria nel fascicolo locale della commessa.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={attCategory}
                onChange={(e) =>
                  setAttCategory(e.target.value as SiteAttachment['category'])
                }
                className="px-3 py-2 text-xs border border-[#CBD5E1] rounded-md bg-white"
              >
                <option value="Foto Sopralluogo">Foto Sopralluogo</option>
                <option value="Planimetria / Rilievo">Planimetria / Rilievo</option>
                <option value="Certificato Materiali">Certificato Materiali</option>
                <option value="Altro">Altro</option>
              </select>
              <label className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] cursor-pointer whitespace-nowrap">
                <Upload className="w-3.5 h-3.5" />
                <span>Carica File</span>
                <input
                  type="file"
                  className="hidden"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          </div>

          {job.attachments.length === 0 ? (
            <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
              <Paperclip className="w-8 h-8 text-[#94A3B8] mx-auto" />
              <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">
                Nessun allegato caricato
              </h3>
              <p className="mt-1 text-xs text-[#64748B]">
                Allega foto del manto di copertura, tavole CAD o certificati di prova per completare il fascicolo.
              </p>
            </div>
          ) : (
            <div className="bg-white border border-[#E2E8F0] rounded-lg divide-y divide-[#E2E8F0]">
              {job.attachments.map((att) => (
                <div
                  key={att.id}
                  className="p-4 flex items-center justify-between gap-4 hover:bg-[#F8FAFC]"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <Paperclip className="w-4 h-4 text-[#1D4ED8] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#0F172A] truncate">
                        {att.name}
                      </div>
                      <div className="text-xs text-[#64748B]">
                        {att.category} · {att.sizeLabel} · Caricato il {formatDateIT(att.uploadedAt)}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {att.dataUrl && (
                      <a
                        href={att.dataUrl}
                        download={att.name}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#1D4ED8] bg-[#EFF6FF] rounded hover:bg-[#DBEAFE]"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Scarica</span>
                      </a>
                    )}
                    <button
                      onClick={() =>
                        void onUpdateJob({
                          ...job,
                          attachments: job.attachments.filter((a) => a.id !== att.id),
                        })
                      }
                      className="p-1.5 text-[#64748B] hover:text-[#DC2626]"
                      title="Elimina allegato"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4 Screen Form: Add New Maintenance Inspection */}
      {activeDoc === 'maintenance' && (
        <form
          onSubmit={handleAddInspection}
          className="no-print bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-semibold text-[#0F172A]">
              Registra Nuova Verifica / Ispezione Periodica
            </h3>
            <span className="text-xs text-[#64748B]">
              Prossima scadenza programmata:{' '}
              <span className="font-mono font-semibold text-[#0F172A]">
                {formatDateIT(job.nextInspectionDate)}
              </span>
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Data Verifica
              </label>
              <input
                required
                type="date"
                value={newInspection.date}
                onChange={(e) =>
                  setNewInspection({ ...newInspection, date: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs font-mono border border-[#CBD5E1] rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Tecnico Verificatore
              </label>
              <input
                required
                type="text"
                value={newInspection.inspector}
                onChange={(e) =>
                  setNewInspection({ ...newInspection, inspector: e.target.value })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Tipo Intervento
              </label>
              <select
                value={newInspection.type}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    type: e.target.value as InspectionRecord['type'],
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
              >
                <option value="Collaudo Iniziale">Collaudo Iniziale</option>
                <option value="Ispezione Periodica Annuale">
                  Ispezione Periodica Annuale
                </option>
                <option value="Verifica Straordinaria Post-Caduta">
                  Verifica Straordinaria Post-Caduta
                </option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569] mb-1">
                Esito Controllo
              </label>
              <select
                value={newInspection.outcome}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    outcome: e.target.value as InspectionRecord['outcome'],
                  })
                }
                className="w-full px-2.5 py-1.5 text-xs border border-[#CBD5E1] rounded bg-white"
              >
                <option value="Conforme">Conforme</option>
                <option value="Conforme con Prescrizioni">
                  Conforme con Prescrizioni
                </option>
                <option value="Non Conforme">Non Conforme</option>
              </select>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs text-[#334155]">
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newInspection.cableTensionOk}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    cableTensionOk: e.target.checked,
                  })
                }
                className="accent-[#16A34A]"
              />
              <span>Tensionamento fune OK</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newInspection.fastenersTorqueOk}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    fastenersTorqueOk: e.target.checked,
                  })
                }
                className="accent-[#16A34A]"
              />
              <span>Serraggio bulloneria OK</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newInspection.absorberIntactOk}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    absorberIntactOk: e.target.checked,
                  })
                }
                className="accent-[#16A34A]"
              />
              <span>Assorbitore SPEAREVO integro</span>
            </label>
            <label className="inline-flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={newInspection.signagePresentOk}
                onChange={(e) =>
                  setNewInspection({
                    ...newInspection,
                    signagePresentOk: e.target.checked,
                  })
                }
                className="accent-[#16A34A]"
              />
              <span>Cartello UNI 11578 leggibile</span>
            </label>
          </div>

          <div className="flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={newInspection.notes}
              onChange={(e) =>
                setNewInspection({ ...newInspection, notes: e.target.value })
              }
              placeholder="Note tecniche dell'ispezione (es. verifica guarnizioni EPDM, testimone di tensione)..."
              className="flex-1 px-3 py-1.5 text-xs border border-[#CBD5E1] rounded"
            />
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] rounded-md hover:bg-[#15803D] whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Registra nel Registro</span>
            </button>
          </div>
        </form>
      )}

      {/* PRINTABLE A4 DOCUMENT SHEET */}
      {activeDoc !== 'attachments' && (
        <div className="print-only-sheet bg-white border border-[#CBD5E1] rounded-lg p-8 md:p-10 max-w-[920px] mx-auto space-y-6 text-[#0F172A]">
          {/* Shared A4 Letterhead */}
          <div className="flex flex-col gap-4 border-b-2 border-[#0F172A] pb-5 sm:flex-row sm:justify-between">
            <div>
              <div className="font-display text-lg font-bold text-[#0F172A]">
                {settings.companyName}
              </div>
              <div className="text-xs text-[#475569] mt-0.5">{settings.address}</div>
              <div className="text-xs text-[#475569]">
                P.IVA {settings.vatNumber} · Tel. {settings.phone} · {settings.email}
              </div>
            </div>
            <div className="sm:text-right">
              <div className="text-[11px] font-semibold text-[#1D4ED8] uppercase tracking-wider">
                {activeDoc === 'quote' && 'Offerta Economica & Computo'}
                {activeDoc === 'etc' && 'Elaborato Tecnico Copertura (ETC)'}
                {activeDoc === 'correct_pose' && 'Dichiarazione Corretta Posa'}
                {activeDoc === 'maintenance' && 'Registro Ispezioni Periodiche'}
              </div>
              <div className="font-mono text-sm font-bold mt-1">
                Commessa {job.code}
              </div>
              <div className="text-xs text-[#475569] font-mono">
                Data: {formatDateIT(new Date().toISOString().slice(0, 10))}
              </div>
            </div>
          </div>

          {/* Client & Site Box */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 border border-[#CBD5E1] rounded p-4 bg-[#F8FAFC] text-xs">
            <div>
              <div className="font-semibold text-[#475569] mb-1">Committente</div>
              <div className="font-semibold text-sm text-[#0F172A]">
                {client ? client.name : '—'}
              </div>
              {client && (
                <>
                  <div>
                    {client.address}, {client.city}
                  </div>
                  <div className="font-mono mt-0.5">
                    {client.vatNumber
                      ? `P.IVA ${client.vatNumber}`
                      : `CF ${client.taxCode}`}
                    {client.sdiCode ? ` · SDI ${client.sdiCode}` : ''}
                  </div>
                </>
              )}
            </div>
            <div>
              <div className="font-semibold text-[#475569] mb-1">
                Oggetto & Dati Cantiere
              </div>
              <div className="font-semibold text-sm text-[#0F172A]">{job.title}</div>
              <div>
                {job.siteAddress}, {job.siteCity}
              </div>
              <div className="mt-0.5">
                Struttura: <span className="font-medium">{job.substrate}</span> · Manto:{' '}
                <span className="font-medium">{job.roofCover}</span> · Isolante:{' '}
                <span className="font-mono">{job.insulationThicknessMm} mm</span>
              </div>
            </div>
          </div>

          {/* DOCUMENT 1: PREVENTIVO & COMPUTO ROTHOBLAAS */}
          {activeDoc === 'quote' && (
            <div className="space-y-5">
              <div className="flex items-center justify-between text-xs border-b border-[#E2E8F0] pb-2">
                <span>
                  Preventivo N.{' '}
                  <strong className="font-mono">{job.quote.quoteNumber}</strong> del{' '}
                  <strong className="font-mono">{formatDateIT(job.quote.date)}</strong>
                </span>
                <span>
                  Validità offerta fino al{' '}
                  <strong className="font-mono">
                    {formatDateIT(job.quote.validUntil)}
                  </strong>
                </span>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-[#0F172A] bg-[#F1F5F9]">
                    <th className="py-2 px-2.5">Codice</th>
                    <th className="py-2 px-2.5">Descrizione Componente / Prestazione</th>
                    <th className="py-2 px-2.5 text-center">U.M.</th>
                    <th className="py-2 px-2.5 text-right">Q.tà</th>
                    <th className="py-2 px-2.5 text-right">Unitario</th>
                    <th className="py-2 px-2.5 text-right">Totale</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {job.quote.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 px-2.5 font-mono font-semibold">{item.code}</td>
                      <td className="py-2 px-2.5">{item.description}</td>
                      <td className="py-2 px-2.5 text-center font-mono">{item.unit}</td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {item.quantity}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-2 px-2.5 text-right font-mono font-semibold tabular-nums">
                        {formatCurrency(item.quantity * item.unitPrice)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="flex flex-col sm:flex-row justify-between gap-4 pt-3 border-t border-[#CBD5E1] print-break-inside-avoid">
                <div className="text-xs text-[#475569] max-w-md">
                  <div className="font-semibold text-[#0F172A] mb-1">
                    Note & Condizioni
                  </div>
                  <p>{job.quote.notes}</p>
                </div>
                <div className="w-full sm:w-64 space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span>Subtotale</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(totals.subtotal)}
                    </span>
                  </div>
                  {totals.discountAmount > 0 && (
                    <div className="flex justify-between text-[#16A34A]">
                      <span>Sconto ({job.quote.discountPct}%)</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(totals.discountAmount)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between font-semibold border-t border-[#E2E8F0] pt-1">
                    <span>Imponibile</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(totals.taxable)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>IVA {job.quote.vatPct}%</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(totals.vatAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between text-sm font-bold border-t border-[#0F172A] pt-1.5">
                    <span>TOTALE OFFERTA</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(totals.total)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT 2: RELAZIONE DI CALCOLO & ELABORATO TECNICO COPERTURA (ETC) */}
          {activeDoc === 'etc' && (
            <div className="space-y-5 text-xs">
              <div>
                <h2 className="font-display text-sm font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-1 mb-2">
                  1. Riferimenti Normativi e Caratteristiche Geometriche
                </h2>
                <p className="text-[#334155] leading-relaxed">
                  Il presente Elaborato Tecnico della Copertura (ETC) è redatto ai sensi del D.Lgs. 81/2008 (Art. 115) e delle norme tecniche <strong>UNI EN 795:2012</strong>, <strong>UNI 11578:2015</strong> e <strong>CEN/TS 16415</strong> per sistemi di ancoraggio permanenti a marca <strong>Rothoblaas</strong>.
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-3 p-3 bg-[#F8FAFC] border border-[#E2E8F0] rounded">
                  <div>
                    <div className="text-[#64748B]">Tipologia Tetto</div>
                    <div className="font-semibold capitalize">{job.roofProject.preset}</div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Superficie Falde</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {slopeArea.toFixed(1)} m²
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Altezza Gronda</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {job.roofProject.eaveHeight.toFixed(2)} m
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B]">Pendenza Falda</div>
                    <div className="font-mono font-semibold tabular-nums">
                      {job.roofProject.pitchDeg}°
                    </div>
                  </div>
                </div>
              </div>

              <div className="print-break-inside-avoid">
                <h2 className="font-display text-sm font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-1 mb-2">
                  2. Planimetria Dispositivi Installati e Punti di Accesso
                </h2>
                <div className="border border-[#CBD5E1] rounded p-2 bg-white h-64">
                  <RoofCanvas2D project={job.roofProject} readOnly />
                </div>
                <div className="mt-2 flex flex-wrap gap-4 text-[11px] text-[#475569]">
                  <span>■ Linea Arancio: Linea Vita Orizzontale Tipo C (PATROL)</span>
                  <span>● Punti Blu: Ancoraggi Singoli Tipo A (AOS01 / HOOK EVO / LOOP)</span>
                  <span>■ Verde: Punto di Sbarco / Accesso</span>
                </div>
              </div>

              <div className="print-break-inside-avoid">
                <h2 className="font-display text-sm font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-1 mb-2">
                  3. Verifica Calcolo Campate, Carichi e Tirante d’Aria
                </h2>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#0F172A] bg-[#F1F5F9]">
                      <th className="py-2 px-2">Linea</th>
                      <th className="py-2 px-2">Supporto</th>
                      <th className="py-2 px-2 text-right">Sviluppo</th>
                      <th className="py-2 px-2 text-right">Campata Max</th>
                      <th className="py-2 px-2 text-right">Freccia Fune</th>
                      <th className="py-2 px-2 text-right">Tirante Req.</th>
                      <th className="py-2 px-2 text-right">Carico Term.</th>
                      <th className="py-2 px-2 text-right">Esito</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {lifelineAnalyses.map(({ run, analysis }) => (
                      <tr key={run.id}>
                        <td className="py-2 px-2 font-medium">{run.name}</td>
                        <td className="py-2 px-2 font-mono">{run.supportCode}</td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {analysis.totalLengthM.toFixed(2)} m
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {analysis.maxSegmentLengthM.toFixed(2)} m
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {analysis.estimatedDeflectionM.toFixed(2)} m
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {analysis.requiredClearanceM.toFixed(2)} m
                        </td>
                        <td className="py-2 px-2 text-right font-mono tabular-nums">
                          {analysis.estimatedTerminalLoadKn} kN
                        </td>
                        <td
                          className={`py-2 px-2 text-right font-semibold ${
                            analysis.clearanceOk && !analysis.overSpanWarning
                              ? 'text-[#16A34A]'
                              : 'text-[#DC2626]'
                          }`}
                        >
                          {analysis.clearanceOk && !analysis.overSpanWarning
                            ? 'CONFORME'
                            : 'VERIFICARE'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="print-break-inside-avoid">
                <h2 className="font-display text-sm font-bold text-[#0F172A] border-b border-[#E2E8F0] pb-1 mb-2">
                  4. Modalità di Accesso, DPI Obbligatori e Procedura di Emergenza
                </h2>
                <p className="text-[#334155] leading-relaxed">
                  {job.documents.rescueProcedureNotes}
                </p>
                <div className="mt-6 grid grid-cols-2 gap-8 pt-4">
                  <div className="border-t border-[#94A3B8] pt-2">
                    <div className="font-semibold">Il Tecnico Progettista</div>
                    <div>
                      {job.documents.designerName} ({job.documents.designerQualification})
                    </div>
                  </div>
                  <div className="border-t border-[#94A3B8] pt-2">
                    <div className="font-semibold">Per Presa Visione — Il Committente</div>
                    <div>{client?.name || '________________________'}</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT 3: DICHIARAZIONE DI CORRETTA POSA IN OPERA & COLLAUDO */}
          {activeDoc === 'correct_pose' && (
            <div className="space-y-5 text-xs">
              <div className="p-4 border border-[#CBD5E1] rounded bg-[#F8FAFC] leading-relaxed text-[#334155]">
                Il sottoscritto <strong>{job.documents.installerLead}</strong>, in qualità di responsabile tecnico installatore per conto dell’impresa{' '}
                <strong>{job.documents.installerCompany}</strong>, consapevole delle responsabilità civili e penali derivanti dalla presente dichiarazione,
                <br />
                <strong className="block mt-2 text-sm text-[#0F172A]">
                  DICHIARA CHE L’IMPIANTO ANTICADUTA È STATO POSATO A REGOLA D’ARTE
                </strong>
                in conformità al progetto esecutivo (ETC), ai manuali tecnici di montaggio <strong>Rothoblaas</strong>, alle norme <strong>EN 795:2012</strong> e <strong>UNI 11578:2015</strong> e al D.Lgs. 81/2008.
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 border border-[#E2E8F0] rounded">
                <div>
                  <div className="text-[#64748B]">Data Ultimazione Posa</div>
                  <div className="font-mono font-semibold">
                    {formatDateIT(job.documents.installationDate)}
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Coppia Serraggio Applicata</div>
                  <div className="font-mono font-semibold tabular-nums">
                    {job.documents.tighteningTorqueNm} Nm
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Carico Prova Trazione</div>
                  <div className="font-mono font-semibold tabular-nums">
                    {job.documents.pullTestKn.toFixed(1)} kN (15 s)
                  </div>
                </div>
                <div>
                  <div className="text-[#64748B]">Cartello UNI 11578</div>
                  <div className="font-semibold text-[#16A34A]">Installato all’accesso</div>
                </div>
              </div>

              <div>
                <h3 className="font-display text-sm font-bold mb-2">
                  Elenco Dispositivi Rothoblaas Installati e Verificati
                </h3>
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-[#0F172A] bg-[#F1F5F9]">
                      <th className="py-2 px-2.5">Codice Articolo</th>
                      <th className="py-2 px-2.5">Descrizione Componente</th>
                      <th className="py-2 px-2.5 text-right">Quantità</th>
                      <th className="py-2 px-2.5 text-right">Controllo Serraggio</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2E8F0]">
                    {job.quote.items
                      .filter((i) => i.category !== 'Manodopera & Servizi')
                      .map((item) => (
                        <tr key={item.id}>
                          <td className="py-2 px-2.5 font-mono font-semibold">
                            {item.code}
                          </td>
                          <td className="py-2 px-2.5">{item.description}</td>
                          <td className="py-2 px-2.5 text-right font-mono tabular-nums">
                            {item.quantity} {item.unit}
                          </td>
                          <td className="py-2 px-2.5 text-right text-[#16A34A] font-semibold">
                            VERIFICATO
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              <div className="grid grid-cols-2 gap-8 pt-8 print-break-inside-avoid">
                <div className="border-t border-[#94A3B8] pt-2">
                  <div className="font-semibold">L’Installatore Abilitato (Timbro e Firma)</div>
                  <div>{job.documents.installerLead}</div>
                </div>
                <div className="border-t border-[#94A3B8] pt-2">
                  <div className="font-semibold">Il Committente / Direttore Lavori</div>
                  <div>{client?.contactName || client?.name || '________________________'}</div>
                </div>
              </div>
            </div>
          )}

          {/* DOCUMENT 4: REGISTRO MANUTENZIONI E ISPEZIONI PERIODICHE */}
          {activeDoc === 'maintenance' && (
            <div className="space-y-5 text-xs">
              <p className="text-[#334155] leading-relaxed">
                Secondo la norma <strong>UNI 11578:2015</strong> e i manuali d’uso e manutenzione <strong>Rothoblaas</strong>, l’impianto deve essere sottoposto ad ispezione periodica almeno <strong>ogni 12 mesi</strong> da parte di personale competente, oltre che a verifica straordinaria dopo ogni evento di arresto caduta o intervento strutturale sulla copertura.
              </p>

              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-[#0F172A] bg-[#F1F5F9]">
                    <th className="py-2 px-2">Data</th>
                    <th className="py-2 px-2">Tipo Verifica</th>
                    <th className="py-2 px-2">Ispettore</th>
                    <th className="py-2 px-2">Fune / Bulloni / Assorb.</th>
                    <th className="py-2 px-2">Esito</th>
                    <th className="py-2 px-2">Note</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0]">
                  {job.inspections.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-4 px-2 text-center text-[#64748B]">
                        Nessuna ispezione ancora registrata. Compila il modulo sopra per inserire il collaudo iniziale o una verifica periodica.
                      </td>
                    </tr>
                  ) : (
                    job.inspections.map((insp) => (
                      <tr key={insp.id}>
                        <td className="py-2 px-2 font-mono">{formatDateIT(insp.date)}</td>
                        <td className="py-2 px-2 font-medium">{insp.type}</td>
                        <td className="py-2 px-2">{insp.inspector}</td>
                        <td className="py-2 px-2 font-mono">
                          {insp.cableTensionOk ? 'F:OK' : 'F:KO'} ·{' '}
                          {insp.fastenersTorqueOk ? 'B:OK' : 'B:KO'} ·{' '}
                          {insp.absorberIntactOk ? 'A:OK' : 'A:KO'}
                        </td>
                        <td
                          className={`py-2 px-2 font-semibold ${
                            insp.outcome === 'Conforme'
                              ? 'text-[#16A34A]'
                              : insp.outcome === 'Non Conforme'
                              ? 'text-[#DC2626]'
                              : 'text-[#D97706]'
                          }`}
                        >
                          {insp.outcome}
                        </td>
                        <td className="py-2 px-2 text-[#475569]">{insp.notes || '—'}</td>
                      </tr>
                    ))
                  )}
                  {/* Pre-printed empty rows for future field signatures */}
                  {[1, 2].map((blank) => (
                    <tr key={`blank-${blank}`} className="h-9">
                      <td className="py-2 px-2 text-[#94A3B8]">___/___/_____</td>
                      <td className="py-2 px-2 text-[#94A3B8]">Ispezione Annuale</td>
                      <td className="py-2 px-2"></td>
                      <td className="py-2 px-2"></td>
                      <td className="py-2 px-2"></td>
                      <td className="py-2 px-2"></td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="p-3 border border-[#E2E8F0] rounded bg-[#F8FAFC] flex justify-between">
                <span>
                  Prossima scadenza ispezione obbligatoria:{' '}
                  <strong className="font-mono">
                    {formatDateIT(job.nextInspectionDate)}
                  </strong>
                </span>
                <span>Frequenza: Annuale (12 mesi)</span>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
