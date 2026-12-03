import React, { useState } from 'react';
import { Check, RotateCcw } from 'lucide-react';
import type { CompanySettings } from '../types';

interface SettingsViewProps {
  settings: CompanySettings;
  onSaveSettings: (next: CompanySettings) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  settings,
  onSaveSettings,
  onResetDemo,
}) => {
  const [form, setForm] = useState<CompanySettings>(settings);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSaveSettings(form);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="border-b border-[#E2E8F0] pb-5">
        <p className="text-xs font-medium text-[#64748B]">
          Intestazione Aziendale e Tecnici Abilitati per Documenti e Stampe A4
        </p>
        <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
          Impostazioni Studio e Impresa Installatrice
        </h1>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-white border border-[#E2E8F0] rounded-lg p-6 space-y-4"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Ragione Sociale Azienda Installatrice
            </label>
            <input
              type="text"
              value={form.companyName}
              onChange={(e) => setForm({ ...form, companyName: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Partita IVA
            </label>
            <input
              type="text"
              value={form.vatNumber}
              onChange={(e) => setForm({ ...form, vatNumber: e.target.value })}
              className="w-full px-3 py-2 text-sm font-mono border border-[#CBD5E1] rounded-md"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-[#334155] mb-1">
            Sede Legale / Operativa
          </label>
          <input
            type="text"
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
          />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Telefono Ufficio Tecnico
            </label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Email Aziendale
            </label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3 pt-3 border-t border-[#F1F5F9]">
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Installatore Abilitato Predefinito
            </label>
            <input
              type="text"
              value={form.defaultInstaller}
              onChange={(e) => setForm({ ...form, defaultInstaller: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Progettista Predefinito
            </label>
            <input
              type="text"
              value={form.defaultDesigner}
              onChange={(e) => setForm({ ...form, defaultDesigner: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-[#334155] mb-1">
              Iscrizione Albo / Ordine
            </label>
            <input
              type="text"
              value={form.defaultQualification}
              onChange={(e) => setForm({ ...form, defaultQualification: e.target.value })}
              className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#E2E8F0]">
          <button
            type="button"
            onClick={() => void onResetDemo()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#64748B] border border-[#CBD5E1] rounded-md hover:text-[#DC2626] hover:border-[#FCA5A5]"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Ripristina Archivio Demo Iniziale</span>
          </button>

          <button
            type="submit"
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF]"
          >
            {saved ? <Check className="w-3.5 h-3.5" /> : null}
            <span>{saved ? 'Impostazioni Salvate' : 'Salva Impostazioni'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
