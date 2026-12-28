import { Pipe, PipeTransform } from '@angular/core';
import { formatDayTime } from '@core/utils/format-date';

@Pipe({ name: 'appDayTime' })
export class DayTimePipe implements PipeTransform {
  transform(value: string | Date | null | undefined): string {
    return value ? formatDayTime(value) : '';
  }
}
