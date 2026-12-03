import React, { useState } from 'react';
import { PackageCheck, Plus, Search } from 'lucide-react';
import type { ProductFamily, RothoblaasProduct, SubstrateType } from '../types';
import { formatCurrency } from '../utils/formatters';

interface CatalogViewProps {
  catalog: RothoblaasProduct[];
  activeJobTitle: string;
  onAddProductToActiveQuote: (product: RothoblaasProduct) => void;
}

const FAMILIES: Array<'Tutti' | ProductFamily> = [
  'Tutti',
  'Linee Vita Orizzontali',
  'Supporti Strutturali',
  'Ancoraggi Singoli',
  'Linee Verticali',
  'Accessori & Tenuta',
  'DPI & Segnaletica',
];

export const CatalogView: React.FC<CatalogViewProps> = ({
  catalog,
  activeJobTitle,
  onAddProductToActiveQuote,
}) => {
  const [search, setSearch] = useState('');
  const [family, setFamily] = useState<'Tutti' | ProductFamily>('Tutti');
  const [substrate, setSubstrate] = useState<'Tutti' | SubstrateType>('Tutti');
  const [addedCode, setAddedCode] = useState<string | null>(null);

  const filtered = catalog.filter((item) => {
    const matchFamily = family === 'Tutti' || item.family === family;
    const matchSub = substrate === 'Tutti' || item.substrates.includes(substrate);
    const q = search.trim().toLowerCase();
    const matchQuery =
      !q ||
      item.code.toLowerCase().includes(q) ||
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.normative.toLowerCase().includes(q);
    return matchFamily && matchSub && matchQuery;
  });

  const handleAdd = (product: RothoblaasProduct) => {
    onAddProductToActiveQuote(product);
    setAddedCode(product.code);
    window.setTimeout(() => setAddedCode(null), 1600);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 border-b border-[#E2E8F0] pb-5 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#64748B]">
            Sistemi Anticaduta Rothoblaas · Catalogo Tecnico Completo EN 795 / UNI 11578
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold tracking-tight text-[#0F172A]">
            Catalogo Prodotti Linea Vita Rothoblaas
          </h1>
        </div>
        <div className="text-xs text-[#475569]">
          Commessa attiva per inserimento rapido:{' '}
          <span className="font-semibold text-[#0F172A]">{activeJobTitle}</span>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cerca codice (SPEAREVO, TOWER, SHIELD, AOS01)..."
              className="w-full pl-9 pr-3 py-2 text-sm bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
            />
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-[#475569]">Sottostruttura:</span>
            <select
              value={substrate}
              onChange={(e) => setSubstrate(e.target.value as 'Tutti' | SubstrateType)}
              className="px-3 py-2 text-xs font-medium bg-white border border-[#CBD5E1] rounded-md focus:outline-none focus:border-[#1D4ED8]"
            >
              <option value="Tutti">Tutte le sottostrutture</option>
              <option value="Legno">Legno</option>
              <option value="Calcestruzzo">Calcestruzzo</option>
              <option value="Acciaio">Acciaio</option>
              <option value="Lamiera Grecata">Lamiera Grecata</option>
            </select>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#E2E8F0]/70 rounded-md overflow-x-auto">
          {FAMILIES.map((fam) => (
            <button
              key={fam}
              onClick={() => setFamily(fam)}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                family === fam
                  ? 'bg-white text-[#0F172A] shadow-sm'
                  : 'text-[#475569] hover:text-[#0F172A]'
              }`}
            >
              {fam}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => {
          const isJustAdded = addedCode === item.code;
          return (
            <div
              key={item.code}
              className="bg-white border border-[#E2E8F0] rounded-lg p-5 flex flex-col justify-between hover:border-[#CBD5E1] transition-colors"
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs text-[#64748B]">
                  <span className="font-mono font-semibold text-[#1D4ED8]">{item.code}</span>
                  <span>{item.family}</span>
                </div>
                <h3 className="mt-1.5 font-display text-sm font-semibold text-[#0F172A]">
                  {item.name}
                </h3>
                <p className="mt-2 text-xs text-[#475569] leading-relaxed">
                  {item.description}
                </p>

                <div className="mt-3 pt-3 border-t border-[#F1F5F9] space-y-1 text-xs text-[#64748B]">
                  <div>
                    <span className="font-medium text-[#334155]">Norma:</span> {item.normative}
                  </div>
                  <div>
                    <span className="font-medium text-[#334155]">Materiale:</span> {item.material}
                  </div>
                  <div>
                    <span className="font-medium text-[#334155]">Supporti:</span>{' '}
                    {item.substrates.join(' · ')}
                  </div>
                  <div className="text-[#475569]">{item.specs}</div>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-3">
                <div>
                  <div className="font-mono text-base font-semibold text-[#0F172A] tabular-nums">
                    {formatCurrency(item.unitPrice)}
                  </div>
                  <div className="text-[11px] text-[#64748B]">per {item.unit} (listino)</div>
                </div>
                <button
                  onClick={() => handleAdd(item)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    isJustAdded
                      ? 'bg-[#16A34A] text-white'
                      : 'bg-[#F1F5F9] text-[#0F172A] hover:bg-[#1D4ED8] hover:text-white'
                  }`}
                >
                  {isJustAdded ? (
                    <>
                      <PackageCheck className="w-3.5 h-3.5" />
                      <span>Aggiunto</span>
                    </>
                  ) : (
                    <>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Aggiungi a Preventivo</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
