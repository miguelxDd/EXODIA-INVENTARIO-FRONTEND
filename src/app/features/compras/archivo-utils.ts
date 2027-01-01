import { Observable } from 'rxjs';

export const readBase64 = (file: File, readError: string) => new Observable<string>(subscriber => {
  const reader = new FileReader();
  reader.onload = () => {
    subscriber.next(String(reader.result).split(',')[1] ?? '');
    subscriber.complete();
  };
  reader.onerror = () => subscriber.error({ message: readError });
  reader.readAsDataURL(file);
});
