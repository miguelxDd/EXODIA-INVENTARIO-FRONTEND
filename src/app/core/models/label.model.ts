import { Observable } from 'rxjs';

export interface LabelSource {
  readonly fileName: string;
  preview(): Observable<Blob>;
  png(): Observable<Blob>;
  zpl?(): Observable<Blob>;
}
