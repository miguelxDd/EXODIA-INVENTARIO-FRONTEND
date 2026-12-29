import { type AppModule } from '@core/constants/navigation.constants';
import { permissionGuard } from './permission.guard';

/** Alias kept while areas move to `permissionGuard` with their actions. */
export const moduleGuard = (module: AppModule) => permissionGuard(module);
