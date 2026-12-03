import React, { useState } from 'react';
import { Building2, Mail, Phone, Plus, Search, Trash2, Edit3, X } from 'lucide-react';
import type { Client, ClientType, Job } from '../types';
import { generateId } from '../utils/formatters';

interface ClientsViewProps {
  clients: Client[];
  jobs: Job[];
  onSaveClient: (client: Client) => Promise<void>;
  onDeleteClient: (id: string) => Promise<void>;
  onOpenJob: (jobId: string) => void;
}

const emptyClientForm = (): Client => ({
  id: '',
  name: '',
  type: 'Azienda',
  vatNumber: '',
  taxCode: '',
  address: '',
  city: '',
  pec: '',
  sdiCode: '',
  contactName: '',
  phone: '',
  email: '',
  notes: '',
  createdAt: new Date().toISOString().slice(0, 10),
});

export const ClientsView: React.FC<ClientsViewProps> = ({
  clients,
  jobs,
  onSaveClient,
  onDeleteClient,
  onOpenJob,
}) => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'Tutti' | ClientType>('Tutti');
  const [editing, setEditing] = useState<Client | null>(null);
  const [saving, setSaving] = useState(false);

  const filtered = clients.filter((c) => {
    const matchesType = typeFilter === 'Tutti' || c.type === typeFilter;
    const q = search.trim().toLowerCase();
    const matchesQuery =
      !q ||
      c.name.toLowerCase().includes(q) ||
      c.city.toLowerCase().includes(q) ||
      c.vatNumber.toLowerCase().includes(q) ||
      c.contactName.toLowerCase().includes(q);
    return matchesType && matchesQuery;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setSaving(true);
    try {
      const payload: Client = {
        ...editing,
        id: editing.id || generateId('cli'),
      };
      await onSaveClient(payload);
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
            CRM Anagrafica Committenti · Fatturazione Elettronica & Referenti
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Clienti e Committenti
          </h1>
        </div>
        <button
          onClick={() => setEditing(emptyClientForm())}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nuovo Cliente</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca ragione sociale, P.IVA, città o referente..."
            className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-md overflow-x-auto">
          {(['Tutti', 'Azienda', 'Condominio', 'Privato', 'Studio Tecnico'] as const).map(
            (t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  typeFilter === t
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-[#475569] hover:text-[#0F172A]'
                }`}
              >
                {t}
              </button>
            )
          )}
        </div>
      </div>

      {/* Clients Table */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E2E8F0] rounded-lg p-12 text-center">
          <Building2 className="w-8 h-8 text-[#94A3B8] mx-auto" />
          <h3 className="mt-3 font-display text-base font-semibold text-[#0F172A]">
            Nessun cliente trovato
          </h3>
          <p className="mt-1 text-sm text-[#64748B]">
            Modifica i filtri di ricerca oppure registra un nuovo committente in anagrafica.
          </p>
          <button
            onClick={() => setEditing(emptyClientForm())}
            className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF]"
          >
            Aggiungi Primo Cliente
          </button>
        </div>
      ) : (
        <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                  <th className="py-3 px-4">Cliente / Ragione Sociale</th>
                  <th className="py-3 px-4">Dati Fiscali</th>
                  <th className="py-3 px-4">Contatto / Referente</th>
                  <th className="py-3 px-4">Commesse</th>
                  <th className="py-3 px-4 text-right">Azioni</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E8F0] text-sm">
                {filtered.map((client) => {
                  const clientJobs = jobs.filter((j) => j.clientId === client.id);
                  return (
                    <tr key={client.id} className="hover:bg-[#F8FAFC] transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F172A]">{client.name}</div>
                        <div className="mt-0.5 text-xs text-[#64748B]">
                          <span>{client.type}</span>
                          <span className="mx-1.5" aria-hidden="true">·</span>
                          <span>{client.address}, {client.city}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-[#334155]">
                        <div>{client.vatNumber ? `P.IVA ${client.vatNumber}` : `CF ${client.taxCode || '—'}`}</div>
                        <div className="text-[#64748B]">
                          SDI {client.sdiCode || '0000000'} · {client.pec || 'PEC n.d.'}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#334155]">
                        <div className="font-medium text-[#0F172A]">{client.contactName || '—'}</div>
                        <div className="mt-0.5 flex items-center gap-3 text-[#64748B]">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {client.phone || '—'}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3 h-3" />
                            {client.email || '—'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        {clientJobs.length === 0 ? (
                          <span className="text-[#94A3B8]">Nessuna commessa</span>
                        ) : (
                          <div className="flex flex-col gap-1">
                            {clientJobs.map((cj) => (
                              <button
                                key={cj.id}
                                onClick={() => onOpenJob(cj.id)}
                                className="text-left font-mono text-[#1D4ED8] hover:underline"
                              >
                                {cj.code} — {cj.status}
                              </button>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => setEditing({ ...client })}
                            className="p-1.5 text-[#475569] hover:text-[#1D4ED8] hover:bg-[#EFF6FF] rounded transition-colors"
                            title="Modifica cliente"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onDeleteClient(client.id)}
                            className="p-1.5 text-[#475569] hover:text-[#DC2626] hover:bg-[#FEF2F2] rounded transition-colors"
                            title="Elimina cliente"
                          >
                            <Trash2 className="w-4 h-4" />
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

      {/* Client Edit / Create Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/45 flex items-center justify-center p-4">
          <div className="bg-white border border-[#CBD5E1] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#E2E8F0]">
              <h2 className="font-display text-lg font-semibold text-[#0F172A]">
                {editing.id ? 'Modifica Scheda Cliente' : 'Nuovo Cliente in Anagrafica'}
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
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Ragione Sociale / Nominativo *
                  </label>
                  <input
                    required
                    type="text"
                    value={editing.name}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Tipologia
                  </label>
                  <select
                    value={editing.type}
                    onChange={(e) =>
                      setEditing({ ...editing, type: e.target.value as ClientType })
                    }
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md bg-white focus:outline-none focus:border-[#1D4ED8]"
                  >
                    <option value="Azienda">Azienda</option>
                    <option value="Condominio">Condominio</option>
                    <option value="Privato">Privato</option>
                    <option value="Studio Tecnico">Studio Tecnico</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Partita IVA
                  </label>
                  <input
                    type="text"
                    value={editing.vatNumber}
                    onChange={(e) => setEditing({ ...editing, vatNumber: e.target.value })}
                    placeholder="IT..."
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Codice Fiscale
                  </label>
                  <input
                    type="text"
                    value={editing.taxCode}
                    onChange={(e) => setEditing({ ...editing, taxCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Indirizzo Sede
                  </label>
                  <input
                    type="text"
                    value={editing.address}
                    onChange={(e) => setEditing({ ...editing, address: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Città / Provincia
                  </label>
                  <input
                    type="text"
                    value={editing.city}
                    onChange={(e) => setEditing({ ...editing, city: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Referente Tecnico
                  </label>
                  <input
                    type="text"
                    value={editing.contactName}
                    onChange={(e) => setEditing({ ...editing, contactName: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Telefono
                  </label>
                  <input
                    type="text"
                    value={editing.phone}
                    onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={editing.email}
                    onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    PEC
                  </label>
                  <input
                    type="text"
                    value={editing.pec}
                    onChange={(e) => setEditing({ ...editing, pec: e.target.value })}
                    className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#334155] mb-1">
                    Codice SDI
                  </label>
                  <input
                    type="text"
                    value={editing.sdiCode}
                    onChange={(e) => setEditing({ ...editing, sdiCode: e.target.value })}
                    className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#334155] mb-1">
                  Note Operative
                </label>
                <textarea
                  rows={2}
                  value={editing.notes}
                  onChange={(e) => setEditing({ ...editing, notes: e.target.value })}
                  className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
                />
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
                  {saving ? 'Salvataggio...' : 'Salva Cliente'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
