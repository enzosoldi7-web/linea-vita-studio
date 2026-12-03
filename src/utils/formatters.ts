import type { JobStatus, QuoteData } from '../types';

export function formatCurrency(value: number): string {
  return new Intl.NumberFormat('it-IT', {
    style: 'currency',
    currency: 'EUR',
  }).format(value);
}

export function formatDateIT(isoDate: string): string {
  if (!isoDate) return '—';
  const parts = isoDate.split('-');
  if (parts.length !== 3) return isoDate;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function computeQuoteTotals(quote: QuoteData) {
  const subtotal = quote.items.reduce(
    (sum, item) => sum + item.quantity * item.unitPrice,
    0
  );
  const discountAmount = subtotal * (Math.max(0, quote.discountPct) / 100);
  const taxable = Math.max(0, subtotal - discountAmount);
  const vatAmount = taxable * (Math.max(0, quote.vatPct) / 100);
  const total = taxable + vatAmount;
  return {
    subtotal,
    discountAmount,
    taxable,
    vatAmount,
    total,
  };
}

export function getStatusTextClass(status: JobStatus): string {
  switch (status) {
    case 'Collaudato':
      return 'text-[#16A34A]';
    case 'In Installazione':
      return 'text-[#EA580C]';
    case 'Preventivato':
      return 'text-[#1D4ED8]';
    case 'Manutenzione':
      return 'text-[#D97706]';
    default:
      return 'text-[#475569]';
  }
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}
