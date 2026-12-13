import React, { useEffect, useRef } from 'react';
import { getLeagueLogo } from '../../lib/leagueLogo';

interface League {
  name: string;
  flag: string;
  id: string;
}

interface LeagueTabsProps {
  leagues: League[];
  selected: string;
  onSelect: (name: string) => void;
}

/**
 * Pestañas de liga: píldoras sobre una pista. Teclado: flechas, Inicio y Fin
 * (patrón tablist con foco itinerante); la pestaña activa se desplaza a la vista.
 */
export const LeagueTabs: React.FC<LeagueTabsProps> = ({ leagues, selected, onSelect }) => {
  const trackRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const active = trackRef.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    active?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [selected]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const i = leagues.findIndex((l) => l.name === selected);
    let next = -1;
    if (e.key === 'ArrowRight') next = (i + 1) % leagues.length;
    else if (e.key === 'ArrowLeft') next = (i - 1 + leagues.length) % leagues.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = leagues.length - 1;
    if (next < 0) return;
    e.preventDefault();
    onSelect(leagues[next].name);
    requestAnimationFrame(() =>
      trackRef.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus(),
    );
  };

  return (
    <div className="league-tabs">
      <div
        ref={trackRef}
        className="league-tabs__track"
        role="tablist"
        aria-label="Ligas"
        onKeyDown={onKeyDown}
      >
        {leagues.map((l) => {
          const active = selected === l.name;
          const logo = getLeagueLogo(l.name);
          return (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => onSelect(l.name)}
              className={`league-tabs__tab focus-ring${active ? ' is-active' : ''}`}
            >
              {logo ? (
                <span className="league-tabs__logo" aria-hidden>
                  <img src={logo} alt="" />
                </span>
              ) : (
                <span className="league-tabs__flag" aria-hidden>
                  {l.flag}
                </span>
              )}
              <span className="league-tabs__label">{l.name}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
