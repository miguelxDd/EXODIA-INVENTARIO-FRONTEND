import { Observable } from 'rxjs';
import { LabelSymbology, LabelTemplate } from './estructura.model';

export interface LabelSource {
  readonly fileName: string;
  // Present only when the endpoint can render more than one symbology.
  readonly symbologies?: readonly LabelSymbology[];
  // GS1 designs besides the standard one, with the symbologies each admits.
  readonly templates?: readonly LabelTemplateChoice[];
  // Lets the dialog lead to the product when it lacks a GTIN.
  readonly productId?: number | null;
  preview(symbology?: LabelSymbology, template?: LabelTemplate | null): Observable<Blob>;
  png(symbology?: LabelSymbology, template?: LabelTemplate | null): Observable<Blob>;
  zpl?(symbology?: LabelSymbology, template?: LabelTemplate | null): Observable<Blob>;
}

export interface LabelTemplateChoice {
  readonly value: LabelTemplate;
  readonly symbologies: readonly LabelSymbology[];
}
