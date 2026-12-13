/**
 * Políticas de Kronos. Al cambiar el contenido, actualiza POLICY_VERSION aquí y
 * en el back (auth.py), que guarda qué versión aceptó cada usuario.
 */
export const POLICY_VERSION = '2026-12-12';

/** Correo para pedir la baja de la cuenta. Vacío: el texto no muestra dirección. */
export const POLICY_CONTACT_EMAIL = (import.meta.env.VITE_CONTACT_EMAIL ?? '').trim();

export interface PolicySection {
  id: string;
  title: string;
  paragraphs: string[];
}

export const POLICY_SECTIONS: PolicySection[] = [
  {
    id: 'que-es',
    title: 'Qué es Kronos',
    paragraphs: [
      'Kronos es un sitio de predicciones de fútbol. Publicamos probabilidades calculadas con modelos estadísticos a partir de datos históricos de partidos y equipos.',
      'No somos una casa de apuestas: no recibimos apuestas, no gestionamos dinero y no te recomendamos apostar.',
    ],
  },
  {
    id: 'probabilidades',
    title: 'Probabilidades, no garantías',
    paragraphs: [
      'Cada porcentaje es una estimación. Un resultado con 80 % de probabilidad sigue fallando, en promedio, 1 de cada 5 veces, y ningún modelo acierta siempre.',
      'Las etiquetas de valor («Alto valor», «Valor medio», «Sin valor») comparan nuestra probabilidad con la cuota publicada. Son una señal del modelo, no una ganancia asegurada.',
      'Publicamos cada pronóstico antes del partido y no lo modificamos después. En Resultados puedes ver cómo acertamos o fallamos.',
    ],
  },
  {
    id: 'cuotas',
    title: 'Cuotas de terceros',
    paragraphs: [
      'Las cuotas las publican casas de apuestas y nos llegan a través de proveedores externos. Las mostramos solo como referencia: pueden cambiar o estar desactualizadas.',
    ],
  },
  {
    id: 'ia',
    title: 'Análisis con IA',
    paragraphs: [
      'Con tu cuenta, el análisis de cada partido lo redacta un modelo de inteligencia artificial a partir de los datos de nuestro modelo estadístico. Puede contener errores; las probabilidades publicadas son la referencia.',
    ],
  },
  {
    id: 'edad',
    title: 'Mayoría de edad',
    paragraphs: [
      'Kronos muestra cuotas de casas de apuestas. Por eso, para crear una cuenta debes ser mayor de 18 años o de la edad legal de tu país, si es mayor.',
    ],
  },
  {
    id: 'juego-responsable',
    title: 'Juego responsable',
    paragraphs: [
      'Si decides apostar en otro sitio, hazlo solo con dinero que puedas permitirte perder, fija un límite antes de empezar y no intentes recuperar lo perdido.',
      'Si sientes que apostar te afecta a ti o a tu entorno, busca ayuda profesional.',
    ],
  },
  {
    id: 'privacidad',
    title: 'Tus datos',
    paragraphs: [
      'Al crear tu cuenta guardamos tu nombre, tu correo y tu contraseña cifrada (nunca la vemos), además de la fecha en que aceptaste estas Políticas. Si lo deseas, puedes añadir apellidos, teléfono y fecha de nacimiento en tu perfil.',
      'Usamos estos datos solo para identificarte y mantener tu sesión. No los vendemos ni los compartimos con terceros. Al proveedor de IA solo le enviamos datos de los partidos, nunca datos tuyos.',
      'Tu sesión se guarda en tu navegador. No usamos cookies publicitarias ni herramientas de seguimiento.',
      POLICY_CONTACT_EMAIL
        ? `Puedes corregir tus datos desde tu perfil. Para eliminar tu cuenta, escríbenos a ${POLICY_CONTACT_EMAIL}.`
        : 'Puedes corregir tus datos desde tu perfil.',
    ],
  },
];
