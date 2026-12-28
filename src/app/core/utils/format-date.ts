import { formatDate } from '@angular/common';

export const formatDay = (value: string | Date): string => formatDate(value, 'dd/MM/yyyy', 'en-US');

export const formatDayTime = (value: string | Date): string => formatDate(value, 'dd/MM/yyyy HH:mm', 'en-US');
