import { teamLogos } from '../lib/teamLogo';

interface DemoTeamStats {
  winPct: number;
  drawPct: number;
  lossPct: number;
  yellows: number;
  reds: number;
  corners: number;
  tacklesWon: number;
  shotsOnTarget: number;
  possessionAvg: number;
  foulsCommitted: number;
  clearances: number;
}

interface DemoPlayer {
  name: string;
  goals: number;
  assists: number;
  yellows: number;
  reds: number;
  matches: number;
}

interface DemoStanding {
  pos: number;
  team: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  gf: number;
  ga: number;
  gd: number;
  pts: number;
}

export const teamStats: Record<string, DemoTeamStats> = {
  'Real Madrid': { winPct: 78, drawPct: 15, lossPct: 7, yellows: 24, reds: 1, corners: 142, tacklesWon: 487, shotsOnTarget: 186, possessionAvg: 62, foulsCommitted: 289, clearances: 412 },
  'Barcelona': { winPct: 75, drawPct: 11, lossPct: 14, yellows: 28, reds: 2, corners: 138, tacklesWon: 521, shotsOnTarget: 172, possessionAvg: 65, foulsCommitted: 301, clearances: 398 },
  'Man City': { winPct: 82, drawPct: 14, lossPct: 4, yellows: 19, reds: 0, corners: 156, tacklesWon: 412, shotsOnTarget: 198, possessionAvg: 68, foulsCommitted: 245, clearances: 356 },
  'Liverpool': { winPct: 68, drawPct: 18, lossPct: 14, yellows: 25, reds: 1, corners: 112, tacklesWon: 501, shotsOnTarget: 142, possessionAvg: 54, foulsCommitted: 298, clearances: 412 },
  'Bayern Munich': { winPct: 85, drawPct: 7, lossPct: 8, yellows: 16, reds: 0, corners: 168, tacklesWon: 467, shotsOnTarget: 214, possessionAvg: 66, foulsCommitted: 234, clearances: 378 },
  // Valores default para el resto...
};

// Se rellena el resto con valores aproximados para evitar errores
Object.keys(teamLogos).forEach(team => {
  if (!teamStats[team]) {
    teamStats[team] = { winPct: 50, drawPct: 25, lossPct: 25, yellows: 20, reds: 1, corners: 100, tacklesWon: 450, shotsOnTarget: 130, possessionAvg: 50, foulsCommitted: 280, clearances: 390 };
  }
});

export const teamPlayers: Record<string, DemoPlayer[]> = {
  'Real Madrid': [
    { name: 'Karim Benzema', goals: 18, assists: 8, yellows: 2, reds: 0, matches: 24 },
    { name: 'Vinícius Jr.', goals: 12, assists: 6, yellows: 4, reds: 0, matches: 22 },
  ],
  'Barcelona': [
    { name: 'Robert Lewandowski', goals: 19, assists: 7, yellows: 3, reds: 0, matches: 23 },
    { name: 'Pedri', goals: 4, assists: 6, yellows: 2, reds: 0, matches: 22 },
  ],
};

export const standings: Record<string, DemoStanding[]> = {
  'La Liga': [
    { pos:1, team:'Real Madrid', played:28, wins:22, draws:4, losses:2, gf:68, ga:28, gd:40, pts:70 },
    { pos:2, team:'Barcelona', played:28, wins:21, draws:3, losses:4, gf:65, ga:31, gd:34, pts:66 },
    { pos:3, team:'Atletico Madrid', played:28, wins:13, draws:7, losses:8, gf:45, ga:38, gd:7, pts:46 },
  ],
  'Premier League': [
    { pos:1, team:'Man City', played:28, wins:23, draws:4, losses:1, gf:72, ga:22, gd:50, pts:73 },
    { pos:2, team:'Arsenal', played:28, wins:21, draws:3, losses:4, gf:68, ga:28, gd:40, pts:66 },
    { pos:3, team:'Liverpool', played:28, wins:19, draws:5, losses:4, gf:62, ga:32, gd:30, pts:62 },
  ],
  'Bundesliga': [
    { pos:1, team:'Bayern Munich', played:28, wins:24, draws:2, losses:2, gf:76, ga:25, gd:51, pts:74 },
    { pos:2, team:'Borussia Dortmund', played:28, wins:21, draws:3, losses:4, gf:68, ga:32, gd:36, pts:66 },
  ]
};
