/**
 * Centro Médico Bulantulu — Currency & Formatting Utilities
 * All monetary values displayed in Angola Kwanza (Kz / AOA)
 */

export function formatKz(amount: number): string {
  return `Kz ${amount.toLocaleString("pt-AO", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatKzShort(amount: number): string {
  if (amount >= 1_000_000) return `Kz ${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `Kz ${(amount / 1_000).toFixed(1)}K`;
  return `Kz ${amount.toFixed(0)}`;
}

export function formatKzCompact(amount: number): string {
  return `Kz ${amount.toFixed(2)}`;
}
