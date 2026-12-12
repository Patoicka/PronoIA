import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import type { Match } from '../types/match';

const PARAM = 'match';

type ModalState = { matchModal?: boolean } | null;

/**
 * Partido abierto en el modal, guardado en la URL (?match=<id>).
 * Abrir añade una entrada al historial, así el botón «atrás» cierra el modal
 * en lugar de salir de la página; el enlace también se puede compartir.
 */
export function useMatchParam(matches: Match[]) {
  const [params, setParams] = useSearchParams();
  const location = useLocation();
  const navigate = useNavigate();

  const id = Number(params.get(PARAM)) || null;
  const selected = id != null ? (matches.find((m) => m.id === id) ?? null) : null;

  const open = (match: Match) => {
    if (match.id == null) return;
    const next = new URLSearchParams(params);
    next.set(PARAM, String(match.id));
    setParams(next, { state: { matchModal: true } });
  };

  const close = () => {
    if ((location.state as ModalState)?.matchModal) {
      navigate(-1);
      return;
    }
    // Entró por enlace directo: no hay entrada propia a la que volver.
    const next = new URLSearchParams(params);
    next.delete(PARAM);
    setParams(next, { replace: true });
  };

  return { selected, open, close };
}
