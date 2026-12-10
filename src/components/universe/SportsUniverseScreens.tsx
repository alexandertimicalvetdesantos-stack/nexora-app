import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  RefreshCw,
  Loader2,
  Trophy,
  Clock,
  MapPin,
  ExternalLink,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  Lock,
  ShieldCheck,
  Award,
  Swords,
  Zap,
  Calendar,
} from 'lucide-react';
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  onSnapshot,
  query,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, handleFirestoreError, isSafeUrl, OperationType } from '../../lib/firebase';
import {
  callNexoraChatGpt,
  fetchSportsNews,
  fetchSportsScoreboard,
  fetchSportsStandings,
  verifySportsPrediction,
  type SportsMatch,
  type SportsNewsArticle,
  type SportsStandingRow,
} from '../../lib/api';
import { useNexora } from '../../context/NexoraContext';
import { Avatar } from '../Avatar';

const SPORT_TABS = [
  { id: 'football', label: 'Football', leagues: [
    { id: 'eng.1', label: 'Premier League' },
    { id: 'esp.1', label: 'La Liga' },
    { id: 'ita.1', label: 'Serie A' },
    { id: 'ger.1', label: 'Bundesliga' },
    { id: 'uefa.champions', label: 'Champions League' },
  ]},
  { id: 'cricket', label: 'Cricket', leagues: [
    { id: 'cricket', label: 'International' },
    { id: 'ipl', label: 'IPL' },
  ]},
  { id: 'basketball', label: 'Basketball', leagues: [
    { id: 'nba', label: 'NBA' },
    { id: 'wnba', label: 'WNBA' },
  ]},
  { id: 'tennis', label: 'Tennis', leagues: [
    { id: 'atp', label: 'ATP Tour' },
    { id: 'wta', label: 'WTA Tour' },
  ]},
  { id: 'volleyball', label: 'Volleyball', leagues: [
    { id: 'volleyball', label: 'NCAA Volleyball' },
  ]},
] as const;

interface PredictionDoc {
  id: string;
  uid: string;
  matchId: string;
  sport: 'football' | 'cricket' | 'basketball' | 'tennis' | 'volleyball';
  league: string;
  matchName: string;
  homeTeam: string;
  awayTeam: string;
  kickoffIso: string;
  predictedWinner: 'home' | 'away' | 'draw';
  predictedHomeScore?: number;
  predictedAwayScore?: number;
  predictedFirstGoalTeam?: 'home' | 'away' | 'none';
  predictedTopPerformer?: string;
  status: 'pending' | 'scored';
  pointsAwarded: number;
  breakdown?: string;
  actualHomeScore?: number;
  actualAwayScore?: number;
  createdAt?: unknown;
}

function getMs(ts: unknown): number {
  return (ts as { toMillis?: () => number } | undefined)?.toMillis?.() || 0;
}

function formatTimeStamp(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

/* ===================== LIVE SCORE CENTER (also Football/Cricket/Basketball/Timeline) ===================== */
export function LiveScoreCenterScreen({
  initialSport = 'football',
  showTimelineExpanded = false,
  onJumpToPredict,
}: {
  initialSport?: string;
  showTimelineExpanded?: boolean;
  onJumpToPredict?: () => void;
}) {
  const defaultSport = SPORT_TABS.find((s) => s.id === initialSport) || SPORT_TABS[0];
  const [sport, setSport] = useState<string>(defaultSport.id);
  const [league, setLeague] = useState<string>(defaultSport.leagues[0].id);
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [leagueName, setLeagueName] = useState('');
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'in' | 'pre' | 'post'>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async (sp: string, lg: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await fetchSportsScoreboard(sp, lg);
      setMatches(data.matches || []);
      setLeagueName(data.leagueName || lg);
      setFetchedAt(data.fetchedAt || Date.now());
      setNotice(data.notice || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to reach official sports feed.');
      setMatches([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load(sport, league);
  }, [sport, league, load]);

  const currentSportObj = SPORT_TABS.find((s) => s.id === sport) || SPORT_TABS[0];
  const visible = matches.filter((m) => statusFilter === 'all' || m.status === statusFilter);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      {/* Sport & League selector */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl">{leagueName || 'Live Score Center'}</h2>
            <p className="text-xs text-zinc-500 mt-0.5">
              Source: ESPN Public Sports API
              {fetchedAt ? ` · Updated ${formatTimeStamp(fetchedAt)}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            {onJumpToPredict && (
              <button
                type="button"
                onClick={onJumpToPredict}
                className="px-3.5 py-2 rounded-xl nexora-gradient text-white text-xs font-display font-semibold flex items-center gap-1.5"
              >
                <Trophy className="w-3.5 h-3.5" /> Predict Matches
              </button>
            )}
            <button
              type="button"
              onClick={() => load(sport, league)}
              disabled={loading}
              className="px-3 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold flex items-center gap-1.5 hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {SPORT_TABS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setSport(s.id);
                setLeague(s.leagues[0].id);
              }}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                sport === s.id
                  ? 'bg-zinc-950 dark:bg-white text-white dark:text-zinc-950'
                  : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-400'
              }`}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {currentSportObj.leagues.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLeague(l.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-colors ${
                  league === l.id
                    ? 'bg-purple-600/15 text-purple-700 dark:text-purple-300 font-semibold'
                    : 'text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs">
            {(
              [
                ['all', 'All'],
                ['in', 'Live'],
                ['pre', 'Upcoming'],
                ['post', 'Final'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setStatusFilter(k)}
                className={`px-2.5 py-1 rounded-lg font-semibold ${
                  statusFilter === k ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs' : 'text-zinc-500'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="py-16 flex flex-col items-center justify-center gap-2 text-xs text-zinc-500">
          <Loader2 className="w-6 h-6 animate-spin text-purple-600" />
          Fetching live official scoreboard...
        </div>
      ) : error ? (
        <div className="rounded-3xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 p-6 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-red-900 dark:text-red-200">Official Feed Unavailable</p>
            <p className="text-xs text-red-700 dark:text-red-300">{error}</p>
          </div>
        </div>
      ) : visible.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center space-y-1.5">
          <p className="font-display font-bold text-sm">No official matches found</p>
          <p className="text-xs text-zinc-500">
            {notice || 'Try switching the status filter (All / Upcoming / Final) or selecting another league.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {visible.map((m) => {
            const isExpanded = showTimelineExpanded || expandedId === m.id;
            const kickoffStr = m.date
              ? new Date(m.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
              : '';
            return (
              <div
                key={m.id}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500">
                  <span className="flex items-center gap-1.5 font-semibold">
                    {m.status === 'in' ? (
                      <span className="text-pink-600 dark:text-pink-400">● LIVE · {m.statusDetail}</span>
                    ) : m.status === 'post' ? (
                      <span className="text-zinc-600 dark:text-zinc-300">{m.statusDetail || 'Final'}</span>
                    ) : (
                      <span className="text-purple-600 dark:text-purple-400">{kickoffStr || m.statusDetail}</span>
                    )}
                  </span>
                  {m.venue && (
                    <span className="truncate flex items-center gap-1 max-w-[55%]">
                      <MapPin className="w-3 h-3 shrink-0" /> {m.venue}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* Home */}
                  <div className="flex items-center gap-2.5 min-w-0">
                    {m.home.logo && isSafeUrl(m.home.logo) && (
                      <img src={m.home.logo} alt="" referrerPolicy="no-referrer" className="w-8 h-8 object-contain shrink-0" />
                    )}
                    <div className="min-w-0">
                      <p className={`text-sm font-display truncate ${m.home.winner ? 'font-extrabold' : 'font-semibold'}`}>
                        {m.home.name}
                      </p>
                      {m.home.record && <p className="text-[10px] font-mono text-zinc-400">{m.home.record}</p>}
                    </div>
                  </div>

                  {/* Score */}
                  <div className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 font-mono font-extrabold text-base sm:text-lg tabular-nums text-center min-w-[76px]">
                    {m.status === 'pre' ? 'vs' : `${m.home.scoreText || '0'} – ${m.away.scoreText || '0'}`}
                  </div>

                  {/* Away */}
                  <div className="flex items-center justify-end gap-2.5 min-w-0 text-right">
                    <div className="min-w-0">
                      <p className={`text-sm font-display truncate ${m.away.winner ? 'font-extrabold' : 'font-semibold'}`}>
                        {m.away.name}
                      </p>
                      {m.away.record && <p className="text-[10px] font-mono text-zinc-400">{m.away.record}</p>}
                    </div>
                    {m.away.logo && isSafeUrl(m.away.logo) && (
                      <img src={m.away.logo} alt="" referrerPolicy="no-referrer" className="w-8 h-8 object-contain shrink-0" />
                    )}
                  </div>
                </div>

                {m.events.length > 0 && (
                  <div>
                    {!showTimelineExpanded && (
                      <button
                        type="button"
                        onClick={() => setExpandedId(expandedId === m.id ? null : m.id)}
                        className="text-[11px] font-semibold text-purple-600 dark:text-purple-400 hover:underline"
                      >
                        {isExpanded ? 'Hide match events' : `View match timeline (${m.events.length} events)`}
                      </button>
                    )}
                    {isExpanded && (
                      <div className="mt-2 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 space-y-1.5">
                        {m.events.map((ev, i) => (
                          <div key={i} className="flex items-center justify-between text-xs text-zinc-600 dark:text-zinc-300">
                            <span className="truncate">
                              <span className="font-mono text-purple-600 dark:text-purple-400 mr-2">{ev.clock || '·'}</span>
                              <span className={ev.scoringPlay ? 'font-bold text-zinc-950 dark:text-white' : ''}>
                                {ev.type}
                              </span>
                              {ev.player ? ` — ${ev.player}` : ''}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

/* ===================== NEXORA SCORE PREDICTION ARENA (NON-MONETARY) ===================== */
export function ScorePredictionArenaScreen() {
  const { user, profilesMap, getFriendUids, showToast } = useNexora();
  const myUid = user?.uid || '';
  const [tab, setTab] = useState<'predict' | 'mine' | 'leaderboard' | 'badges'>('predict');
  const [sport, setSport] = useState<'football' | 'cricket' | 'basketball'>('football');
  const [league, setLeague] = useState('eng.1');
  const [matches, setMatches] = useState<SportsMatch[]>([]);
  const [loading, setLoading] = useState(true);
  const [predictions, setPredictions] = useState<PredictionDoc[]>([]);
  const [lbScope, setLbScope] = useState<'global' | 'friends'>('global');
  const [lbWindow, setLbWindow] = useState<'seasonal' | 'monthly' | 'weekly'>('seasonal');
  const [verifyingId, setVerifyingId] = useState<string | null>(null);

  // Active form draft per match
  const [selectedMatch, setSelectedMatch] = useState<SportsMatch | null>(null);
  const [predWinner, setPredWinner] = useState<'home' | 'away' | 'draw'>('home');
  const [predHome, setPredHome] = useState('');
  const [predAway, setPredAway] = useState('');
  const [predFirstGoal, setPredFirstGoal] = useState<'home' | 'away' | 'none'>('none');
  const [predTopPerformer, setPredTopPerformer] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetchSportsScoreboard(sport, league)
      .then((res) => {
        if (active) setMatches(res.matches || []);
      })
      .catch(() => {
        if (active) setMatches([]);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [sport, league]);

  useEffect(() => {
    if (!myUid) return;
    const unsub = onSnapshot(
      query(collection(db, 'sportsPredictions'), limit(250)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PredictionDoc, 'id'>) }))
          .sort((a, b) => getMs(b.createdAt) - getMs(a.createdAt));
        setPredictions(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sportsPredictions')
    );
    return unsub;
  }, [myUid]);

  const myPredMap = useMemo(() => {
    const map = new Map<string, PredictionDoc>();
    for (const p of predictions) if (p.uid === myUid) map.set(p.matchId, p);
    return map;
  }, [predictions, myUid]);

  const myPredictions = useMemo(() => predictions.filter((p) => p.uid === myUid), [predictions, myUid]);
  const myTotalPoints = myPredictions.reduce((sum, p) => sum + (p.pointsAwarded || 0), 0);
  const myLevel = Math.floor(myTotalPoints / 50) + 1;

  const handleSubmitPrediction = async () => {
    if (!myUid || !selectedMatch || submitting) return;
    if (selectedMatch.status !== 'pre' || (selectedMatch.date && Date.now() >= new Date(selectedMatch.date).getTime())) {
      showToast('Predictions are automatically locked once a match kicks off.', 'error');
      return;
    }
    if (myPredMap.has(selectedMatch.id)) {
      showToast('Duplicate submission blocked: you already predicted this match.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const docId = `${myUid}_${selectedMatch.id}`;
      const payload: Record<string, unknown> = {
        uid: myUid,
        matchId: selectedMatch.id,
        sport,
        league,
        matchName: selectedMatch.name.slice(0, 160),
        homeTeam: selectedMatch.home.name.slice(0, 80),
        awayTeam: selectedMatch.away.name.slice(0, 80),
        kickoffIso: selectedMatch.date.slice(0, 40),
        predictedWinner: predWinner,
        predictedFirstGoalTeam: predFirstGoal,
        status: 'pending',
        pointsAwarded: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (predHome.trim() !== '' && predAway.trim() !== '') {
        const h = Math.max(0, Math.min(500, Math.round(Number(predHome))));
        const a = Math.max(0, Math.min(500, Math.round(Number(predAway))));
        if (Number.isFinite(h) && Number.isFinite(a)) {
          payload.predictedHomeScore = h;
          payload.predictedAwayScore = a;
        }
      }
      if (predTopPerformer.trim()) {
        payload.predictedTopPerformer = predTopPerformer.trim().slice(0, 80);
      }

      await setDoc(doc(db, 'sportsPredictions', docId), payload);
      showToast('Prediction locked in! Points calculate after verified final result.', 'success');
      setSelectedMatch(null);
      setPredHome('');
      setPredAway('');
      setPredTopPerformer('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'sportsPredictions');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyScore = async (p: PredictionDoc) => {
    setVerifyingId(p.id);
    try {
      const res = await verifySportsPrediction({
        league: p.league,
        matchId: p.matchId,
        predictedWinner: p.predictedWinner,
        predictedHomeScore: p.predictedHomeScore,
        predictedAwayScore: p.predictedAwayScore,
        predictedFirstGoalTeam: p.predictedFirstGoalTeam,
      });
      await updateDoc(doc(db, 'sportsPredictions', p.id), {
        status: 'scored',
        pointsAwarded: res.pointsAwarded,
        breakdown: res.breakdown.slice(0, 240),
        actualHomeScore: res.actualHomeScore,
        actualAwayScore: res.actualAwayScore,
        updatedAt: serverTimestamp(),
      });
      showToast(`Verified! +${res.pointsAwarded} pts (${res.breakdown})`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Match result not final yet.', 'info');
    } finally {
      setVerifyingId(null);
    }
  };

  const friendSet = useMemo(() => new Set([myUid, ...getFriendUids(myUid)]), [myUid, getFriendUids]);

  const leaderboard = useMemo(() => {
    const now = Date.now();
    const cutoff =
      lbWindow === 'weekly'
        ? now - 7 * 86400000
        : lbWindow === 'monthly'
        ? now - 30 * 86400000
        : 0;
    const totals = new Map<string, { uid: string; points: number; count: number; scored: number }>();
    for (const p of predictions) {
      if (lbScope === 'friends' && !friendSet.has(p.uid)) continue;
      const ms = getMs(p.createdAt) || now;
      if (cutoff && ms < cutoff) continue;
      const cur = totals.get(p.uid) || { uid: p.uid, points: 0, count: 0, scored: 0 };
      cur.points += p.pointsAwarded || 0;
      cur.count += 1;
      if (p.status === 'scored') cur.scored += 1;
      totals.set(p.uid, cur);
    }
    return Array.from(totals.values()).sort((a, b) => b.points - a.points || b.count - a.count);
  }, [predictions, lbScope, lbWindow, friendSet]);

  const badges = [
    { name: 'First Pick', desc: 'Submit your first match prediction.', earned: myPredictions.length >= 1 },
    { name: 'Match Analyst', desc: 'Submit 5 verified match predictions.', earned: myPredictions.length >= 5 },
    { name: 'On The Board', desc: 'Earn your first 10 non-monetary points.', earned: myTotalPoints >= 10 },
    { name: 'Rising Predictor', desc: 'Reach 50 total points (Level 2).', earned: myTotalPoints >= 50 },
    { name: 'Exact Score Sniper', desc: 'Hit an exact score (+25 pts).', earned: myPredictions.some((p) => (p.breakdown || '').includes('Exact score')) },
    { name: 'Season Legend', desc: 'Reach 200 total points.', earned: myTotalPoints >= 200 },
  ];

  const openFixtures = matches.filter((m) => m.status === 'pre');

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      {/* Fair-play non-monetary banner */}
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="font-display font-extrabold text-xl">NEXORA Score Prediction</h2>
            <p className="text-xs text-zinc-500 mt-0.5 flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-purple-500 shrink-0" />
              100% free non-monetary points · No betting, gambling, deposits, or cash prizes.
            </p>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-mono font-extrabold text-xl nexora-gradient-text tabular-nums">{myTotalPoints} pts</p>
            <p className="text-[11px] text-zinc-500">Level {myLevel} · {myPredictions.length} picks</p>
          </div>
        </div>

        <p className="text-[11px] text-zinc-500 border-t border-zinc-100 dark:border-zinc-800 pt-3">
          Scoring: Winner +10 · Draw +10 · Exact Score +25 · Goal Diff +5 · First Goal Team +5 · Zero negative points · Locks at kickoff.
        </p>

        <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-zinc-900 overflow-x-auto no-scrollbar">
          {(
            [
              ['predict', 'Upcoming Matches'],
              ['mine', `My Picks (${myPredictions.length})`],
              ['leaderboard', 'Leaderboards'],
              ['badges', 'Trophies & Levels'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold whitespace-nowrap ${
                tab === id ? 'bg-white dark:bg-zinc-800 text-zinc-950 dark:text-white shadow-xs' : 'text-zinc-500'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'predict' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                ['football', 'eng.1', 'Premier League'],
                ['football', 'esp.1', 'La Liga'],
                ['football', 'uefa.champions', 'Champions League'],
                ['basketball', 'nba', 'NBA'],
                ['cricket', 'cricket', 'Cricket'],
              ] as const
            ).map(([sp, lg, lbl]) => (
              <button
                key={lg}
                type="button"
                onClick={() => {
                  setSport(sp);
                  setLeague(lg);
                }}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                  league === lg
                    ? 'nexora-gradient text-white'
                    : 'bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
            </div>
          ) : openFixtures.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
              <p className="text-sm text-zinc-500">
                No open pre-match fixtures available in this league right now. Started matches are automatically locked.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {openFixtures.map((m) => {
                const existing = myPredMap.get(m.id);
                const kickoffPassed = m.date ? Date.now() >= new Date(m.date).getTime() : false;
                return (
                  <div
                    key={m.id}
                    className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 space-y-3"
                  >
                    <p className="text-[11px] text-zinc-500 font-mono">
                      {m.date ? new Date(m.date).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : m.statusDetail}
                    </p>
                    <p className="font-display font-bold text-sm">
                      {m.home.name} <span className="text-zinc-400 font-normal">vs</span> {m.away.name}
                    </p>
                    {existing ? (
                      <p className="text-xs font-semibold text-purple-600 dark:text-purple-400 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4" />
                        Predicted: {existing.predictedWinner === 'home' ? m.home.abbr : existing.predictedWinner === 'away' ? m.away.abbr : 'Draw'}
                        {existing.predictedHomeScore !== undefined && ` (${existing.predictedHomeScore}–${existing.predictedAwayScore})`}
                      </p>
                    ) : kickoffPassed ? (
                      <p className="text-xs text-zinc-400 flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" /> Locked at kickoff
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMatch(m);
                          setPredWinner('home');
                          setPredHome('');
                          setPredAway('');
                          setPredFirstGoal('none');
                          setPredTopPerformer('');
                        }}
                        className="w-full py-2 rounded-xl nexora-gradient text-white text-xs font-display font-semibold"
                      >
                        Make Prediction
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Prediction Modal */}
          {selectedMatch && (
            <div
              onClick={() => setSelectedMatch(null)}
              className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
            >
              <div
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-md rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-6 space-y-4 shadow-2xl"
              >
                <div>
                  <h3 className="font-display font-bold text-lg">{selectedMatch.shortName}</h3>
                  <p className="text-xs text-zinc-500">One submission per match · Locks automatically at kickoff.</p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold">Pick Winner (+10 pts)</p>
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => setPredWinner('home')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold truncate border ${
                        predWinner === 'home' ? 'nexora-gradient text-white border-transparent' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {selectedMatch.home.abbr}
                    </button>
                    <button
                      type="button"
                      disabled={sport === 'basketball'}
                      onClick={() => setPredWinner('draw')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold border disabled:opacity-35 ${
                        predWinner === 'draw' ? 'nexora-gradient text-white border-transparent' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      Draw
                    </button>
                    <button
                      type="button"
                      onClick={() => setPredWinner('away')}
                      className={`py-2.5 px-2 rounded-xl text-xs font-semibold truncate border ${
                        predWinner === 'away' ? 'nexora-gradient text-white border-transparent' : 'border-zinc-200 dark:border-zinc-700'
                      }`}
                    >
                      {selectedMatch.away.abbr}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold">Exact Score (optional · +25 pts / Goal Diff +5 pts)</p>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={predHome}
                      onChange={(e) => setPredHome(e.target.value)}
                      placeholder={`${selectedMatch.home.abbr} score`}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-mono"
                    />
                    <input
                      type="number"
                      min={0}
                      max={500}
                      value={predAway}
                      onChange={(e) => setPredAway(e.target.value)}
                      placeholder={`${selectedMatch.away.abbr} score`}
                      className="px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm font-mono"
                    />
                  </div>
                </div>

                {sport === 'football' && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold">First Goal Team (optional · +5 pts)</p>
                    <select
                      value={predFirstGoal}
                      onChange={(e) => setPredFirstGoal(e.target.value as 'home' | 'away' | 'none')}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
                    >
                      <option value="none">No selection</option>
                      <option value="home">{selectedMatch.home.name}</option>
                      <option value="away">{selectedMatch.away.name}</option>
                    </select>
                  </div>
                )}

                {sport === 'cricket' && (
                  <input
                    type="text"
                    value={predTopPerformer}
                    onChange={(e) => setPredTopPerformer(e.target.value)}
                    placeholder="Optional: Cricket top performer name"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs"
                  />
                )}

                <div className="flex items-center justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setSelectedMatch(null)}
                    className="px-4 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={handleSubmitPrediction}
                    disabled={submitting}
                    className="px-5 py-2 rounded-xl nexora-gradient text-white text-xs font-display font-semibold disabled:opacity-50"
                  >
                    {submitting ? 'Submitting...' : 'Lock Prediction'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'mine' && (
        myPredictions.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
            <p className="text-sm text-zinc-500">You have not submitted any predictions yet.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {myPredictions.map((p) => (
              <div
                key={p.id}
                className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1">
                  <p className="font-display font-bold text-sm">{p.matchName}</p>
                  <p className="text-xs text-zinc-500">
                    Pick: <span className="font-semibold text-zinc-900 dark:text-white capitalize">{p.predictedWinner === 'home' ? p.homeTeam : p.predictedWinner === 'away' ? p.awayTeam : 'Draw'}</span>
                    {p.predictedHomeScore !== undefined && ` (${p.predictedHomeScore}–${p.predictedAwayScore})`}
                    {p.status === 'scored' && p.actualHomeScore !== undefined && ` · Official: ${p.actualHomeScore}–${p.actualAwayScore}`}
                  </p>
                  {p.breakdown && <p className="text-[11px] text-purple-600 dark:text-purple-400">{p.breakdown}</p>}
                </div>
                {p.status === 'scored' ? (
                  <span className="font-mono font-extrabold text-sm text-amber-500 tabular-nums shrink-0">
                    +{p.pointsAwarded} pts
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={verifyingId === p.id}
                    onClick={() => handleVerifyScore(p)}
                    className="px-3.5 py-2 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:border-purple-500 shrink-0"
                  >
                    {verifyingId === p.id ? 'Checking...' : 'Verify Result'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )
      )}

      {tab === 'leaderboard' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622]">
              {(['global', 'friends'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setLbScope(s)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    lbScope === s ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1 p-1 rounded-xl bg-zinc-100 dark:bg-[#131622]">
              {(['weekly', 'monthly', 'seasonal'] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setLbWindow(w)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    lbWindow === w ? 'bg-white dark:bg-zinc-800 shadow-xs' : 'text-zinc-500'
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          </div>

          {leaderboard.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
              <p className="text-sm text-zinc-500">No predictions recorded in this period yet.</p>
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800 overflow-hidden">
              {leaderboard.map((row, idx) => {
                const prof = profilesMap[row.uid];
                return (
                  <div key={row.uid} className="p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-6 font-mono text-xs font-bold text-zinc-400 tabular-nums">#{idx + 1}</span>
                      <Avatar src={prof?.photoURL} name={prof?.displayName || 'Member'} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold truncate">{prof?.displayName || 'NEXORA Member'}</p>
                        <p className="text-[11px] text-zinc-500">
                          {row.count} {row.count === 1 ? 'pick' : 'picks'} · {row.scored} verified
                        </p>
                      </div>
                    </div>
                    <span className="font-mono font-extrabold text-sm text-purple-600 dark:text-purple-400 tabular-nums">
                      {row.points} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'badges' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {badges.map((b) => (
            <div
              key={b.name}
              className={`rounded-2xl p-4 border flex items-start gap-3 ${
                b.earned
                  ? 'bg-white dark:bg-[#131622] border-amber-400/50'
                  : 'bg-zinc-50 dark:bg-[#0F121D] border-zinc-200 dark:border-zinc-800 opacity-60'
              }`}
            >
              <div
                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                  b.earned ? 'nexora-gradient text-white' : 'bg-zinc-200 dark:bg-zinc-800 text-zinc-500'
                }`}
              >
                <Award className="w-5 h-5" />
              </div>
              <div>
                <p className="text-sm font-display font-bold">{b.name}</p>
                <p className="text-xs text-zinc-500">{b.desc}</p>
                <p className={`text-[11px] font-semibold mt-1 ${b.earned ? 'text-amber-600 dark:text-amber-400' : 'text-zinc-400'}`}>
                  {b.earned ? 'Unlocked' : 'Locked'}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== LEAGUE EXPLORER & STANDINGS ===================== */
export function LeagueExplorerScreen() {
  const [league, setLeague] = useState('eng.1');
  const [rows, setRows] = useState<SportsStandingRow[]>([]);
  const [title, setTitle] = useState('');
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchSportsStandings(league)
      .then((res) => {
        setRows(res.rows || []);
        setTitle(res.leagueName || league);
        setFetchedAt(res.fetchedAt || Date.now());
        setNotice(res.notice || null);
      })
      .catch((err) => {
        setRows([]);
        setNotice(err instanceof Error ? err.message : 'Standings unavailable.');
      })
      .finally(() => setLoading(false));
  }, [league]);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 space-y-3">
        <div>
          <h2 className="font-display font-extrabold text-xl">{title || 'League Standings'}</h2>
          <p className="text-xs text-zinc-500">
            Official ESPN table {fetchedAt ? `· Updated ${formatTimeStamp(fetchedAt)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {[
            ['eng.1', 'Premier League'],
            ['esp.1', 'La Liga'],
            ['ita.1', 'Serie A'],
            ['ger.1', 'Bundesliga'],
            ['nba', 'NBA'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setLeague(id)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
                league === id ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">{notice || 'Standings data unavailable for this league.'}</p>
        </div>
      ) : (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 overflow-x-auto">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-zinc-200 dark:border-zinc-800 text-[11px] text-zinc-500 font-mono">
              <tr>
                <th className="py-3 px-4">#</th>
                <th className="py-3 px-2">Team</th>
                <th className="py-3 px-2 text-right">W</th>
                <th className="py-3 px-2 text-right">D</th>
                <th className="py-3 px-2 text-right">L</th>
                <th className="py-3 px-2 text-right">Diff</th>
                <th className="py-3 px-4 text-right">Pts</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {rows.map((r) => (
                <tr key={r.team} className="hover:bg-zinc-50 dark:hover:bg-zinc-900/60">
                  <td className="py-3 px-4 font-mono text-xs text-zinc-400 tabular-nums">{r.rank}</td>
                  <td className="py-3 px-2 font-semibold flex items-center gap-2">
                    {r.logo && isSafeUrl(r.logo) && (
                      <img src={r.logo} alt="" referrerPolicy="no-referrer" className="w-5 h-5 object-contain shrink-0" />
                    )}
                    <span className="truncate">{r.team}</span>
                  </td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums">{r.wins}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-500">{r.draws}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums">{r.losses}</td>
                  <td className="py-3 px-2 text-right font-mono tabular-nums text-zinc-500">{r.diff}</td>
                  <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-purple-600 dark:text-purple-400">
                    {r.points}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ===================== VERIFIED SPORTS NEWS RADAR ===================== */
export function SportsNewsRadarScreen() {
  const [sport, setSport] = useState('football');
  const [articles, setArticles] = useState<SportsNewsArticle[]>([]);
  const [fetchedAt, setFetchedAt] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetchSportsNews(sport)
      .then((res) => {
        setArticles(res.articles || []);
        setFetchedAt(res.fetchedAt || Date.now());
      })
      .catch(() => setArticles([]))
      .finally(() => setLoading(false));
  }, [sport]);

  return (
    <div className="max-w-4xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-extrabold text-xl">Verified Sports News Radar</h2>
          <p className="text-xs text-zinc-500">
            ESPN News Feed {fetchedAt ? `· Updated ${formatTimeStamp(fetchedAt)}` : ''}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {['football', 'basketball', 'cricket', 'tennis'].map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSport(s)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize ${
                sport === s ? 'nexora-gradient text-white' : 'bg-zinc-100 dark:bg-zinc-900 text-zinc-600 dark:text-zinc-300'
              }`}
            >
              {s}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : articles.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No verified headlines returned for this sport right now.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {articles.map((a, idx) => (
            <a
              key={idx}
              href={isSafeUrl(a.link) ? a.link : '#'}
              target="_blank"
              rel="noopener noreferrer"
              className="group rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 hover:border-purple-500/50 overflow-hidden flex flex-col transition-colors"
            >
              {a.image && isSafeUrl(a.image) && (
                <img src={a.image} alt="" referrerPolicy="no-referrer" className="w-full h-40 object-cover" />
              )}
              <div className="p-4 flex-1 flex flex-col gap-2">
                <h3 className="font-display font-bold text-sm leading-snug group-hover:text-purple-600 dark:group-hover:text-purple-400">
                  {a.headline}
                </h3>
                {a.description && (
                  <p className="text-xs text-zinc-600 dark:text-zinc-400 line-clamp-3 flex-1">{a.description}</p>
                )}
                <div className="pt-2 flex items-center justify-between text-[11px] text-zinc-400">
                  <span className="truncate">
                    {a.byline} · {a.published ? new Date(a.published).toLocaleDateString() : ''}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                </div>
              </div>
            </a>
          ))}
        </div>
      )}
    </div>
  );
}

/* ===================== AI MATCH PREDICTOR / COMPARISON LAB / QUIZ ARENA ===================== */
export function SportsAiLabScreen({ mode }: { mode: 'predictor' | 'compare' | 'quiz' }) {
  const { showToast } = useNexora();
  const [inputA, setInputA] = useState('');
  const [inputB, setInputB] = useState('');
  const [sport, setSport] = useState('Football');
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);

  const run = async () => {
    if (busy) return;
    setBusy(true);
    try {
      let prompt = '';
      if (mode === 'predictor') {
        if (!inputA.trim()) return;
        prompt = `Give a balanced, tactical pre-match preview for this ${sport} matchup: "${inputA.trim()}". Cover key strengths, tactical factors, and players to watch. Do NOT fabricate live statistics or betting odds. Remind briefly that this is informational entertainment only.`;
      } else if (mode === 'compare') {
        if (!inputA.trim() || !inputB.trim()) return;
        prompt = `Compare these two ${sport} teams or players objectively: "${inputA.trim()}" vs "${inputB.trim()}". Highlight playstyles, strengths, weaknesses, and iconic traits without fabricating current-season exact stats.`;
      } else {
        prompt = `Create a fun 5-question ${sport} trivia quiz (multiple choice A/B/C/D) about ${inputA.trim() || 'global classics & rules'}, followed by a hidden-at-the-bottom Answer Key.`;
      }
      const res = await callNexoraChatGpt({ mode: 'chat', prompt });
      setResult(res.text);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'AI Sports request failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display font-bold text-lg">
              {mode === 'predictor'
                ? 'AI Match Tactical Preview'
                : mode === 'compare'
                ? 'Team & Player Comparison Lab'
                : 'Live AI Sports Quiz Arena'}
            </h2>
            <p className="text-xs text-zinc-500">
              Powered by live OpenAI ChatGPT · Informational entertainment only (zero betting or odds).
            </p>
          </div>
          <select
            value={sport}
            onChange={(e) => setSport(e.target.value)}
            className="px-3 py-1.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-xs font-semibold"
          >
            <option>Football</option>
            <option>Cricket</option>
            <option>Basketball</option>
            <option>Tennis</option>
            <option>Volleyball</option>
          </select>
        </div>

        {mode === 'compare' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              type="text"
              value={inputA}
              onChange={(e) => setInputA(e.target.value)}
              placeholder="First team or player (e.g. Arsenal)"
              className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
            <input
              type="text"
              value={inputB}
              onChange={(e) => setInputB(e.target.value)}
              placeholder="Second team or player (e.g. Liverpool)"
              className="px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>
        ) : (
          <input
            type="text"
            value={inputA}
            onChange={(e) => setInputA(e.target.value)}
            placeholder={
              mode === 'predictor'
                ? 'e.g. Real Madrid vs Barcelona'
                : 'Optional topic (e.g. World Cup history, IPL records)'
            }
            className="w-full px-4 py-2.5 rounded-xl bg-zinc-100 dark:bg-zinc-900 text-sm focus:outline-none focus:ring-2 focus:ring-purple-500"
          />
        )}

        <button
          type="button"
          onClick={run}
          disabled={busy || (mode !== 'quiz' && !inputA.trim()) || (mode === 'compare' && !inputB.trim())}
          className="min-h-[42px] px-5 rounded-xl nexora-gradient text-white text-xs font-display font-semibold inline-flex items-center gap-2 disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : mode === 'compare' ? (
            <Swords className="w-4 h-4" />
          ) : mode === 'quiz' ? (
            <Zap className="w-4 h-4" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          {mode === 'predictor' ? 'Analyze Matchup' : mode === 'compare' ? 'Compare' : 'Generate Quiz'}
        </button>
      </div>

      {result && (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 sm:p-6">
          <p className="text-sm whitespace-pre-wrap leading-relaxed text-zinc-800 dark:text-zinc-200">{result}</p>
        </div>
      )}
    </div>
  );
}

/* ===================== GLOBAL SPORTS CALENDAR ===================== */
export function GlobalSportsCalendarScreen() {
  const [items, setItems] = useState<Array<SportsMatch & { leagueLabel: string }>>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    Promise.allSettled([
      fetchSportsScoreboard('football', 'eng.1'),
      fetchSportsScoreboard('football', 'uefa.champions'),
      fetchSportsScoreboard('basketball', 'nba'),
      fetchSportsScoreboard('tennis', 'atp'),
    ])
      .then((results) => {
        const merged: Array<SportsMatch & { leagueLabel: string }> = [];
        for (const r of results) {
          if (r.status === 'fulfilled') {
            for (const m of r.value.matches) {
              merged.push({ ...m, leagueLabel: r.value.leagueName });
            }
          }
        }
        merged.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
        setItems(merged);
      })
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Array<SportsMatch & { leagueLabel: string }>>();
    for (const m of items) {
      const day = m.date
        ? new Date(m.date).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })
        : 'Upcoming';
      const arr = map.get(day) || [];
      arr.push(m);
      map.set(day, arr);
    }
    return Array.from(map.entries());
  }, [items]);

  return (
    <div className="max-w-3xl mx-auto w-full space-y-5">
      <div className="rounded-3xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 p-5 flex items-center gap-3">
        <Calendar className="w-5 h-5 text-purple-500 shrink-0" />
        <div>
          <h2 className="font-display font-bold text-lg">Global Sports Calendar</h2>
          <p className="text-xs text-zinc-500">Official upcoming &amp; active fixtures across Football, NBA, and ATP Tennis.</p>
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="w-5 h-5 animate-spin text-purple-600" />
        </div>
      ) : grouped.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#131622] border border-dashed border-zinc-300 dark:border-zinc-700 p-10 text-center">
          <p className="text-sm text-zinc-500">No fixtures currently listed across the monitored feeds.</p>
        </div>
      ) : (
        grouped.map(([day, list]) => (
          <section key={day} className="space-y-2.5">
            <h3 className="text-xs font-display font-bold uppercase tracking-wider text-zinc-500 px-1">{day}</h3>
            <div className="rounded-2xl bg-white dark:bg-[#131622] border border-zinc-200 dark:border-zinc-800 divide-y divide-zinc-100 dark:divide-zinc-800">
              {list.map((m) => (
                <div key={`${m.leagueLabel}_${m.id}`} className="p-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate">{m.shortName}</p>
                    <p className="text-[11px] text-zinc-500 truncate">{m.leagueLabel}</p>
                  </div>
                  <span className="font-mono text-xs text-zinc-500 shrink-0 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    {m.status === 'pre' && m.date
                      ? new Date(m.date).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                      : m.statusDetail}
                  </span>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
