import { HttpErrorResponse } from '@angular/common/http';

export type UiError = HttpErrorResponse & { userMessage?: string };

export const toIsoDate = (date: Date): string => {
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

// Parse as local date: new Date('2026-12-01') is UTC and shows the previous day west of Greenwich.
export const fromIsoDate = (iso: string): Date => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day);
};

export const roundQuantity = (value: number): number => Math.round(value * 1e6) / 1e6;

export const serverDetail = (err: UiError): string => {
  const message = err.error?.mensaje;
  return typeof message === 'string' ? message : '';
};
