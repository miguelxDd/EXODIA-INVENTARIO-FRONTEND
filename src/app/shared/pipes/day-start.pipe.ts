import { Pipe, PipeTransform } from '@angular/core';
import { dayStart } from '@core/utils/business-date';

/** For a datepicker whose limit is another date of the form: the same day stays selectable. */
@Pipe({ name: 'dayStart' })
export class DayStartPipe implements PipeTransform {
  transform(date: Date | null): Date | null {
    return date && dayStart(date);
  }
}
