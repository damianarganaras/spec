# Spec: windows-subprocess-hide

## Purpose

TBD

## Requirements

### Requirement: windowsHide en todo subproceso hijo de ancleto

Toda llamada directa a `spawn`, `spawnSync`, `execFile` o `execFileSync` en
`plugins/opencode/ancleto-guard.js`, `src/**`, `scripts/**` y `test/support/**` SHALL pasar
`windowsHide: true` en su objeto de opciones, preservando las demás opciones (`cwd`, `env`,
`encoding`, `shell`, `stdio`, `timeout`, etc.). Un wrapper, helper o mock que reenvíe opciones a
una de esas funciones SHALL conservar `windowsHide` en el objeto reenviado. La opción SHALL ser
inocua fuera de Windows y NO SHALL alterar el comportamiento funcional ni los resultados de los
comandos o tests.

Los módulos puros `src/core/model-catalog.js`, `src/core/tier-models.js`,
`src/core/tier-routing.js` y `src/core/telemetry.js` NO SHALL importar `node:child_process` ni
incorporar llamadas de spawn; en particular `src/core/model-catalog.js` sigue sin usar `spawnSync`.

#### Scenario: El plugin OpenCode pasa `windowsHide: true` a sus subprocesos

- **WHEN** se ejecutan `evaluateCommand` y `stateNext` con una implementación inyectada de `spawn`
- **THEN** las opciones recibidas por el `spawn` incluyen `windowsHide === true`
- **AND** se conservan las demás opciones de cada llamada

#### Scenario: Guard estático sobre los call sites del árbol

- **WHEN** se inspeccionan todas las llamadas a `spawn`/`spawnSync`/`execFile`/`execFileSync` en `plugins/**`, `src/**`, `scripts/**` y `test/support/**`
- **THEN** cada call site incluye `windowsHide: true` en sus opciones
- **AND** si un call site de esos árboles no lo incluye, la verificación falla indicando archivo y llamada

#### Scenario: El reenvío de opciones preserva `windowsHide`

- **WHEN** un wrapper o mock reenvía las opciones de un subproceso
- **THEN** el objeto reenviado mantiene `windowsHide` sin descartarlo

#### Scenario: Los módulos puros permanecen libres de subprocesos

- **WHEN** se inspeccionan `src/core/model-catalog.js`, `src/core/tier-models.js`, `src/core/tier-routing.js` y `src/core/telemetry.js`
- **THEN** ninguno importa `node:child_process` ni contiene llamadas `spawn`/`spawnSync`
