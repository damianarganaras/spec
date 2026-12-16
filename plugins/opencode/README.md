# Piloto opt-in de OpenCode — `ancleto guard`

Shim minimalista y **opt-in** que conecta OpenCode con `ancleto guard` (Capa 1
determinista). No se instala ni se activa por defecto: `ancleto install`,
`ancleto update` y `ancleto upgrade` no copian ni referencian este directorio.

## Qué hace

- Hook `tool.execute.before` (V1 `server()` y V2 `setup()`): intercepta solo tools
  de shell (`bash`/`shell`) y ejecuta `ancleto guard --json --command <comando>`.
- Si el guard sale con exit code no-cero, lanza un error con el motivo y bloquea la
  tool; si sale 0, deja pasar sin cambios.
- **Fail-open**: si el CLI no está disponible, falla o devuelve salida inválida,
  avisa por `console.warn` y no bloquea.
- No reimplementa las cinco reglas: toda la evaluación vive en `ancleto guard`.
- No muta el system prompt ni las definiciones de tools (sin hooks de transformación
  de prompt/tools), preservando el prompt cache de OpenCode.
- No escribe archivos.

## Cómo activarlo (explícito)

Requisitos: `@ancleto/spec` instalado y disponible como `ancleto` en `PATH` (o
definir `ANCLETO_GUARD_BIN` / la opción `bin`). OpenCode 1.18.29+ (entrypoint
compatible V1) o OpenCode 2.x (entrypoint V2 `setup`).

Agregar el directorio del plugin a `opencode.json` / `opencode.jsonc`:

```jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": [
    "./plugins/opencode"
  ]
}
```

Los paths relativos se resuelven desde el archivo de configuración. Alternativa
manual: copiar o enlazar este directorio bajo `.opencode/plugins/` del proyecto
(OpenCode descubre ahí archivos y directorios de plugin).

## Cómo desactivarlo

- Quitar `"./plugins/opencode"` de `plugins` en `opencode.json(c)` (o borrar la
  copia bajo `.opencode/plugins/`).
- Opcional por configuración: `{ "package": "./plugins/opencode", "options": { "enabled": false } }`
  (también corta la activación sin desinstalar el archivo).

No modifica `AGENTS.md`, prompts de agentes ni definiciones de tools.
