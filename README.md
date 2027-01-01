## Acceso a Inventario

Al iniciar la aplicación, entra en `/login` con una cuenta de Accesos que tenga el
permiso `inventario`. Consulta la [guía de alta y arranque](../../configuracion/accesos/README.md).
Para desarrollo, Angular usa Inventario en 8080 y Accesos en 8083. El perfil de producción
usa el mismo origen de API para ambos y requiere enrutar `/api/v1/accesos/**` a Accesos.
El token se mantiene en memoria. Recargar la pestaña vuelve al login. El menú de
cuenta permite cerrar la sesión en el servidor.

# ExodiaInvFront

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 17.3.17.

## Probar la dirección de una empresa (subdominio)

1. En Administración > Empresa, asigna el subdominio (por ejemplo `empresa1`).
2. Abre `http://empresa1.localhost:4200` en Edge o Chrome: el inicio de sesión muestra la marca de esa empresa y entra en ella. `http://localhost:4200` muestra la marca EXODIA.
3. Reinicia `ng serve` después de cambiar `angular.json` (`allowedHosts`) o `proxy.conf.json` (reescribe `Origin` para que CORS acepte las escrituras desde el subdominio).

En producción el dominio base es `appDomain` de `src/environments/environment.ts`.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
