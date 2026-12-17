# Arnés E2E de QA (Sprint 3 §0)

Playwright + axe-core sobre el export web (`dist/`) con la API **simulada** (`page.route('**/condos/api/**')`).
No necesita backend. Viewports: `desktop` 1366×820 y `mobile` 390×844; zona `America/Mexico_City`;
reloj fijo en el 15 dic 2026 18:00 CDMX.

```bash
npx expo export -p web          # cualquier EXPO_PUBLIC_API_BASE sirve: las llamadas se interceptan
npm run e2e                     # en CI usa el Chromium de Playwright
PW_CHANNEL=chrome npm run e2e   # local con el Chrome del sistema (sin descargar navegadores)
npm run e2e:static              # greps del DoD visual sobre e2e/static-checks.files
```

- `fixtures/data.ts`: datos de ejemplo de Diseño, tipados con `lib/types/api.ts` (si el contrato cambia, `tsc` falla).
  JWT de prueba sin firma y con relleno de baja entropía (DoD de gitleaks).
- `fixtures/harness.ts`: sesión, API simulada, reloj y `assertDodVisual` (enums, emojis, "tokko", axe WCAG 2 AA,
  nombres accesibles y objetivos de 44 px). `KNOWN_AXE` y `KNOWN_SMALL_TARGETS` listan hallazgos **ya registrados**
  en `sprint-3.md`; se borran al corregirse para que el test vuelva a exigirlos.
- Snapshots: apagados salvo `E2E_SNAPSHOTS=1`. La línea base se genera **solo en CI** (Linux), nunca en la Mac.
- Al migrar una pantalla al tema, agregarla a `static-checks.files` y crearle su spec.
