export const leaguesList = [
  { name:'La Liga', flag:'🇪🇸', id:'la-liga', apiId: 140 },
  { name:'Premier League', flag:'🏴', id:'premier-league', apiId: 39 },
  { name:'Serie A', flag:'🇮🇹', id:'serie-a', apiId: 135 },
  { name:'Bundesliga', flag:'🇩🇪', id:'bundesliga', apiId: 78 },
  { name:'Ligue 1', flag:'🇫🇷', id:'ligue-1', apiId: 61 },
];

export function apiIdForLeague(name: string): number {
  return leaguesList.find((league) => league.name === name)?.apiId ?? 140;
}

