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

function App() {
  const [selectedTournamentId, setSelectedTournamentId] = useState<string>(
    () => crypto.randomUUID()
  );
  const [selectedRoundId, setSelectedRoundId] = useState('');
  const [trybPierwszejKolejki, setTrybPierwszejKolejki] =
    useState<'random' | 'manual'>('random');
  const [wynikiEdycji, setWynikiEdycji] = useState<
    Record<string, { gospodarze: string; goscie: string }>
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

  const druzynyPauzujace =
    aktywnaKolejka?.pairingMode === 'random'
      ? druzyny.filter((druzyna) => !druzynyZajeteWAktywnejKolejce.has(druzyna.id))
      : [];

  const moznaZamknacAktywnaKolejke = Boolean(
    aktywnaKolejka &&
    aktywnaKolejka.status === 'open' &&
    meczeAktywnejKolejki.length > 0 &&
    meczeAktywnejKolejki.every(
      (mecz) =>
        mecz.status === 'completed' &&
        mecz.homeScore !== null &&
        mecz.awayScore !== null
    )
  );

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

    const liczbaKolejekGrupowych = rundy.filter(
      (kolejka) => kolejka.phase === 'group'
    ).length;
    const czyPierwszaKolejka = liczbaKolejekGrupowych === 0;
    const czyLosowanie = czyPierwszaKolejka && trybPierwszejKolejki === 'random';

    const numerKolejki =
      Math.max(
        0,
        ...rundy
          .filter((kolejka) => kolejka.phase === 'group')
          .map((kolejka) => kolejka.number)
      ) + 1;

    const teraz = new Date().toISOString();
    const nowaKolejka: Round = {
      id: crypto.randomUUID(),
      tournamentId: turniej.id,
      phase: 'group',
      number: numerKolejki,
      pairingMode: czyLosowanie ? 'random' : 'manual',
      status: 'open',
    };

    if (czyLosowanie) {
      const potasowaneDruzyny = [...druzyny];

      // Tasowanie Fishera-Yatesa.
      for (let i = potasowaneDruzyny.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [potasowaneDruzyny[i], potasowaneDruzyny[j]] = [
          potasowaneDruzyny[j],
          potasowaneDruzyny[i],
        ];
      }

      const noweMecze: Match[] = [];

      for (let i = 0; i + 1 < potasowaneDruzyny.length; i += 2) {
        noweMecze.push({
          id: crypto.randomUUID(),
          roundId: nowaKolejka.id,
          homeTeamId: potasowaneDruzyny[i].id,
          awayTeamId: potasowaneDruzyny[i + 1].id,
          homeScore: null,
          awayScore: null,
          status: 'scheduled',
        });
      }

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
    if (aktywnaKolejka.pairingMode === 'random') return;
    if (!gospodarz || !gosc || gospodarz === gosc) return;
    if (druzynyZajeteWAktywnejKolejce.has(gospodarz)) return;
    if (druzynyZajeteWAktywnejKolejce.has(gosc)) return;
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
    pole: 'gospodarze' | 'goscie',
    wartosc: string
  ) {
    setWynikiEdycji((poprzednie) => {
      const obecnyWynik = poprzednie[mecz.id] ?? {
        gospodarze: mecz.homeScore === null ? '' : String(mecz.homeScore),
        goscie: mecz.awayScore === null ? '' : String(mecz.awayScore),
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

    setMecze((poprzednie) =>
      poprzednie.map((pozycja) =>
        pozycja.id === meczId
          ? {
              ...pozycja,
              homeScore: wynikGospodarzy,
              awayScore: wynikGosci,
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
  };

  for (const mecz of mecze) {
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
    
      for (const mecz of mecze) {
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
          mecze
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
        const meczePrzeciwnika = mecze.filter(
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

  tabela.sort((a, b) => {
    const podstawowe =
      b.punkty - a.punkty ||
      roznicaBramkowa(b) - roznicaBramkowa(a) ||
      b.goleZdobyte - a.goleZdobyte;

    if (podstawowe !== 0) return podstawowe;

    const grupa = tabela.filter(
      (d) =>
        d.punkty === a.punkty &&
        roznicaBramkowa(d) === roznicaBramkowa(a) &&
        d.goleZdobyte === a.goleZdobyte
    );

    const bezposrednie =
    punktyHeadToHead(b.teamId, grupa) -
    punktyHeadToHead(a.teamId, grupa)

    if (bezposrednie !== 0) return bezposrednie;

    return (
      procentWygranychPrzeciwnikow(b.teamId) -
      procentWygranychPrzeciwnikow(a.teamId)
    );
  });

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
            : 'ręczne dodawanie meczów'}.
        </p>
      )}

      {aktywnaKolejka?.pairingMode === 'random' && druzynyPauzujace.length > 0 && (
        <p>
          Pauza w tej kolejce: {druzynyPauzujace.map((druzyna) => druzyna.name).join(', ')}.
          {' '}Ta drużyna nie rozgrywa meczu i nie otrzymuje punktów za tę kolejkę.
        </p>
      )}

      {aktywnaKolejka?.status === 'open' && (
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

      <h2>Dodaj mecz</h2>
      {aktywnaKolejka?.pairingMode === 'random' ? (
        <p>
          Pary zostały utworzone automatycznie. Wpisz wyniki przy meczach poniżej.
        </p>
      ) : (
        <>
          {!aktywnaKolejka && <p>Najpierw utwórz lub wybierz kolejkę.</p>}
          {aktywnaKolejka && aktywnaKolejka.status !== 'open' && (
            <p>Ta kolejka jest zamknięta. Nie można dodawać do niej meczów.</p>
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
                disabled={druzynyZajeteWAktywnejKolejce.has(d.id)}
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
                disabled={druzynyZajeteWAktywnejKolejce.has(d.id)}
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
                druzyny.length < 2
              }
            >
              Zapisz mecz w kolejce
            </button>
          </p>
        </>
      )}

      <h2>Mecze wybranej kolejki</h2>
      {!aktywnaKolejka && <p>Wybierz kolejkę, aby zobaczyć jej mecze.</p>}
      {aktywnaKolejka && meczeAktywnejKolejki.length === 0 && (
        <p>Brak meczów w tej kolejce.</p>
      )}
      <ul>
        {meczeAktywnejKolejki.map((mecz) => (
          <li key={mecz.id}>
            {druzyny.find((d) => d.id === mecz.homeTeamId)?.name}
            {' '}
            <input
              type="number"
              min="0"
              value={
                wynikiEdycji[mecz.id]?.gospodarze ??
                (mecz.homeScore === null ? '' : String(mecz.homeScore))
              }
              onChange={(e) =>
                zmienWynikEdycji(mecz, 'gospodarze', e.target.value)
              }
              disabled={aktywnaKolejka?.status !== 'open'}
              aria-label="Gole gospodarzy"
            />
            {' : '}
            <input
              type="number"
              min="0"
              value={
                wynikiEdycji[mecz.id]?.goscie ??
                (mecz.awayScore === null ? '' : String(mecz.awayScore))
              }
              onChange={(e) => zmienWynikEdycji(mecz, 'goscie', e.target.value)}
              disabled={aktywnaKolejka?.status !== 'open'}
              aria-label="Gole gości"
            />
            {' '}
            {druzyny.find((d) => d.id === mecz.awayTeamId)?.name}
            {' '}
            <button
              onClick={() => zapiszWynik(mecz.id)}
              disabled={aktywnaKolejka?.status !== 'open'}
            >
              {mecz.status === 'completed' ? 'Zaktualizuj wynik' : 'Zapisz wynik'}
            </button>
            {' '}
            <span>{mecz.status === 'completed' ? 'wynik zapisany' : 'oczekuje na wynik'}</span>
          </li>
        ))}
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
              <td>{druzyna.goleZdobyte - druzyna.goleStracone}</td>
              <td>{druzyna.punkty}</td>
            </tr>
          ))}
        </tbody>
      </table>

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
                    <td>{pozycja.goleZdobyte - pozycja.goleStracone}</td>
                    <td>{pozycja.punkty}</td>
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