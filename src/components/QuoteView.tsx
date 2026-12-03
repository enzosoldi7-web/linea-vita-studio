import React, { useState } from 'react';
import {
  FileText,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Client, Job, QuoteLineItem, RothoblaasProduct } from '../types';
import { generateQuoteItemsFromProject } from '../utils/roofGeometry';
import { computeQuoteTotals, formatCurrency, generateId } from '../utils/formatters';

interface QuoteViewProps {
  job: Job;
  client: Client | undefined;
  catalog: RothoblaasProduct[];
  onUpdateJob: (next: Job) => Promise<void>;
  onPrintQuoteDoc: () => void;
}

export const QuoteView: React.FC<QuoteViewProps> = ({
  job,
  client,
  catalog,
  onUpdateJob,
  onPrintQuoteDoc,
}) => {
  const [selectedCatalogCode, setSelectedCatalogCode] = useState(catalog[0]?.code ?? '');
  const [recalcNotice, setRecalcNotice] = useState(false);

  const quote = job.quote;
  const totals = computeQuoteTotals(quote);

  const updateQuote = (patch: Partial<typeof quote>) => {
    void onUpdateJob({
      ...job,
      quote: { ...quote, ...patch },
    });
  };

  const handleRecalculateFrom3D = () => {
    const autoItems = generateQuoteItemsFromProject(job, catalog);
    const manualItems = quote.items.filter((i) => i.source === 'manual');
    updateQuote({ items: [...autoItems, ...manualItems] });
    setRecalcNotice(true);
    window.setTimeout(() => setRecalcNotice(false), 1800);
  };

  const handleAddCatalogProduct = () => {
    const prod = catalog.find((c) => c.code === selectedCatalogCode);
    if (!prod) return;
    const newItem: QuoteLineItem = {
      id: generateId('qitem'),
      code: prod.code,
      description: prod.name,
      category:
        prod.family === 'Accessori & Tenuta'
          ? 'Fissaggi & Tenuta'
          : 'Materiale Rothoblaas',
      unit: prod.unit,
      quantity: 1,
      unitPrice: prod.unitPrice,
      source: 'manual',
    };
    updateQuote({ items: [...quote.items, newItem] });
  };

  const handleAddCustomRow = () => {
    const newItem: QuoteLineItem = {
      id: generateId('qitem'),
      code: 'EXTRA',
      description: 'Voce aggiuntiva personalizzata (nolo trabattello / opere accessorie)',
      category: 'Manodopera & Servizi',
      unit: 'a corpo',
      quantity: 1,
      unitPrice: 250,
      source: 'manual',
    };
    updateQuote({ items: [...quote.items, newItem] });
  };

  const updateItem = (id: string, patch: Partial<QuoteLineItem>) => {
    updateQuote({
      items: quote.items.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    });
  };

  const removeItem = (id: string) => {
    updateQuote({
      items: quote.items.filter((it) => it.id !== id),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 border-b border-[#E2E8F0] pb-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            <span className="font-mono">{job.code}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{client ? client.name : 'Cliente non associato'}</span>
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Preventivo e Computo Materiali Rothoblaas
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={handleRecalculateFrom3D}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1D4ED8] bg-[#EFF6FF] border border-[#BFDBFE] rounded-md hover:bg-[#DBEAFE] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>
              {recalcNotice
                ? 'Computo Rigenerato!'
                : 'Ricalcola da Progetto 2D/3D'}
            </span>
          </button>

          <button
            onClick={onPrintQuoteDoc}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] rounded-md hover:bg-[#1E40AF] transition-colors whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Anteprima Stampa / PDF</span>
          </button>
        </div>
      </div>

      {/* Quote Metadata Row */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
            Numero Preventivo
          </label>
          <input
            type="text"
            value={quote.quoteNumber}
            onChange={(e) => updateQuote({ quoteNumber: e.target.value })}
            className="w-full px-3 py-1.5 text-sm font-mono border border-[#CBD5E1] rounded-md"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
            Data Emissione
          </label>
          <input
            type="date"
            value={quote.date}
            onChange={(e) => updateQuote({ date: e.target.value })}
            className="w-full px-3 py-1.5 text-sm font-mono border border-[#CBD5E1] rounded-md"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
            Validità Offerta
          </label>
          <input
            type="date"
            value={quote.validUntil}
            onChange={(e) => updateQuote({ validUntil: e.target.value })}
            className="w-full px-3 py-1.5 text-sm font-mono border border-[#CBD5E1] rounded-md"
          />
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
            Stato Preventivo
          </label>
          <select
            value={quote.status}
            onChange={(e) =>
              updateQuote({
                status: e.target.value as 'Bozza' | 'Inviato' | 'Accettato',
              })
            }
            className="w-full px-3 py-1.5 text-sm border border-[#CBD5E1] rounded-md bg-white"
          >
            <option value="Bozza">Bozza</option>
            <option value="Inviato">Inviato</option>
            <option value="Accettato">Accettato</option>
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-semibold text-[#475569] mb-1">
            Aliquota IVA
          </label>
          <select
            value={quote.vatPct}
            onChange={(e) => updateQuote({ vatPct: Number(e.target.value) })}
            className="w-full px-3 py-1.5 text-sm font-mono border border-[#CBD5E1] rounded-md bg-white"
          >
            <option value={10}>10% (Ristrutturazione / Manutenzione)</option>
            <option value={22}>22% (Ordinaria B2B)</option>
          </select>
        </div>
      </div>

      {/* Add Line Controls */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedCatalogCode}
            onChange={(e) => setSelectedCatalogCode(e.target.value)}
            className="px-3 py-1.5 text-xs border border-[#CBD5E1] rounded-md bg-white max-w-md"
          >
            {catalog.map((prod) => (
              <option key={prod.code} value={prod.code}>
                {prod.code} — {prod.name} ({formatCurrency(prod.unitPrice)}/{prod.unit})
              </option>
            ))}
          </select>
          <button
            onClick={handleAddCatalogProduct}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-[#0F172A] bg-[#F1F5F9] rounded-md hover:bg-[#E2E8F0] whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Inserisci Articolo Rothoblaas</span>
          </button>
        </div>
        <button
          onClick={handleAddCustomRow}
          className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-[#475569] border border-[#CBD5E1] rounded-md hover:bg-[#F8FAFC] whitespace-nowrap"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Aggiungi Voce Libera</span>
        </button>
      </div>

      {/* Itemized BOM Table */}
      <div className="bg-white border border-[#E2E8F0] rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-xs font-semibold text-[#475569]">
                <th className="py-3 px-4 w-28">Codice</th>
                <th className="py-3 px-4">Descrizione Voce / Articolo</th>
                <th className="py-3 px-4 w-40">Categoria</th>
                <th className="py-3 px-4 w-20 text-center">U.M.</th>
                <th className="py-3 px-4 w-24 text-right">Q.tà</th>
                <th className="py-3 px-4 w-28 text-right">Prezzo Unit.</th>
                <th className="py-3 px-4 w-28 text-right">Importo</th>
                <th className="py-3 px-4 w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E2E8F0] text-sm">
              {quote.items.map((item) => {
                const lineTotal = item.quantity * item.unitPrice;
                return (
                  <tr key={item.id} className="hover:bg-[#F8FAFC]">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-[#1D4ED8]">
                      {item.code}
                    </td>
                    <td className="py-2.5 px-4">
                      <input
                        type="text"
                        value={item.description}
                        onChange={(e) =>
                          updateItem(item.id, { description: e.target.value })
                        }
                        className="w-full px-2 py-1 text-xs text-[#0F172A] bg-transparent border border-transparent hover:border-[#CBD5E1] focus:border-[#1D4ED8] focus:bg-white rounded"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-xs text-[#64748B]">
                      {item.category}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-xs text-[#475569]">
                      {item.unit}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={item.quantity}
                        onChange={(e) =>
                          updateItem(item.id, {
                            quantity: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-20 px-2 py-1 text-right font-mono text-xs border border-[#CBD5E1] rounded tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <input
                        type="number"
                        min={0}
                        step={0.5}
                        value={item.unitPrice}
                        onChange={(e) =>
                          updateItem(item.id, {
                            unitPrice: Math.max(0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-24 px-2 py-1 text-right font-mono text-xs border border-[#CBD5E1] rounded tabular-nums"
                      />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-xs font-semibold text-[#0F172A] tabular-nums">
                      {formatCurrency(lineTotal)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        onClick={() => removeItem(item.id)}
                        className="p-1 text-[#94A3B8] hover:text-[#DC2626]"
                        title="Rimuovi voce"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bottom Summary & Notes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 bg-white border border-[#E2E8F0] rounded-lg p-5">
          <label className="block text-xs font-semibold text-[#334155] mb-2">
            Note Commerciali e Condizioni di Fornitura
          </label>
          <textarea
            rows={4}
            value={quote.notes}
            onChange={(e) => updateQuote({ notes: e.target.value })}
            className="w-full px-3 py-2 text-sm border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
          />
        </div>

        <div className="bg-white border border-[#E2E8F0] rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Subtotale Materiali e Posa</span>
            <span className="font-mono font-medium text-[#0F172A] tabular-nums">
              {formatCurrency(totals.subtotal)}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>Sconto Applicato (%)</span>
            <input
              type="number"
              min={0}
              max={60}
              value={quote.discountPct}
              onChange={(e) =>
                updateQuote({
                  discountPct: Math.max(0, Math.min(60, Number(e.target.value) || 0)),
                })
              }
              className="w-20 px-2 py-1 text-right font-mono text-xs border border-[#CBD5E1] rounded tabular-nums"
            />
          </div>

          {totals.discountAmount > 0 && (
            <div className="flex items-center justify-between text-xs text-[#16A34A]">
              <span>Sconto ({quote.discountPct}%)</span>
              <span className="font-mono tabular-nums">
                -{formatCurrency(totals.discountAmount)}
              </span>
            </div>
          )}

          <div className="pt-2 border-t border-[#E2E8F0] flex items-center justify-between text-sm font-semibold text-[#0F172A]">
            <span>Totale Imponibile</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.taxable)}
            </span>
          </div>

          <div className="flex items-center justify-between text-xs text-[#475569]">
            <span>IVA ({quote.vatPct}%)</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.vatAmount)}
            </span>
          </div>

          <div className="pt-2 border-t border-[#CBD5E1] flex items-center justify-between text-base font-bold text-[#1D4ED8]">
            <span>Totale Preventivo</span>
            <span className="font-mono tabular-nums">
              {formatCurrency(totals.total)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
