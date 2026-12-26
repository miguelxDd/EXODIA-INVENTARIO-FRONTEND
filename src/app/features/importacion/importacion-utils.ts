import { HttpErrorResponse } from '@angular/common/http';

export type UiError = HttpErrorResponse & { userMessage?: string };

export const downloadBlob = (blob: Blob, name: string): void => {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
};

export const formatBytes = (bytes: number): string =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export const processedCount = (p: { procesadas: number; fallidas: number; omitidas: number }): number =>
  p.procesadas + p.fallidas + p.omitidas;
