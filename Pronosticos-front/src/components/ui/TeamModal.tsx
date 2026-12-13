import React, { useState, useEffect } from 'react';
import { X, Trophy, Activity } from 'lucide-react';
import { teamStats, teamPlayers } from '../../data/mockData';
import { getTeamLogo } from '../../lib/teamLogo';
import { TeamCrest } from './TeamCrest';

interface TeamModalProps {
  isOpen: boolean;
  onClose: () => void;
  teamName: string;
}

export const TeamModal: React.FC<TeamModalProps> = (props) =>
  props.isOpen ? <OpenTeamModal {...props} key={props.teamName} /> : null;

const OpenTeamModal: React.FC<TeamModalProps> = ({ isOpen, onClose, teamName }) => {
  const [activeTab, setActiveTab] = useState<'stats' | 'players'>('stats');

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const stats = teamStats[teamName];
  const players = teamPlayers[teamName] || [];
  const logo = getTeamLogo(teamName);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 modal-backdrop" onClick={onClose}>
      <div
        className="modal-panel w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh] fade-in"
        style={{ animationDuration: '0.25s' }}
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={teamName}
      >
        <div className="panel-band px-5 py-4 flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <TeamCrest src={logo} name={teamName} size={48} rounded="lg" />
            <div className="min-w-0">
              <h2 className="truncate font-semibold" style={{ color: 'var(--text)', fontSize: 'var(--text-card-title-size)' }}>{teamName}</h2>
              <p className="text-meta">Estadísticas de demostración</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="icon-btn -mr-2" aria-label="Cerrar">
            <X size={20} aria-hidden />
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {stats ? (
            <>
              <div
                className="mb-5 p-4"
                style={{
                  background: 'var(--surface-2)',
                  border: '1px solid var(--line)',
                  borderRadius: 'var(--radius-lg)',
                }}
              >
                <h3 className="text-eyebrow mb-3 flex items-center gap-2">
                  <Trophy size={14} aria-hidden /> Distribución de resultados
                </h3>
                <div
                  className="flex h-2.5 rounded-full overflow-hidden mb-3 gap-0.5"
                  style={{ background: 'var(--track)' }}
                >
                  <div style={{ width: `${stats.winPct}%`, background: 'var(--value)' }} title="Victorias" />
                  <div style={{ width: `${stats.drawPct}%`, background: 'var(--text-dim)' }} title="Empates" />
                  <div style={{ width: `${stats.lossPct}%`, background: 'var(--danger)' }} title="Derrotas" />
                </div>
                <div className="flex justify-between text-meta font-semibold flex-wrap gap-2">
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: 'var(--value)' }} />
                    {stats.winPct}% Victorias
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: 'var(--text-dim)' }} />
                    {stats.drawPct}% Empates
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full" style={{ background: 'var(--danger)' }} />
                    {stats.lossPct}% Derrotas
                  </span>
                </div>
              </div>

              <div className="tabs-underline mb-4" role="tablist" aria-label="Secciones del equipo" style={{ paddingInline: 0 }}>
                {(
                  [
                    { id: 'stats' as const, label: 'Estadísticas' },
                    { id: 'players' as const, label: 'Jugadores' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={activeTab === tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className="tabs-underline__tab"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {activeTab === 'stats' && (
                <div className="stack-dense" style={{ gap: 'var(--space-4)' }}>
                  <h3 className="text-eyebrow flex items-center gap-2">
                    <Activity size={14} aria-hidden /> Rendimiento en campo
                  </h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <StatCard label="Posesión" value={`${stats.possessionAvg}%`} />
                    <StatCard label="Tiros a puerta" value={stats.shotsOnTarget} />
                    <StatCard label="Balones recup." value={stats.tacklesWon} />
                    <StatCard label="Despejes" value={stats.clearances} muted />
                  </div>

                  <h3 className="text-eyebrow">Disciplina y balón parado</h3>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    <StatCard label="Corners" value={stats.corners} />
                    <StatCard label="Faltas" value={stats.foulsCommitted} />
                    <StatCard label="Amarillas" value={stats.yellows} />
                    <StatCard label="Rojas" value={stats.reds} danger />
                  </div>
                </div>
              )}

              {activeTab === 'players' && (
                <div className="stack-dense">
                  {players.length > 0 ? (
                    players.map((p, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-3 px-3 py-2.5"
                        style={{
                          background: 'var(--surface-2)',
                          border: '1px solid var(--line)',
                          borderRadius: 'var(--radius-md)',
                        }}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="font-semibold text-sm truncate" style={{ color: 'var(--text)' }}>
                            {p.name}
                          </p>
                          <p className="text-meta">PJ: {p.matches}</p>
                        </div>
                        <div className="flex gap-4 text-sm flex-shrink-0">
                          <div className="text-center">
                            <p className="text-meta uppercase" style={{ fontSize: 'var(--text-label-size)' }}>
                              Goles
                            </p>
                            <p className="font-bold text-mono" style={{ color: 'var(--text)' }}>
                              {p.goals}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-meta uppercase" style={{ fontSize: 'var(--text-label-size)' }}>
                              Asist
                            </p>
                            <p className="font-bold text-mono" style={{ color: 'var(--text)' }}>
                              {p.assists}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-meta uppercase" style={{ fontSize: 'var(--text-label-size)' }}>
                              Tar
                            </p>
                            <p className="font-bold text-mono" style={{ color: 'var(--text)' }}>
                              {p.yellows + p.reds}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      <p className="text-meta">No hay datos de jugadores para {teamName}.</p>
                    </div>
                  )}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <p className="text-meta">No hay estadísticas disponibles para {teamName}.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const StatCard: React.FC<{
  label: string;
  value: string | number;
  muted?: boolean;
  danger?: boolean;
}> = ({ label, value, muted, danger }) => (
  <div
    className="text-center px-3 py-3"
    style={{
      background: 'var(--surface-2)',
      border: '1px solid var(--line)',
      borderRadius: 'var(--radius-md)',
    }}
  >
    <p className="font-semibold mb-1" style={{ fontSize: 'var(--text-label-size)', color: 'var(--text-muted)' }}>
      {label}
    </p>
    <p
      className="text-xl font-bold text-mono"
      style={{ color: danger ? 'var(--danger)' : muted ? 'var(--text-muted)' : 'var(--text)' }}
    >
      {value}
    </p>
  </div>
);
