
export type TournamentStatus =
  | 'setup'
  | 'group_stage'
  | 'playoff'
  | 'completed'

export type TournamentPhase = 'group' | 'playoff'

export type RoundStatus = 'open' | 'closed'

export type MatchStatus = 'scheduled' | 'completed'

export type PairingMode =
  | 'random'
  | 'standings_order'
  | 'swiss'
  | 'manual'
  | 'playoff_reseeding'

export type PlayoffTeamCount = 2 | 4 | 8 | 16 | 32

export type Tournament = {
  id: string
  name: string
  participantCount: number
  playoffTeamCount: PlayoffTeamCount
  status: TournamentStatus
  createdAt: string
  updatedAt: string
}

export type Team = {
  id: string
  tournamentId: string
  name: string
}

export type Player = {
  id: string
  teamId: string
  name: string
}

export type Round = {
  id: string
  tournamentId: string
  phase: TournamentPhase
  number: number
  pairingMode: PairingMode
  status: RoundStatus
}

export type Match = {
    id: string
    roundId: string | null
    homeTeamId: string
    awayTeamId: string
    homeScore: number | null
    awayScore: number | null
    status: MatchStatus
  }

export type GoalEvent = {
  id: string
  matchId: string
  teamId: string
  playerId: string | null
  minute: number | null
}

export type PlayoffSeed = {
  tournamentId: string
  teamId: string
  seed: number
}

export type TournamentData = {
  tournament: Tournament
  teams: Team[]
  players: Player[]
  rounds: Round[]
  matches: Match[]
  goals: GoalEvent[]
  playoffSeeds: PlayoffSeed[]
  standingsHistory: RoundStandingSnapshot[]
}

export type TeamStanding = {
  teamId: string
  nazwa: string
  mecze: number
  zwyciestwa: number
  remisy: number
  porazki: number
  goleZdobyte: number
  goleStracone: number
  punkty: number
}

export type RoundStandingSnapshot = {
  id: string
  tournamentId: string
  roundId: string
  roundNumber: number
  createdAt: string
  standings: TeamStanding[]
}
