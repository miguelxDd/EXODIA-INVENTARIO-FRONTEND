import { HttpContextToken } from '@angular/common/http';

/** Polling and other unattended calls: their failures must not raise the support notice. */
export const BACKGROUND_REQUEST = new HttpContextToken<boolean>(() => false);
