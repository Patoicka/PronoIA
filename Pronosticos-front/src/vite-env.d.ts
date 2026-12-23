/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** `true` en .env.demo: datos copiados, sin API ni cuentas. */
  readonly VITE_DEMO?: string;
  /** Correo de contacto que aparece en Políticas para pedir la baja de la cuenta. */
  readonly VITE_CONTACT_EMAIL?: string;
  /** Solo desarrollo. `false` desactiva mocks de "Kronos en números". Ignorado en PROD. */
  readonly VITE_USE_MOCK_DASHBOARD_STATS?: string;
}
