import { useState } from 'react';
import './App.css';
import type {
  Team,
  Match,
  Tournament,
  TeamStanding,
  Round,
  TournamentData,
  PlayoffTeamCount,
  RoundStandingSnapshot,
} from './types';

type AutomaticPairingMode = 'random' | 'standings_order' | 'swiss';

type MatchPair = {
  homeTeamId: string;
  awayTeamId: string;
};

function getPairKey(teamAId: string, teamBId: string) {
  return [teamAId, teamBId].sort().join('::');
}

function createAutomaticPairings(
  teams: Team[],
  standings: TeamStanding[],
  previousRoundMatches: Match[],
  previousByeTeamIds: Set<string>,
  mode: AutomaticPairingMode
): { pairs: MatchPair[]; byeTeamId: string | null } {
  const teamById = new Map(teams.map((team) => [team.id, team]));
  const orderedTeams = standings
    .map((standing) => teamById.get(standing.teamId))
    .filter((team): team is Team => Boolean(team));

  // W trybie losowym mieszamy kolejność wszystkich drużyn przed dobieraniem par.
  if (mode === 'random') {
    for (let i = orderedTeams.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [orderedTeams[i], orderedTeams[j]] = [orderedTeams[j], orderedTeams[i]];
    }
  }

  const rankByTeamId = new Map(
    standings.map((standing, index) => [standing.teamId, index])
  );
  const pointsByTeamId = new Map(
    standings.map((standing) => [standing.teamId, standing.punkty])
  );
  const previousPairKeys = new Set(
    previousRoundMatches.map((match) =>
      getPairKey(match.homeTeamId, match.awayTeamId)
    )
  );

  let byeTeamId: string | null = null;
  const teamsToPair = [...orderedTeams];

  if (teamsToPair.length % 2 !== 0) {
    let byeCandidate: Team;

    if (mode === 'random') {
      // Losowa pauza, ale w pierwszej kolejności wybieramy drużynę,
      // która nie pauzowała w bezpośrednio poprzedniej kolejce.
      const candidatesWithoutPreviousBye = teamsToPair.filter(
        (team) => !previousByeTeamIds.has(team.id)
      );
      const candidates = candidatesWithoutPreviousBye.length > 0
        ? candidatesWithoutPreviousBye
        : teamsToPair;
      byeCandidate = candidates[Math.floor(Math.random() * candidates.length)];
    } else {
      // W pozostałych trybach pauzuje najniżej sklasyfikowana drużyna,
      // która nie miała pauzy w poprzedniej kolejce.
      byeCandidate = [...teamsToPair]
        .reverse()
        .find((team) => !previousByeTeamIds.has(team.id)) ?? teamsToPair[teamsToPair.length - 1];
    }

    byeTeamId = byeCandidate.id;
    teamsToPair.splice(
      teamsToPair.findIndex((team) => team.id === byeCandidate.id),
      1
    );
  }

  const memo = new Map<string, MatchPair[] | null>();

  function findPairing(remainingTeams: Team[]): MatchPair[] | null {
    if (remainingTeams.length === 0) return [];

    const memoKey = remainingTeams.map((team) => team.id).join('|');
    if (memo.has(memoKey)) return memo.get(memoKey) ?? null;

    const firstTeam = remainingTeams[0];
    const firstRank = rankByTeamId.get(firstTeam.id) ?? 0;
    const firstPoints = pointsByTeamId.get(firstTeam.id) ?? 0;

    const candidates = remainingTeams.slice(1);

    if (mode === 'random') {
      // Losujemy kolejność możliwych przeciwników. Dalej odrzucamy pary
      // z poprzedniej kolejki i szukamy innego poprawnego układu.
      for (let i = candidates.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
      }
    } else {
      candidates.sort((teamA, teamB) => {
        const rankA = rankByTeamId.get(teamA.id) ?? 0;
        const rankB = rankByTeamId.get(teamB.id) ?? 0;

        if (mode === 'standings_order') {
          return (
            Math.abs(rankA - firstRank) - Math.abs(rankB - firstRank) ||
            rankA - rankB
          );
        }

        // System szwajcarski: najpierw przeciwnicy z taką samą liczbą punktów.
        // W obrębie grupy punktowej najwyższe miejsce łączy się z niższym.
        const pointsA = pointsByTeamId.get(teamA.id) ?? 0;
        const pointsB = pointsByTeamId.get(teamB.id) ?? 0;
        const differenceA = Math.abs(firstPoints - pointsA);
        const differenceB = Math.abs(firstPoints - pointsB);

        if (differenceA !== differenceB) return differenceA - differenceB;
        if (differenceA === 0 && differenceB === 0) return rankB - rankA;
        return (
          Math.abs(rankA - firstRank) - Math.abs(rankB - firstRank) ||
          rankA - rankB
        );
      });
    }

    for (const opponent of candidates) {
      if (previousPairKeys.has(getPairKey(firstTeam.id, opponent.id))) {
        continue;
      }

      const remainingAfterPair = remainingTeams.filter(
        (team) => team.id !== firstTeam.id && team.id !== opponent.id
      );
      const nextPairs = findPairing(remainingAfterPair);

      if (nextPairs !== null) {
        const result = [
          { homeTeamId: firstTeam.id, awayTeamId: opponent.id },
          ...nextPairs,
        ];
        memo.set(memoKey, result);
        return result;
      }
    }

    memo.set(memoKey, null);
    return null;
  }

  let pairs = findPairing(teamsToPair);

  // Dla dwóch drużyn rewanż jest nieunikniony. Dla większej liczby drużyn
  // algorytm szuka układu, który nie powtarza par z bezpośrednio poprzedniej kolejki.
  if (pairs === null) {
    pairs = [];
    for (let index = 0; index + 1 < teamsToPair.length; index += 2) {
      pairs.push({
        homeTeamId: teamsToPair[index].id,
        awayTeamId: teamsToPair[index + 1].id,
      });
    }
  }

  return { pairs, byeTeamId };
}

function getPlayoffWinnerTeamId(match: Match): string | null {
  if (match.homeScore === null || match.awayScore === null) return null;

  if (match.homeScore > match.awayScore) return match.homeTeamId;
  if (match.awayScore > match.homeScore) return match.awayTeamId;

  if (
    Number.isInteger(match.homePenaltyScore) &&
    Number.isInteger(match.awayPenaltyScore) &&
    match.homePenaltyScore !== match.awayPenaltyScore
  ) {
    return match.homePenaltyScore! > match.awayPenaltyScore!
      ? match.homeTeamId
      : match.awayTeamId;
  }

  // Backward compatibility for matches created by the previous version,
  // where the winner was selected manually without storing the penalty score.
  if (match.winnerTeamId === match.homeTeamId || match.winnerTeamId === match.awayTeamId) {
    return match.winnerTeamId;
  }

  return null;
}

function getPlayoffRoundLabel(teamCount: number): string {
  switch (teamCount) {
    case 32:
      return '1/16 finału';
    case 16:
      return '1/8 finału';
    case 8:
      return 'Ćwierćfinały';
    case 4:
      return 'Półfinały';
    case 2:
      return 'Finał';
    default:
      return `Runda playoff (${teamCount} drużyn)`;
  }
}

function App() {
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    () => crypto.randomUUID()
  );
  const [selectedRoundId, setSelectedRoundId] = useState('');
  const [trybPierwszejKolejki, setTrybPierwszejKolejki] =
    useState<'random' | 'manual'>('random');
  const [trybKolejnychKolejek, setTrybKolejnychKolejek] = useState<
    AutomaticPairingMode | 'manual'
  >('swiss');
  const [wynikiEdycji, setWynikiEdycji] = useState<
    Record<string, { gospodarze: string; goscie: string; karneGospodarze: string; karneGoscie: string }>
  >({});

  const [turnieje, setTurnieje] = useState<TournamentData[]>(() => {
    const teraz = new Date().toISOString();

    return [
      {
        tournament: {
          id: selectedTournamentId,
          name: 'Nowy turniej',
          participantCount: 2,
          playoffTeamCount: 2,
          status: 'setup',
          createdAt: teraz,
          updatedAt: teraz,
        },
        teams: [],
        players: [],
        rounds: [],
        matches: [],
        goals: [],
        playoffSeeds: [],
        standingsHistory: [],
      },
    ];
  });

  const aktywneDane = turnieje.find(
    (dane) => dane.tournament.id === selectedTournamentId
  )!;

  const turniej = aktywneDane.tournament;
  const druzyny = aktywneDane.teams;
  const mecze = aktywneDane.matches;
  const rundy = aktywneDane.rounds;
  const meczeGrupowe = mecze.filter((mecz) =>
    rundy.some((kolejka) => kolejka.id === mecz.roundId && kolejka.phase === 'group')
  );
  const rundyPlayoff = rundy
    .filter((kolejka) => kolejka.phase === 'playoff')
    .sort((a, b) => a.number - b.number);
  const ostatniaRundaPlayoff = rundyPlayoff[rundyPlayoff.length - 1] ?? null;
  const meczeOstatniejRundyPlayoff = ostatniaRundaPlayoff
    ? mecze.filter((mecz) => mecz.roundId === ostatniaRundaPlayoff.id)
    : [];
  const zwyciezcyOstatniejRundyPlayoff = meczeOstatniejRundyPlayoff
    .map(getPlayoffWinnerTeamId)
    .filter((teamId): teamId is string => Boolean(teamId));

  const aktywnaKolejka = rundy.find(
    (kolejka) => kolejka.id === selectedRoundId
  ) ?? null;

  const otwartaKolejkaGrupowa = rundy.find(
    (kolejka) => kolejka.phase === 'group' && kolejka.status === 'open'
  ) ?? null;

  const meczeAktywnejKolejki = aktywnaKolejka
    ? mecze.filter((mecz) => mecz.roundId === aktywnaKolejka.id)
    : [];

  const druzynyZajeteWAktywnejKolejce = new Set(
    meczeAktywnejKolejki.flatMap((mecz) => [mecz.homeTeamId, mecz.awayTeamId])
  );

  const czyAutomatyczneParowanie = Boolean(
    aktywnaKolejka &&
    ['random', 'standings_order', 'swiss'].includes(aktywnaKolejka.pairingMode)
  );

  const druzynyPauzujace = czyAutomatyczneParowanie
    ? druzyny.filter((druzyna) => !druzynyZajeteWAktywnejKolejce.has(druzyna.id))
    : [];

  const poprzedniaKolejkaGrupowa = aktywnaKolejka
    ? rundy
        .filter(
          (kolejka) =>
            kolejka.phase === 'group' &&
            kolejka.number < aktywnaKolejka.number
        )
        .sort((a, b) => b.number - a.number)[0] ?? null
    : null;

  const poprzednieMeczeGrupowe = poprzedniaKolejkaGrupowa
    ? mecze.filter((mecz) => mecz.roundId === poprzedniaKolejkaGrupowa.id)
    : [];

  function czyBezposredniRewanz(teamAId: string, teamBId: string) {
    if (!teamAId || !teamBId || druzyny.length <= 2) return false;

    return poprzednieMeczeGrupowe.some(
      (mecz) =>
        (mecz.homeTeamId === teamAId && mecz.awayTeamId === teamBId) ||
        (mecz.homeTeamId === teamBId && mecz.awayTeamId === teamAId)
    );
  }

  const czyAktywnaRundaPlayoff = aktywnaKolejka?.phase === 'playoff';

  const moznaZamknacAktywnaKolejke = Boolean(
    aktywnaKolejka &&
    aktywnaKolejka.phase === 'group' &&
    aktywnaKolejka.status === 'open' &&
    meczeAktywnejKolejki.length > 0 &&
    meczeAktywnejKolejki.every(
      (mecz) =>
        mecz.status === 'completed' &&
        mecz.homeScore !== null &&
        mecz.awayScore !== null
    )
  );

  const moznaZamknacAktywnaRundePlayoff = Boolean(
    aktywnaKolejka &&
    aktywnaKolejka.phase === 'playoff' &&
    aktywnaKolejka.status === 'open' &&
    meczeAktywnejKolejki.length > 0 &&
    meczeAktywnejKolejki.every(
      (mecz) =>
        mecz.status === 'completed' &&
        getPlayoffWinnerTeamId(mecz) !== null
    )
  );

  const moznaUtworzycPierwszaRundePlayoff =
    turniej.status === 'playoff' &&
    rundyPlayoff.length === 0 &&
    aktywneDane.playoffSeeds.length === turniej.playoffTeamCount;

  const moznaUtworzycKolejnaRundePlayoff =
    turniej.status === 'playoff' &&
    Boolean(ostatniaRundaPlayoff) &&
    ostatniaRundaPlayoff?.status === 'closed' &&
    zwyciezcyOstatniejRundyPlayoff.length === meczeOstatniejRundyPlayoff.length &&
    zwyciezcyOstatniejRundyPlayoff.length >= 2;

  const kolejkiGrupowe = rundy
    .filter((kolejka) => kolejka.phase === 'group')
    .sort((a, b) => a.number - b.number);

  const wszystkieKolejkiGrupoweZamkniete =
    kolejkiGrupowe.length > 0 &&
    kolejkiGrupowe.every((kolejka) => kolejka.status === 'closed') &&
    !otwartaKolejkaGrupowa;

  const moznaZakonczycFazeGrupowa =
    turniej.status === 'group_stage' &&
    wszystkieKolejkiGrupoweZamkniete &&
    druzyny.length >= turniej.playoffTeamCount;

  const moznaZakonczycTurniej =
    turniej.status === 'group_stage' &&
    wszystkieKolejkiGrupoweZamkniete &&
    druzyny.length > 0;

  const [nazwa, setNazwa] = useState('');
  const [nazwaNowegoTurnieju, setNazwaNowegoTurnieju] = useState('');
  const [liczbaDruzynNowegoTurnieju, setLiczbaDruzynNowegoTurnieju] = useState(2);
  const [liczbaDruzynInput, setLiczbaDruzynInput] = useState('2');
  const [komunikatLiczbyDruzyn, setKomunikatLiczbyDruzyn] = useState('');
  const [playoffNowegoTurnieju, setPlayoffNowegoTurnieju] =
    useState<PlayoffTeamCount>(2);

  const dostepneLiczbyPlayoff: PlayoffTeamCount[] = [2, 4, 8, 16, 32].filter(
    (liczba) => liczba <= liczbaDruzynNowegoTurnieju
  ) as PlayoffTeamCount[];

  const [gospodarz, setGospodarz] = useState('');
  const [gosc, setGosc] = useState('');
  const [goleGospodarzy, setGoleGospodarzy] = useState('');
  const [goleGosci, setGoleGosci] = useState('');

  function aktualizujAktywnyTurniej(
    aktualizacja: (dane: TournamentData) => TournamentData
  ) {
    setTurnieje((poprzednie) =>
      poprzednie.map((dane) =>
        dane.tournament.id === selectedTournamentId
          ? aktualizacja(dane)
          : dane
      )
    );
  }

  function setTurniej(
    aktualizator:
      | Tournament
      | ((poprzedni: Tournament) => Tournament)
  ) {
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      tournament:
        typeof aktualizator === 'function'
          ? aktualizator(dane.tournament)
          : aktualizator,
    }));
  }

  function setDruzyny(
    aktualizator: Team[] | ((poprzednie: Team[]) => Team[])
  ) {
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      teams:
        typeof aktualizator === 'function'
          ? aktualizator(dane.teams)
          : aktualizator,
    }));
  }

  function setMecze(
    aktualizator: Match[] | ((poprzednie: Match[]) => Match[])
  ) {
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      matches:
        typeof aktualizator === 'function'
          ? aktualizator(dane.matches)
          : aktualizator,
    }));
  }

  function setRundy(
    aktualizator: Round[] | ((poprzednie: Round[]) => Round[])
  ) {
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      rounds:
        typeof aktualizator === 'function'
          ? aktualizator(dane.rounds)
          : aktualizator,
    }));
  }

  function dodajTurniej() {
    const nowaNazwa = nazwaNowegoTurnieju.trim();

    if (!nowaNazwa) return;

    const teraz = new Date().toISOString();
    const nowyId = crypto.randomUUID();

    const nowyTurniej: TournamentData = {
      tournament: {
        id: nowyId,
        name: nowaNazwa,
        participantCount: liczbaDruzynNowegoTurnieju,
        playoffTeamCount: playoffNowegoTurnieju,
        status: 'setup',
        createdAt: teraz,
        updatedAt: teraz,
      },
      teams: [],
      players: [],
      rounds: [],
      matches: [],
      goals: [],
      playoffSeeds: [],
      standingsHistory: [],
    };

    setTurnieje((poprzednie) => [...poprzednie, nowyTurniej]);
    setSelectedTournamentId(nowyId);
    setSelectedRoundId('');
    setNazwaNowegoTurnieju('');
    setNazwa('');
    setGospodarz('');
    setGosc('');
    setGoleGospodarzy('');
    setGoleGosci('');
  }

  function wybierzTurniej(id: string) {
    setSelectedTournamentId(id);
    setSelectedRoundId('');
    setWynikiEdycji({});
    setNazwa('');
    setGospodarz('');
    setGosc('');
    setGoleGospodarzy('');
    setGoleGosci('');
  }

  function dodajKolejke() {
    if (druzyny.length < 2) return;
    if (turniej.status === 'playoff' || turniej.status === 'completed') return;
    if (otwartaKolejkaGrupowa) return;

    const kolejkiGrupowe = rundy
      .filter((kolejka) => kolejka.phase === 'group')
      .sort((a, b) => a.number - b.number);
    const czyPierwszaKolejka = kolejkiGrupowe.length === 0;
    const poprzedniaKolejka = kolejkiGrupowe[kolejkiGrupowe.length - 1] ?? null;
    const numerKolejki = (poprzedniaKolejka?.number ?? 0) + 1;

    const trybParowania = czyPierwszaKolejka
      ? trybPierwszejKolejki
      : trybKolejnychKolejek;

    const teraz = new Date().toISOString();
    const nowaKolejka: Round = {
      id: crypto.randomUUID(),
      tournamentId: turniej.id,
      phase: 'group',
      number: numerKolejki,
      pairingMode: trybParowania,
      status: 'open',
    };

    if (trybParowania !== 'manual') {
      const poprzednieMecze = poprzedniaKolejka
        ? mecze.filter((mecz) => mecz.roundId === poprzedniaKolejka.id)
        : [];
      const druzynyZagranePoprzednio = new Set(
        poprzednieMecze.flatMap((mecz) => [mecz.homeTeamId, mecz.awayTeamId])
      );
      const druzynyPauzujacePoprzednio = new Set(
        druzyny
          .filter((druzyna) => !druzynyZagranePoprzednio.has(druzyna.id))
          .map((druzyna) => druzyna.id)
      );

      const wynikParowania = createAutomaticPairings(
        druzyny,
        tabela,
        poprzednieMecze,
        druzynyPauzujacePoprzednio,
        trybParowania
      );
      const nowePary = wynikParowania.pairs;

      const noweMecze: Match[] = nowePary.map((para) => ({
        id: crypto.randomUUID(),
        roundId: nowaKolejka.id,
        homeTeamId: para.homeTeamId,
        awayTeamId: para.awayTeamId,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
      }));

      setMecze((poprzednie) => [...poprzednie, ...noweMecze]);
    }

    setRundy((poprzednie) => [...poprzednie, nowaKolejka]);
    setSelectedRoundId(nowaKolejka.id);
    setTurniej((aktualnyTurniej) => ({
      ...aktualnyTurniej,
      status: 'group_stage',
      updatedAt: teraz,
    }));

    setGospodarz('');
    setGosc('');
    setGoleGospodarzy('');
    setGoleGosci('');
    setWynikiEdycji({});
  }

  function wybierzKolejke(id: string) {
    setSelectedRoundId(id);
    setWynikiEdycji({});
    setGospodarz('');
    setGosc('');
    setGoleGospodarzy('');
    setGoleGosci('');
  }

  function zatwierdzLiczbeDruzynNowegoTurnieju() {
    const wpisanaWartosc = liczbaDruzynInput.trim();
    let liczba = Number(wpisanaWartosc);
    let komunikat = '';

    if (!wpisanaWartosc || !Number.isFinite(liczba) || liczba < 2) {
      liczba = 2;
      komunikat = 'Za mała liczba drużyn. Minimalna liczba to 2.';
    } else if (liczba > 50) {
      liczba = 50;
      komunikat = 'Za duża liczba drużyn. Maksymalna liczba to 50.';
    } else if (!Number.isInteger(liczba)) {
      liczba = Math.round(liczba);
      komunikat = 'Liczba drużyn musi być całkowita. Wartość została zaokrąglona.';
    }

    setLiczbaDruzynNowegoTurnieju(liczba);
    setLiczbaDruzynInput(String(liczba));
    setKomunikatLiczbyDruzyn(komunikat);

    if (playoffNowegoTurnieju > liczba) {
      const dostepne = [2, 4, 8, 16, 32].filter((opcja) => opcja <= liczba);
      setPlayoffNowegoTurnieju(
        dostepne[dostepne.length - 1] as PlayoffTeamCount
      );
    }
  }

  function dodajDruzyne() {
    const nowaNazwa = nazwa.trim();
  
    if (rundy.length > 0) return;
    if (!nowaNazwa) return;
    if (druzyny.length >= turniej.participantCount) return;
  
    if (
      druzyny.some(
        (d) => d.name.toLowerCase() === nowaNazwa.toLowerCase()
      )
    ) return;
  
    setDruzyny([
      ...druzyny,
      {
        id: crypto.randomUUID(),
        tournamentId: turniej.id,
        name: nowaNazwa,
      },
    ]);

    setTurniej((aktualnyTurniej) => ({
      ...aktualnyTurniej,
      updatedAt: new Date().toISOString(),
    }));
  
    setNazwa('');
  }

  function usunDruzyne(druzynaId: string) {
    if (rundy.length > 0) return;

    setDruzyny(druzyny.filter((d) => d.id !== druzynaId));
  
    setMecze(
      mecze.filter(
        (m) =>
          m.homeTeamId !== druzynaId &&
          m.awayTeamId !== druzynaId
      )
    );
  
    if (gospodarz === druzynaId) setGospodarz('');
    if (gosc === druzynaId) setGosc('');
  }

  function dodajMecz() {
    if (!aktywnaKolejka || aktywnaKolejka.status !== 'open') return;
    if (aktywnaKolejka.phase !== 'group') return;
    if (aktywnaKolejka.pairingMode !== 'manual') return;
    if (!gospodarz || !gosc || gospodarz === gosc) return;
    if (druzynyZajeteWAktywnejKolejce.has(gospodarz)) return;
    if (druzynyZajeteWAktywnejKolejce.has(gosc)) return;
    if (czyBezposredniRewanz(gospodarz, gosc)) return;
    if (goleGospodarzy.trim() === '' || goleGosci.trim() === '') return;

    const wynikGospodarzy = Number(goleGospodarzy);
    const wynikGosci = Number(goleGosci);

    if (
      !Number.isInteger(wynikGospodarzy) ||
      !Number.isInteger(wynikGosci) ||
      wynikGospodarzy < 0 ||
      wynikGosci < 0
    ) return;

    setMecze((poprzednie) => [
      ...poprzednie,
      {
        id: crypto.randomUUID(),
        roundId: aktywnaKolejka.id,
        homeTeamId: gospodarz,
        awayTeamId: gosc,
        homeScore: wynikGospodarzy,
        awayScore: wynikGosci,
        status: 'completed',
      },
    ]);

    setTurniej((aktualnyTurniej) => ({
      ...aktualnyTurniej,
      updatedAt: new Date().toISOString(),
    }));

    setGospodarz('');
    setGosc('');
    setGoleGospodarzy('');
    setGoleGosci('');
  }

  function zmienWynikEdycji(
    mecz: Match,
    pole: 'gospodarze' | 'goscie' | 'karneGospodarze' | 'karneGoscie',
    wartosc: string
  ) {
    setWynikiEdycji((poprzednie) => {
      const obecnyWynik = poprzednie[mecz.id] ?? {
        gospodarze: mecz.homeScore === null ? '' : String(mecz.homeScore),
        goscie: mecz.awayScore === null ? '' : String(mecz.awayScore),
        karneGospodarze: mecz.homePenaltyScore == null ? '' : String(mecz.homePenaltyScore),
        karneGoscie: mecz.awayPenaltyScore == null ? '' : String(mecz.awayPenaltyScore),
      };

      return {
        ...poprzednie,
        [mecz.id]: {
          ...obecnyWynik,
          [pole]: wartosc,
        },
      };
    });
  }

  function zapiszWynik(meczId: string) {
    if (!aktywnaKolejka || aktywnaKolejka.status !== 'open') return;

    const mecz = mecze.find(
      (pozycja) => pozycja.id === meczId && pozycja.roundId === aktywnaKolejka.id
    );
    if (!mecz) return;

    const wpisanyWynik = wynikiEdycji[meczId] ?? {
      gospodarze: mecz.homeScore === null ? '' : String(mecz.homeScore),
      goscie: mecz.awayScore === null ? '' : String(mecz.awayScore),
      karneGospodarze: mecz.homePenaltyScore == null ? '' : String(mecz.homePenaltyScore),
      karneGoscie: mecz.awayPenaltyScore == null ? '' : String(mecz.awayPenaltyScore),
    };

    if (wpisanyWynik.gospodarze.trim() === '' || wpisanyWynik.goscie.trim() === '') {
      return;
    }

    const wynikGospodarzy = Number(wpisanyWynik.gospodarze);
    const wynikGosci = Number(wpisanyWynik.goscie);

    if (
      !Number.isInteger(wynikGospodarzy) ||
      !Number.isInteger(wynikGosci) ||
      wynikGospodarzy < 0 ||
      wynikGosci < 0
    ) return;

    const czyPlayoff = aktywnaKolejka.phase === 'playoff';
    const czyRemis = wynikGospodarzy === wynikGosci;
    let karneGospodarzy: number | null = null;
    let karneGosci: number | null = null;
    let zwyciezca: string | null = null;

    if (czyPlayoff && czyRemis) {
      if (
        wpisanyWynik.karneGospodarze.trim() === '' ||
        wpisanyWynik.karneGoscie.trim() === ''
      ) return;

      karneGospodarzy = Number(wpisanyWynik.karneGospodarze);
      karneGosci = Number(wpisanyWynik.karneGoscie);

      if (
        !Number.isInteger(karneGospodarzy) ||
        !Number.isInteger(karneGosci) ||
        karneGospodarzy < 0 ||
        karneGosci < 0 ||
        karneGospodarzy === karneGosci
      ) return;

      zwyciezca = karneGospodarzy > karneGosci
        ? mecz.homeTeamId
        : mecz.awayTeamId;
    }

    setMecze((poprzednie) =>
      poprzednie.map((pozycja) =>
        pozycja.id === meczId
          ? {
              ...pozycja,
              homeScore: wynikGospodarzy,
              awayScore: wynikGosci,
              homePenaltyScore: karneGospodarzy,
              awayPenaltyScore: karneGosci,
              winnerTeamId: zwyciezca,
              status: 'completed',
            }
          : pozycja
      )
    );

    setTurniej((aktualnyTurniej) => ({
      ...aktualnyTurniej,
      updatedAt: new Date().toISOString(),
    }));
  }

  const tabela: TeamStanding[] = druzyny.map((druzyna) => {
  const statystyki = {
    teamId: druzyna.id,
    nazwa: druzyna.name,
    mecze: 0,
    zwyciestwa: 0,
    remisy: 0,
    porazki: 0,
    goleZdobyte: 0,
    goleStracone: 0,
    punkty: 0,
    roznicaBramkowa: 0,
    punktyBezposrednie: 0,
    procentWygranychPrzeciwnikow: 0,
  };

  for (const mecz of meczeGrupowe) {
    if (
      mecz.status !== 'completed' ||
      mecz.homeScore === null ||
      mecz.awayScore === null
    ) continue;
  
    if (
      mecz.homeTeamId !== druzyna.id &&
      mecz.awayTeamId !== druzyna.id
    ) continue;
  
    statystyki.mecze++;
  
    if (mecz.homeTeamId === druzyna.id) {
      statystyki.goleZdobyte += mecz.homeScore;
      statystyki.goleStracone += mecz.awayScore;
    } else {
      statystyki.goleZdobyte += mecz.awayScore;
      statystyki.goleStracone += mecz.homeScore;
    }
  
    if (mecz.homeScore === mecz.awayScore) {
      statystyki.remisy++;
      statystyki.punkty++;
    } else {
      const wygralGospodarz = mecz.homeScore > mecz.awayScore;
  
      const wygralaDruzyna =
        (mecz.homeTeamId === druzyna.id && wygralGospodarz) ||
        (mecz.awayTeamId === druzyna.id && !wygralGospodarz);
  
      if (wygralaDruzyna) {
        statystyki.zwyciestwa++;
        statystyki.punkty += 3;
      } else {
        statystyki.porazki++;
      }
    }
  }

  return statystyki;
});

  const roznicaBramkowa = (d: (typeof tabela)[number]) =>
    d.goleZdobyte - d.goleStracone;

    function punktyHeadToHead(teamId: string, grupa: typeof tabela) {
      const zespoly = new Set(grupa.map((d) => d.teamId));
      let punkty = 0;
    
      for (const mecz of meczeGrupowe) {
        if (
          mecz.status !== 'completed' ||
          mecz.homeScore === null ||
          mecz.awayScore === null
        ) continue;
    
        if (
          !zespoly.has(mecz.homeTeamId) ||
          !zespoly.has(mecz.awayTeamId)
        ) continue;
    
        if (mecz.homeTeamId !== teamId && mecz.awayTeamId !== teamId) {
          continue;
        }
    
        if (mecz.homeScore === mecz.awayScore) {
          punkty++;
        } else {
          const wygralGospodarz = mecz.homeScore > mecz.awayScore;
    
          const wygralaDruzyna =
            (mecz.homeTeamId === teamId && wygralGospodarz) ||
            (mecz.awayTeamId === teamId && !wygralGospodarz);
    
          if (wygralaDruzyna) punkty += 3;
        }
      }
    
      return punkty;
    }

    function procentWygranychPrzeciwnikow(teamId: string) {
      const przeciwnicy = [
        ...new Set(
          meczeGrupowe
            .filter(
              (m) =>
                m.status === 'completed' &&
                m.homeScore !== null &&
                m.awayScore !== null &&
                (m.homeTeamId === teamId || m.awayTeamId === teamId)
            )
            .map((m) =>
              m.homeTeamId === teamId ? m.awayTeamId : m.homeTeamId
            )
        ),
      ];
    
      if (przeciwnicy.length === 0) return 0;
    
      const procenty = przeciwnicy.map((przeciwnik) => {
        const meczePrzeciwnika = meczeGrupowe.filter(
          (m) =>
            m.status === 'completed' &&
            m.homeScore !== null &&
            m.awayScore !== null &&
            (m.homeTeamId === przeciwnik || m.awayTeamId === przeciwnik) &&
            m.homeTeamId !== teamId &&
            m.awayTeamId !== teamId
        );
    
        if (meczePrzeciwnika.length === 0) return 0;
    
        let wygrane = 0;
        let remisy = 0;
    
        for (const m of meczePrzeciwnika) {
          const goleA =
            m.homeTeamId === przeciwnik ? m.homeScore! : m.awayScore!;
    
          const goleB =
            m.homeTeamId === przeciwnik ? m.awayScore! : m.homeScore!;
    
          if (goleA > goleB) wygrane++;
          else if (goleA === goleB) remisy++;
        }
    
        return (wygrane + remisy * 0.5) / meczePrzeciwnika.length;
      });
    
      return procenty.reduce((suma, p) => suma + p, 0) / procenty.length;
    }

  // Wyliczanie wszystkich kryteriów dodatkowych, które są pokazywane w tabeli.
  // Punkty H2H liczymy w grupie drużyn remisujących na wcześniejszych kryteriach.
  for (const pozycja of tabela) {
    const grupa = tabela.filter(
      (d) =>
        d.punkty === pozycja.punkty &&
        roznicaBramkowa(d) === roznicaBramkowa(pozycja) &&
        d.goleZdobyte === pozycja.goleZdobyte
    );

    pozycja.roznicaBramkowa = roznicaBramkowa(pozycja);
    pozycja.punktyBezposrednie = punktyHeadToHead(pozycja.teamId, grupa);
    pozycja.procentWygranychPrzeciwnikow = procentWygranychPrzeciwnikow(pozycja.teamId);
  }

  tabela.sort((a, b) =>
    b.punkty - a.punkty ||
    (b.roznicaBramkowa ?? 0) - (a.roznicaBramkowa ?? 0) ||
    b.goleZdobyte - a.goleZdobyte ||
    (b.punktyBezposrednie ?? 0) - (a.punktyBezposrednie ?? 0) ||
    (b.procentWygranychPrzeciwnikow ?? 0) - (a.procentWygranychPrzeciwnikow ?? 0)
  );

  function zamknijAktywnaKolejke() {
    if (!aktywnaKolejka || !moznaZamknacAktywnaKolejke) return;

    const teraz = new Date().toISOString();
    const snapshot: RoundStandingSnapshot = {
      id: crypto.randomUUID(),
      tournamentId: turniej.id,
      roundId: aktywnaKolejka.id,
      roundNumber: aktywnaKolejka.number,
      createdAt: teraz,
      standings: tabela.map((pozycja) => ({ ...pozycja })),
    };

    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      rounds: dane.rounds.map((kolejka) =>
        kolejka.id === aktywnaKolejka.id
          ? { ...kolejka, status: 'closed' }
          : kolejka
      ),
      standingsHistory: [
        ...dane.standingsHistory.filter(
          (zapis) => zapis.roundId !== aktywnaKolejka.id
        ),
        snapshot,
      ],
      tournament: {
        ...dane.tournament,
        updatedAt: teraz,
      },
    }));
  }


  function zakonczFazeGrupowa() {
    if (!moznaZakonczycFazeGrupowa) return;

    const liczbaZakwalifikowanych = turniej.playoffTeamCount;
    const potwierdzenie = window.confirm(
      `Czy na pewno zakończyć fazę grupową i zakwalifikować ${liczbaZakwalifikowanych} drużyn do playoffów? Tej decyzji nie będzie można cofnąć.`
    );
    if (!potwierdzenie) return;

    const teraz = new Date().toISOString();
    const noweRozstawienie = tabela
      .slice(0, liczbaZakwalifikowanych)
      .map((pozycja, index) => ({
        tournamentId: turniej.id,
        teamId: pozycja.teamId,
        seed: index + 1,
      }));

    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      playoffSeeds: noweRozstawienie,
      tournament: {
        ...dane.tournament,
        status: 'playoff',
        updatedAt: teraz,
      },
    }));

    setSelectedRoundId('');
    setWynikiEdycji({});
  }

  function utworzPierwszaRundePlayoff() {
    if (!moznaUtworzycPierwszaRundePlayoff) return;

    const rozstawienie = aktywneDane.playoffSeeds
      .slice()
      .sort((a, b) => a.seed - b.seed);
    const teraz = new Date().toISOString();
    const nowaRunda: Round = {
      id: crypto.randomUUID(),
      tournamentId: turniej.id,
      phase: 'playoff',
      number: 1,
      pairingMode: 'playoff_reseeding',
      status: 'open',
    };

    const noweMecze: Match[] = [];
    for (let index = 0; index < rozstawienie.length / 2; index++) {
      const wyzszeRozstawienie = rozstawienie[index];
      const nizszeRozstawienie = rozstawienie[rozstawienie.length - 1 - index];

      noweMecze.push({
        id: crypto.randomUUID(),
        roundId: nowaRunda.id,
        homeTeamId: wyzszeRozstawienie.teamId,
        awayTeamId: nizszeRozstawienie.teamId,
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        winnerTeamId: null,
      });
    }

    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      rounds: [...dane.rounds, nowaRunda],
      matches: [...dane.matches, ...noweMecze],
      tournament: {
        ...dane.tournament,
        updatedAt: teraz,
      },
    }));
    setSelectedRoundId(nowaRunda.id);
    setWynikiEdycji({});
  }

  function utworzKolejnaRundePlayoff() {
    if (!moznaUtworzycKolejnaRundePlayoff || !ostatniaRundaPlayoff) return;

    const rozstawieniePoSeedzie = new Map(
      aktywneDane.playoffSeeds.map((seed) => [seed.teamId, seed.seed])
    );
    const zwyciezcy = meczeOstatniejRundyPlayoff
      .map(getPlayoffWinnerTeamId)
      .filter((teamId): teamId is string => Boolean(teamId))
      .sort(
        (teamA, teamB) =>
          (rozstawieniePoSeedzie.get(teamA) ?? Number.MAX_SAFE_INTEGER) -
          (rozstawieniePoSeedzie.get(teamB) ?? Number.MAX_SAFE_INTEGER)
      );

    if (zwyciezcy.length < 2 || zwyciezcy.length % 2 !== 0) return;

    const teraz = new Date().toISOString();
    const nowaRunda: Round = {
      id: crypto.randomUUID(),
      tournamentId: turniej.id,
      phase: 'playoff',
      number: ostatniaRundaPlayoff.number + 1,
      pairingMode: 'playoff_reseeding',
      status: 'open',
    };

    const noweMecze: Match[] = [];
    for (let index = 0; index < zwyciezcy.length / 2; index++) {
      noweMecze.push({
        id: crypto.randomUUID(),
        roundId: nowaRunda.id,
        homeTeamId: zwyciezcy[index],
        awayTeamId: zwyciezcy[zwyciezcy.length - 1 - index],
        homeScore: null,
        awayScore: null,
        status: 'scheduled',
        winnerTeamId: null,
      });
    }

    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      rounds: [...dane.rounds, nowaRunda],
      matches: [...dane.matches, ...noweMecze],
      tournament: {
        ...dane.tournament,
        updatedAt: teraz,
      },
    }));
    setSelectedRoundId(nowaRunda.id);
    setWynikiEdycji({});
  }

  function zamknijRundePlayoff() {
    if (!aktywnaKolejka || !moznaZamknacAktywnaRundePlayoff) return;

    const liczbaRundDoFinalu = Math.log2(turniej.playoffTeamCount);
    const czyFinal = aktywnaKolejka.number >= liczbaRundDoFinalu &&
      meczeAktywnejKolejki.length === 1;
    const zwyciezcaFinalu = czyFinal
      ? getPlayoffWinnerTeamId(meczeAktywnejKolejki[0])
      : null;
    const nazwaZwyciezcy = druzyny.find((druzyna) => druzyna.id === zwyciezcaFinalu)?.name;

    const potwierdzenie = window.confirm(
      czyFinal
        ? `Czy na pewno zamknąć finał i zakończyć turniej? Zwycięzcą zostanie: ${nazwaZwyciezcy ?? 'nieznana drużyna'}.`
        : 'Czy na pewno zamknąć tę rundę playoff? Po zamknięciu nie będzie można zmieniać jej wyników.'
    );
    if (!potwierdzenie) return;

    const teraz = new Date().toISOString();
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      rounds: dane.rounds.map((runda) =>
        runda.id === aktywnaKolejka.id ? { ...runda, status: 'closed' } : runda
      ),
      tournament: {
        ...dane.tournament,
        status: czyFinal ? 'completed' : 'playoff',
        updatedAt: teraz,
      },
    }));
    setWynikiEdycji({});
  }

  function zakonczTurniejNaPodstawieTabeli() {
    if (!moznaZakonczycTurniej) return;

    const zwyciezca = tabela[0]?.nazwa ?? 'Brak zwycięzcy';
    const potwierdzenie = window.confirm(
      `Czy na pewno zakończyć cały turniej na podstawie aktualnej tabeli? Zwycięzcą zostanie: ${zwyciezca}. Tej decyzji nie będzie można cofnąć.`
    );
    if (!potwierdzenie) return;

    const teraz = new Date().toISOString();
    aktualizujAktywnyTurniej((dane) => ({
      ...dane,
      tournament: {
        ...dane.tournament,
        status: 'completed',
        updatedAt: teraz,
      },
    }));

    setSelectedRoundId('');
    setWynikiEdycji({});
  }

  return (
    <main>
      <h1>Menadżer turniejów</h1>

      <h2>Turnieje</h2>
      <select
        value={selectedTournamentId}
        onChange={(e) => wybierzTurniej(e.target.value)}
      >
        {turnieje.map((dane) => (
          <option key={dane.tournament.id} value={dane.tournament.id}>
            {dane.tournament.name}
          </option>
        ))}
      </select>

      <div>
        <input
          value={nazwaNowegoTurnieju}
          onChange={(e) => setNazwaNowegoTurnieju(e.target.value)}
          placeholder="Nazwa nowego turnieju"
        />

        <label>
          Liczba drużyn (2–50):{' '}
          <input
            type="number"
            min="2"
            max="50"
            step="1"
            value={liczbaDruzynInput}
            onChange={(e) => {
              setLiczbaDruzynInput(e.target.value);
              setKomunikatLiczbyDruzyn('');
            }}
            onBlur={zatwierdzLiczbeDruzynNowegoTurnieju}
          />
        </label>
        {komunikatLiczbyDruzyn && (
          <p role="alert">{komunikatLiczbyDruzyn}</p>
        )}

        <label>
          Liczba drużyn w playoff:{' '}
          <select
            value={playoffNowegoTurnieju}
            onChange={(e) =>
              setPlayoffNowegoTurnieju(Number(e.target.value) as PlayoffTeamCount)
            }
          >
            {dostepneLiczbyPlayoff.map((liczba) => (
              <option key={liczba} value={liczba}>
                {liczba}
              </option>
            ))}
          </select>
        </label>

        <button onClick={dodajTurniej} disabled={!nazwaNowegoTurnieju.trim()}>
          Utwórz turniej
        </button>
      </div>

      <p>
        Aktywny turniej: <strong>{turniej.name}</strong>
      </p>
      <p>
        Status turnieju:{' '}
        <strong>
          {turniej.status === 'setup'
            ? 'konfiguracja'
            : turniej.status === 'group_stage'
              ? 'faza grupowa'
              : turniej.status === 'playoff'
                ? 'playoff'
                : 'zakończony'}
        </strong>
      </p>

      <hr />
      <h2>Drużyny</h2>
      <p>
        Drużyny: {druzyny.length} / {turniej.participantCount}
      </p>
      <input
        value={nazwa}
        onChange={(e) => setNazwa(e.target.value)}
        placeholder="Nazwa drużyny"
      />
      <button
        onClick={dodajDruzyne}
        disabled={druzyny.length >= turniej.participantCount || rundy.length > 0}
      >
        Dodaj drużynę
      </button>
      <ul>
      {druzyny.map((druzyna) => (
        <li key={druzyna.id}>
      {druzyna.name}{' '}
        <button
          onClick={() => usunDruzyne(druzyna.id)}
          disabled={rundy.length > 0}
        >
      Usuń
          </button>
        </li>
      ))}
      </ul>
      {rundy.length > 0 && (
        <p>
          Skład drużyn jest zablokowany od momentu utworzenia pierwszej kolejki,
          aby nie zmieniać wyników i zapisanych tabel historycznych.
        </p>
      )}
      <hr />
      <hr />
      <h2>Kolejki fazy grupowej</h2>
      <p>
        Liczba utworzonych kolejek: {rundy.filter((kolejka) => kolejka.phase === 'group').length}
      </p>

      {rundy.filter((kolejka) => kolejka.phase === 'group').length === 0 && (
        <p>
          <label>
            Sposób utworzenia pierwszej kolejki:{' '}
            <select
              value={trybPierwszejKolejki}
              onChange={(e) =>
                setTrybPierwszejKolejki(e.target.value as 'random' | 'manual')
              }
            >
              <option value="random">Losowe parowanie</option>
              <option value="manual">Ręczne dodawanie meczów</option>
            </select>
          </label>
        </p>
      )}

      {rundy.filter((kolejka) => kolejka.phase === 'group').length > 0 &&
        !otwartaKolejkaGrupowa && (
          <p>
            <label>
              Sposób utworzenia kolejnej kolejki:{' '}
              <select
                value={trybKolejnychKolejek}
                onChange={(e) =>
                  setTrybKolejnychKolejek(
                    e.target.value as AutomaticPairingMode | 'manual'
                  )
                }
              >
                <option value="random">Losowe parowanie</option>
                <option value="swiss">System szwajcarski</option>
                <option value="standings_order">Według kolejności w tabeli (1–2, 3–4...)</option>
                <option value="manual">Ręczne dodawanie meczów</option>
              </select>
            </label>
          </p>
        )}

      <button
        onClick={dodajKolejke}
        disabled={
          druzyny.length < 2 ||
          Boolean(otwartaKolejkaGrupowa) ||
          turniej.status === 'playoff' ||
          turniej.status === 'completed'
        }
      >
        {rundy.filter((kolejka) => kolejka.phase === 'group').length === 0
          ? 'Utwórz pierwszą kolejkę'
          : 'Utwórz kolejną kolejkę'}
      </button>

      {otwartaKolejkaGrupowa && (
        <p>
          Otwarta kolejka: {otwartaKolejkaGrupowa.number}. Najpierw trzeba ją zamknąć, aby utworzyć następną.
        </p>
      )}
      {rundy.filter((kolejka) => kolejka.phase === 'group').length > 0 && (
        <p>
          Parowanie automatyczne oraz tryb ręczny unikają powtórzenia meczu z bezpośrednio poprzedniej kolejki, jeśli istnieje inna możliwość.
        </p>
      )}

      {turniej.status === 'group_stage' && wszystkieKolejkiGrupoweZamkniete && (
        <section>
          <h2>Zakończenie fazy grupowej</h2>
          <p>
            Wszystkie utworzone kolejki fazy grupowej są zamknięte. Możesz zakończyć cały turniej na podstawie tabeli albo zakwalifikować najlepsze drużyny do playoffów.
          </p>
          <p>
            Liczba drużyn zgłoszonych do turnieju: {druzyny.length}. Liczba miejsc w playoffach: {turniej.playoffTeamCount}.
          </p>
          <button
            onClick={zakonczFazeGrupowa}
            disabled={!moznaZakonczycFazeGrupowa}
          >
            Zakończ fazę grupową i przejdź do playoffów
          </button>{' '}
          <button
            onClick={zakonczTurniejNaPodstawieTabeli}
            disabled={!moznaZakonczycTurniej}
          >
            Zakończ cały turniej na podstawie tabeli
          </button>
          {druzyny.length < turniej.playoffTeamCount && (
            <p role="alert">
              Nie można rozpocząć playoffów: do awansu wybrano {turniej.playoffTeamCount} drużyn, ale zgłoszono tylko {druzyny.length}. Możesz zakończyć turniej na podstawie tabeli albo dodać brakujące drużyny przed rozpoczęciem fazy grupowej kolejnego turnieju.
            </p>
          )}
          <p>
            Po zakończeniu fazy grupowej nie będzie można zmieniać jej kolejek ani wyników. Rozstawienie drużyn zostanie zapisane na podstawie końcowej tabeli.
          </p>
        </section>
      )}

      {(turniej.status === 'playoff' || aktywneDane.playoffSeeds.length > 0) && (
        <section>
          <h2>Faza playoff</h2>
          <p>Jeśli mecz playoff zakończy się remisem, wpisz wynik rzutów karnych. Zwycięzca serii automatycznie awansuje.</p>
          <p>
            Rozstawienie pozostaje oparte na końcowej tabeli fazy grupowej. W każdej rundzie najwyżej rozstawiona pozostała drużyna gra z najniżej rozstawioną.
          </p>
          <table>
            <thead>
              <tr>
                <th>Rozstawienie</th>
                <th>Drużyna</th>
                <th>Punkty po fazie grupowej</th>
              </tr>
            </thead>
            <tbody>
              {aktywneDane.playoffSeeds
                .slice()
                .sort((a, b) => a.seed - b.seed)
                .map((seed) => {
                  const druzyna = druzyny.find((pozycja) => pozycja.id === seed.teamId);
                  const pozycjaWTabeli = tabela.find((pozycja) => pozycja.teamId === seed.teamId);

                  return (
                    <tr key={seed.teamId}>
                      <td>{seed.seed}</td>
                      <td>{druzyna?.name ?? 'Nieznana drużyna'}</td>
                      <td>{pozycjaWTabeli?.punkty ?? 0}</td>
                    </tr>
                  );
                })}
            </tbody>
          </table>

          {turniej.status === 'playoff' && moznaUtworzycPierwszaRundePlayoff && (
            <p>
              <button onClick={utworzPierwszaRundePlayoff}>
                Utwórz pierwszą rundę playoff
              </button>
            </p>
          )}

          {rundyPlayoff.length === 0 && turniej.status === 'playoff' && (
            <p>Po utworzeniu pierwszej rundy pojawią się mecze rozstawione według miejsc z fazy grupowej.</p>
          )}

          {rundyPlayoff.map((runda) => {
            const meczeRundy = mecze.filter((mecz) => mecz.roundId === runda.id);
            const liczbaDruzynWRundzie = turniej.playoffTeamCount / Math.pow(2, runda.number - 1);

            return (
              <section key={runda.id}>
                <h3>{getPlayoffRoundLabel(liczbaDruzynWRundzie)}</h3>
                <p>
                  Status: <strong>{runda.status === 'open' ? 'otwarta' : 'zamknięta'}</strong>
                </p>
                <ol>
                  {meczeRundy.map((mecz) => {
                    const gospodarzMeczu = druzyny.find((druzyna) => druzyna.id === mecz.homeTeamId);
                    const goscMeczu = druzyny.find((druzyna) => druzyna.id === mecz.awayTeamId);
                    const zwyciezcaId = getPlayoffWinnerTeamId(mecz);
                    const zwyciezca = druzyny.find((druzyna) => druzyna.id === zwyciezcaId);

                    return (
                      <li key={mecz.id}>
                        {gospodarzMeczu?.name ?? 'Nieznana drużyna'}
                        {' '}{mecz.homeScore ?? '–'} : {mecz.awayScore ?? '–'}{' '}
                        {goscMeczu?.name ?? 'Nieznana drużyna'}
                        {mecz.homePenaltyScore != null && mecz.awayPenaltyScore != null && (
                          <span> (karne {mecz.homePenaltyScore}:{mecz.awayPenaltyScore})</span>
                        )}
                        {zwyciezca && (
                          <strong> — awans: {zwyciezca.name}</strong>
                        )}
                      </li>
                    );
                  })}
                </ol>
              </section>
            );
          })}

          {turniej.status === 'playoff' && ostatniaRundaPlayoff?.status === 'open' && (
            <p>Wybierz rundę playoff w polu poniżej, aby wpisać wyniki i ją zamknąć.</p>
          )}

          {turniej.status === 'playoff' && moznaUtworzycKolejnaRundePlayoff && (
            <p>
              <button onClick={utworzKolejnaRundePlayoff}>
                Utwórz następną rundę playoff (ponowne rozstawienie)
              </button>
            </p>
          )}
        </section>
      )}

      {turniej.status === 'completed' && (
        <section>
          <h2>Turniej zakończony</h2>
          {aktywneDane.playoffSeeds.length > 0 ? (
            <>
              <p>Turniej został rozstrzygnięty w fazie playoff.</p>
              {ostatniaRundaPlayoff && meczeOstatniejRundyPlayoff[0] && (
                <p>
                  Zwycięzca turnieju:{' '}
                  <strong>
                    {druzyny.find((druzyna) =>
                      druzyna.id === getPlayoffWinnerTeamId(meczeOstatniejRundyPlayoff[0])
                    )?.name ?? 'Nieznana drużyna'}
                  </strong>.
                </p>
              )}
            </>
          ) : (
            <>
              <p>Turniej zakończono na podstawie końcowej tabeli fazy grupowej.</p>
              {tabela[0] && (
                <p>
                  Zwycięzca turnieju: <strong>{tabela[0].nazwa}</strong>.
                </p>
              )}
            </>
          )}
        </section>
      )}

      {rundyPlayoff.length > 0 && (
        <p>
          <label>
            Wybrana runda playoff:{' '}
            <select
              value={aktywnaKolejka?.phase === 'playoff' ? selectedRoundId : ''}
              onChange={(e) => wybierzKolejke(e.target.value)}
            >
              <option value="">Wybierz rundę playoff</option>
              {rundyPlayoff.map((runda) => (
                <option key={runda.id} value={runda.id}>
                  {getPlayoffRoundLabel(turniej.playoffTeamCount / Math.pow(2, runda.number - 1))}
                  {' '}({runda.status === 'open' ? 'otwarta' : 'zamknięta'})
                </option>
              ))}
            </select>
          </label>
        </p>
      )}

      <p>
        <label>
          Wybrana kolejka:{' '}
          <select
            value={selectedRoundId}
            onChange={(e) => wybierzKolejke(e.target.value)}
          >
            <option value="">Wybierz kolejkę</option>
            {rundy
              .filter((kolejka) => kolejka.phase === 'group')
              .sort((a, b) => a.number - b.number)
              .map((kolejka) => (
                <option key={kolejka.id} value={kolejka.id}>
                  Kolejka {kolejka.number} ({kolejka.status === 'open' ? 'otwarta' : 'zamknięta'})
                </option>
              ))}
          </select>
        </label>
      </p>

      {aktywnaKolejka && (
        <p>
          Edytujesz kolejkę {aktywnaKolejka.number}. Status:{' '}
          <strong>{aktywnaKolejka.status === 'open' ? 'otwarta' : 'zamknięta'}</strong>.
          {' '}Tryb:{' '}
          {aktywnaKolejka.pairingMode === 'random'
            ? 'losowe parowanie'
            : aktywnaKolejka.pairingMode === 'standings_order'
              ? 'według kolejności w tabeli'
              : aktywnaKolejka.pairingMode === 'swiss'
                ? 'system szwajcarski (punkty i pozycja w tabeli)'
                : aktywnaKolejka.pairingMode === 'playoff_reseeding'
                  ? 'playoff – ponowne rozstawienie'
                  : 'ręczne dodawanie meczów'}.
        </p>
      )}

      {czyAutomatyczneParowanie && druzynyPauzujace.length > 0 && (
        <p>
          Pauza w tej kolejce: {druzynyPauzujace.map((druzyna) => druzyna.name).join(', ')}.
          {' '}Ta drużyna nie rozgrywa meczu i nie otrzymuje punktów za tę kolejkę.
        </p>
      )}

      {aktywnaKolejka?.phase === 'group' && aktywnaKolejka.status === 'open' && (
        <div>
          <button
            onClick={zamknijAktywnaKolejke}
            disabled={!moznaZamknacAktywnaKolejke}
          >
            Zamknij kolejkę i zapisz tabelę
          </button>
          {!moznaZamknacAktywnaKolejke && (
            <p>
              Aby zamknąć kolejkę, dodaj co najmniej jeden mecz i uzupełnij
              wyniki wszystkich meczów.
            </p>
          )}
        </div>
      )}

      {aktywnaKolejka?.phase === 'playoff' && aktywnaKolejka.status === 'open' && (
        <div>
          <button
            onClick={zamknijRundePlayoff}
            disabled={!moznaZamknacAktywnaRundePlayoff}
          >
            {aktywnaKolejka.number >= Math.log2(turniej.playoffTeamCount)
              ? 'Zamknij finał i zakończ turniej'
              : 'Zamknij rundę playoff'}
          </button>
          {!moznaZamknacAktywnaRundePlayoff && (
            <p>
              Uzupełnij wyniki wszystkich meczów. Przy remisie wybierz drużynę, która awansuje po dogrywce lub rzutach karnych.
            </p>
          )}
        </div>
      )}

      <h2>Dodaj mecz</h2>
      {czyAktywnaRundaPlayoff ? (
        <p>
          Mecze playoff są tworzone automatycznie na podstawie rozstawienia. Nie można dodawać dodatkowych par ręcznie.
        </p>
      ) : czyAutomatyczneParowanie ? (
        <p>
          Pary zostały utworzone automatycznie. Wpisz wyniki przy meczach poniżej.
        </p>
      ) : (
        <>
          {!aktywnaKolejka && <p>Najpierw utwórz lub wybierz kolejkę.</p>}
          {aktywnaKolejka && aktywnaKolejka.status !== 'open' && (
            <p>Ta kolejka jest zamknięta. Nie można dodawać do niej meczów.</p>
          )}

          {gospodarz && gosc && czyBezposredniRewanz(gospodarz, gosc) && (
            <p role="alert">
              Te drużyny grały ze sobą w poprzedniej kolejce. Wybierz innego przeciwnika.
            </p>
          )}
          <select
            value={gospodarz}
            onChange={(e) => setGospodarz(e.target.value)}
            disabled={!aktywnaKolejka || aktywnaKolejka.status !== 'open'}
          >
            <option value="">Wybierz gospodarza</option>
            {druzyny.map((d) => (
              <option
                key={d.id}
                value={d.id}
                disabled={
                  druzynyZajeteWAktywnejKolejce.has(d.id) ||
                  (Boolean(gosc) && czyBezposredniRewanz(d.id, gosc))
                }
              >
                {d.name}
              </option>
            ))}
          </select>{' '}
          <input
            type="number"
            min="0"
            value={goleGospodarzy}
            onChange={(e) => setGoleGospodarzy(e.target.value)}
            placeholder="Gole"
            disabled={!aktywnaKolejka || aktywnaKolejka.status !== 'open'}
          />
          {' – '}
          <input
            type="number"
            min="0"
            value={goleGosci}
            onChange={(e) => setGoleGosci(e.target.value)}
            placeholder="Gole"
            disabled={!aktywnaKolejka || aktywnaKolejka.status !== 'open'}
          />{' '}
          <select
            value={gosc}
            onChange={(e) => setGosc(e.target.value)}
            disabled={!aktywnaKolejka || aktywnaKolejka.status !== 'open'}
          >
            <option value="">Wybierz gościa</option>
            {druzyny.map((d) => (
              <option
                key={d.id}
                value={d.id}
                disabled={
                  druzynyZajeteWAktywnejKolejce.has(d.id) ||
                  (Boolean(gospodarz) && czyBezposredniRewanz(gospodarz, d.id))
                }
              >
                {d.name}
              </option>
            ))}
          </select>
          <p>
            <button
              onClick={dodajMecz}
              disabled={
                !aktywnaKolejka ||
                aktywnaKolejka.status !== 'open' ||
                druzyny.length < 2 ||
                (Boolean(gospodarz && gosc) && czyBezposredniRewanz(gospodarz, gosc))
              }
            >
              Zapisz mecz w kolejce
            </button>
          </p>
        </>
      )}

      <h2>{czyAktywnaRundaPlayoff ? 'Mecze wybranej rundy playoff' : 'Mecze wybranej kolejki'}</h2>
      {!aktywnaKolejka && <p>Wybierz kolejkę, aby zobaczyć jej mecze.</p>}
      {aktywnaKolejka && meczeAktywnejKolejki.length === 0 && (
        <p>Brak meczów w tej kolejce.</p>
      )}
      <ul>
        {meczeAktywnejKolejki.map((mecz) => {
          const wynikMeczu = wynikiEdycji[mecz.id] ?? {
            gospodarze: mecz.homeScore === null ? '' : String(mecz.homeScore),
            goscie: mecz.awayScore === null ? '' : String(mecz.awayScore),
            karneGospodarze: mecz.homePenaltyScore == null ? '' : String(mecz.homePenaltyScore),
            karneGoscie: mecz.awayPenaltyScore == null ? '' : String(mecz.awayPenaltyScore),
          };
          const goleGospodarzyWpisane = wynikMeczu.gospodarze.trim() !== '';
          const goleGosciWpisane = wynikMeczu.goscie.trim() !== '';
          const poprawnyWynikMeczu =
            goleGospodarzyWpisane &&
            goleGosciWpisane &&
            Number.isInteger(Number(wynikMeczu.gospodarze)) &&
            Number.isInteger(Number(wynikMeczu.goscie)) &&
            Number(wynikMeczu.gospodarze) >= 0 &&
            Number(wynikMeczu.goscie) >= 0;
          const czyRemisPlayoff =
            czyAktywnaRundaPlayoff &&
            poprawnyWynikMeczu &&
            Number(wynikMeczu.gospodarze) === Number(wynikMeczu.goscie);
          const karneWpisane =
            wynikMeczu.karneGospodarze.trim() !== '' &&
            wynikMeczu.karneGoscie.trim() !== '';
          const poprawnyWynikKarnych =
            karneWpisane &&
            Number.isInteger(Number(wynikMeczu.karneGospodarze)) &&
            Number.isInteger(Number(wynikMeczu.karneGoscie)) &&
            Number(wynikMeczu.karneGospodarze) >= 0 &&
            Number(wynikMeczu.karneGoscie) >= 0 &&
            Number(wynikMeczu.karneGospodarze) !== Number(wynikMeczu.karneGoscie);
          const moznaZapisacWynik =
            poprawnyWynikMeczu && (!czyRemisPlayoff || poprawnyWynikKarnych);

          return (
            <li key={mecz.id}>
              {druzyny.find((d) => d.id === mecz.homeTeamId)?.name}
              {' '}
              <input
                type="number"
                min="0"
                value={wynikMeczu.gospodarze}
                onChange={(e) => zmienWynikEdycji(mecz, 'gospodarze', e.target.value)}
                disabled={aktywnaKolejka?.status !== 'open'}
                aria-label="Gole gospodarzy"
              />
              {' : '}
              <input
                type="number"
                min="0"
                value={wynikMeczu.goscie}
                onChange={(e) => zmienWynikEdycji(mecz, 'goscie', e.target.value)}
                disabled={aktywnaKolejka?.status !== 'open'}
                aria-label="Gole gości"
              />
              {' '}
              {druzyny.find((d) => d.id === mecz.awayTeamId)?.name}

              {czyRemisPlayoff && (
                <span>
                  {' '}Karne (gospodarze : goście): {' '}
                  <input
                    type="number"
                    min="0"
                    value={wynikMeczu.karneGospodarze}
                    onChange={(e) => zmienWynikEdycji(mecz, 'karneGospodarze', e.target.value)}
                    disabled={aktywnaKolejka?.status !== 'open'}
                    aria-label="Gole gospodarzy w rzutach karnych"
                  />
                  {' : '}
                  <input
                    type="number"
                    min="0"
                    value={wynikMeczu.karneGoscie}
                    onChange={(e) => zmienWynikEdycji(mecz, 'karneGoscie', e.target.value)}
                    disabled={aktywnaKolejka?.status !== 'open'}
                    aria-label="Gole gości w rzutach karnych"
                  />
                </span>
              )}

              {czyRemisPlayoff && !poprawnyWynikKarnych && (
                <p>Podaj wynik rzutów karnych. Wyniki muszą być różne i nie mogą być ujemne.</p>
              )}

              {' '}
              <button
                onClick={() => zapiszWynik(mecz.id)}
                disabled={aktywnaKolejka?.status !== 'open' || !moznaZapisacWynik}
              >
                {mecz.status === 'completed' ? 'Zaktualizuj wynik' : 'Zapisz wynik'}
              </button>
              {' '}
              <span>{mecz.status === 'completed' ? 'wynik zapisany' : 'oczekuje na wynik'}</span>
            </li>
          );
        })}
      </ul>

      <h2>Tabela ligowa</h2>
      <table>
        <thead>
          <tr>
            <th>#</th>
            <th>Drużyna</th>
            <th>M</th>
            <th>W</th>
            <th>R</th>
            <th>P</th>
            <th>Bramki</th>
            <th>+/-</th>
            <th>Pkt</th>
            <th>H2H pkt</th>
            <th>OWP %</th>
          </tr>
        </thead>

        <tbody>
          {tabela.map((druzyna, index) => (
            <tr key={druzyna.teamId}>
              <td>{index + 1}</td>
              <td>{druzyna.nazwa}</td>
              <td>{druzyna.mecze}</td>
              <td>{druzyna.zwyciestwa}</td>
              <td>{druzyna.remisy}</td>
              <td>{druzyna.porazki}</td>
              <td>
                {druzyna.goleZdobyte}:{druzyna.goleStracone}
              </td>
              <td>{druzyna.roznicaBramkowa ?? (druzyna.goleZdobyte - druzyna.goleStracone)}</td>
              <td>{druzyna.punkty}</td>
              <td>{druzyna.punktyBezposrednie ?? '—'}</td>
              <td>{((druzyna.procentWygranychPrzeciwnikow ?? 0) * 100).toFixed(1)}%</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        Kolejność klasyfikacji: punkty, różnica bramek, gole zdobyte, punkty w bezpośrednich
        meczach między drużynami remisującymi na wcześniejszych kryteriach, a następnie
        procent wygranych przeciwników (OWP).
      </p>
      <p>
        H2H pkt oznacza punkty zdobyte w bezpośrednich meczach z drużynami remisującymi
        na wcześniejszych kryteriach. OWP to średni procent wygranych przeciwników;
        remis liczy się jako pół wygranej, a mecze przeciwko ocenianej drużynie są pomijane.
      </p>

      <h2>Historia tabeli po kolejkach</h2>
      {aktywneDane.standingsHistory.length === 0 && (
        <p>Nie zapisano jeszcze żadnej historycznej tabeli.</p>
      )}
      {aktywneDane.standingsHistory
        .slice()
        .sort((a, b) => a.roundNumber - b.roundNumber)
        .map((snapshot) => (
          <section key={snapshot.id}>
            <h3>Kolejka {snapshot.roundNumber}</h3>
            <table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Drużyna</th>
                  <th>M</th>
                  <th>W</th>
                  <th>R</th>
                  <th>P</th>
                  <th>Bramki</th>
                  <th>+/-</th>
                  <th>Pkt</th>
                  <th>H2H pkt</th>
                  <th>OWP %</th>
                </tr>
              </thead>
              <tbody>
                {snapshot.standings.map((pozycja, index) => (
                  <tr key={pozycja.teamId}>
                    <td>{index + 1}</td>
                    <td>{pozycja.nazwa}</td>
                    <td>{pozycja.mecze}</td>
                    <td>{pozycja.zwyciestwa}</td>
                    <td>{pozycja.remisy}</td>
                    <td>{pozycja.porazki}</td>
                    <td>{pozycja.goleZdobyte}:{pozycja.goleStracone}</td>
                    <td>{pozycja.roznicaBramkowa ?? (pozycja.goleZdobyte - pozycja.goleStracone)}</td>
                    <td>{pozycja.punkty}</td>
                    <td>{pozycja.punktyBezposrednie ?? '—'}</td>
                    <td>{pozycja.procentWygranychPrzeciwnikow === undefined
                      ? '—'
                      : `${(pozycja.procentWygranychPrzeciwnikow * 100).toFixed(1)}%`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        ))}
    </main>
  );
}

export default App;