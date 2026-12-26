import { Observable } from 'rxjs';
import { LabelSymbology } from './estructura.model';

export interface LabelSource {
  readonly fileName: string;
  // Present only when the endpoint can render more than one symbology.
  readonly symbologies?: readonly LabelSymbology[];
  preview(symbology?: LabelSymbology): Observable<Blob>;
  png(symbology?: LabelSymbology): Observable<Blob>;
  zpl?(symbology?: LabelSymbology): Observable<Blob>;
}
