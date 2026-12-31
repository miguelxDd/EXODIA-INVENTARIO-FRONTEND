import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'isoDay' })
export class IsoDayPipe implements PipeTransform {
  transform(value: string | null | undefined): string {
    if (!value) return '—';
    const [year, month, day] = value.slice(0, 10).split('-');
    return `${day}/${month}/${year}`;
  }
}
