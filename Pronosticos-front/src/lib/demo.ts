import meta from '../demo/meta.json';

/** Demo de portafolio: datos copiados con export_demo.py, sin API ni cuentas. */
export const isDemo = import.meta.env.VITE_DEMO === 'true';

export const demoDate = new Date(meta.generatedAt);

export const REPO_URL = 'https://github.com/Patoicka/PronoIA';

/** Hora de la app. En la demo es la de la copia: los partidos no pasan a ser antiguos. */
export function currentTime(): number {
  return isDemo ? demoDate.getTime() : Date.now();
}
