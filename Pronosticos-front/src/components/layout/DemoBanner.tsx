import React from 'react';
import { demoDate, REPO_URL } from '../../lib/demo';

const date = demoDate.toLocaleDateString('es', { day: 'numeric', month: 'long', year: 'numeric' });

export const DemoBanner: React.FC = () => (
  <aside
    aria-label="Aviso de demostración"
    className="px-4 py-2 text-center"
    style={{
      background: 'var(--surface-2)',
      borderBottom: '1px solid var(--border)',
      color: 'var(--text-body)',
      fontSize: 'var(--text-meta-size)',
    }}
  >
    Demostración con datos reales guardados el {date}.{' '}
    <a href={REPO_URL} target="_blank" rel="noreferrer" className="underline focus-ring rounded-sm whitespace-nowrap">
      Ver código
    </a>
  </aside>
);
