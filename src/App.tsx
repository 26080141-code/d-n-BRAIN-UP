import React, { useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  CloudProfile,
  DuelGameId,
  FriendRequestRecord,
  GameId,
  GameResult,
  MatchRoom,
  NavTab,
  PlayerState,
} from './core/types';
import {
  applyDuelReward,
  applyGameResult,
  AppliedSessionMeta,
  loadPlayerState,
  savePlayerState,
} from './core/storage';
import { auth, signInWithGoogle, signOutAccount } from './core/firebase';
import {
  subscribeFriendEdges,
  subscribeMatchInvites,
  syncMyProfile,
} from './core/socialService';
import { soundEngine } from './core/soundEngine';
import { BottomNav } from './components/BottomNav';
import { GameShell } from './components/GameShell';
import { DuelMatchView } from './games/DuelMatchView';
import { HomeScreen } from './screens/HomeScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { ArenaScreen } from './screens/ArenaScreen';
import { StatsScreen } from './screens/StatsScreen';

export default function App() {
  const [state, setState] = useState<PlayerState>(() => loadPlayerState());
  const [activeTab, setActiveTab] = useState<NavTab>('home');
  const [activeGameId, setActiveGameId] = useState<GameId | null>(null);
  const [activeDuelRoom, setActiveDuelRoom] = useState<MatchRoom | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Firebase Auth & Cloud social state
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [profile, setProfile] = useState<CloudProfile | null>(null);
  const [friendEdges, setFriendEdges] = useState<FriendRequestRecord[]>([]);
  const [incomingInvites, setIncomingInvites] = useState<MatchRoom[]>([]);

  const stateRef = useRef<PlayerState>(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2500);
  }, []);

  // Sync Tailwind dark class + audio engine + localStorage
  useEffect(() => {
    const root = document.documentElement;
    if (state.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    soundEngine.setEnabled(state.soundEnabled);
    savePlayerState(state);
  }, [state]);

  // Listen to Firebase Auth state
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser) {
        try {
          const synced = await syncMyProfile(nextUser, stateRef.current);
          setProfile(synced);
          setState((prev) => ({
            ...prev,
            playerName:
              prev.playerName === 'Bạn mới' ? synced.displayName : prev.playerName,
            friendCode: synced.friendCode,
            avatarHue: synced.avatarHue,
            pillarScores: {
              logic: Math.max(prev.pillarScores.logic, synced.logicScore),
              memory: Math.max(prev.pillarScores.memory, synced.memoryScore),
              reflex: Math.max(prev.pillarScores.reflex, synced.reflexScore),
            },
            totalWins2P: Math.max(prev.totalWins2P, synced.totalWins2P ?? 0),
            totalMatches2P: Math.max(
              prev.totalMatches2P,
              synced.totalMatches2P ?? 0,
              prev.totalWins2P
            ),
          }));
        } catch {
          // Keep offline local state usable
        }
      } else {
        setProfile(null);
        setFriendEdges([]);
        setIncomingInvites([]);
      }
    });
    return unsub;
  }, []);

  // Live subscriptions for Friends & Match Invites (gated on authReady + uid)
  const uid = user?.uid ?? null;
  useEffect(() => {
    if (!authReady || !uid) return;
    const unsubFriends = subscribeFriendEdges(uid, setFriendEdges);
    const unsubInvites = subscribeMatchInvites(uid, setIncomingInvites);
    return () => {
      unsubFriends();
      unsubInvites();
    };
  }, [authReady, uid]);

  const handleSignIn = async () => {
    if (authBusy) return;
    setAuthBusy(true);
    try {
      await signInWithGoogle();
      showToast('Chào mừng bạn gia nhập Brain Up Arena!');
    } catch {
      showToast('Chưa đăng nhập được — bạn thử lại nhé!');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    try {
      await signOutAccount();
      setActiveDuelRoom(null);
      showToast('Đã đăng xuất tài khoản.');
    } catch {
      showToast('Đăng xuất chưa thành công.');
    }
  };

  const handleToggleTheme = () => {
    setState((prev) => ({
      ...prev,
      theme: prev.theme === 'dark' ? 'light' : 'dark',
    }));
  };

  const handleToggleSound = () => {
    setState((prev) => {
      const next = !prev.soundEnabled;
      showToast(next ? 'Đã bật âm thanh vui nhộn' : 'Đã tắt âm thanh');
      return { ...prev, soundEnabled: next };
    });
  };

  const handleStartGame = (id: GameId) => {
    setActiveDuelRoom(null);
    setActiveGameId(id);
  };

  const handleFinishSession = useCallback(
    (result: GameResult): AppliedSessionMeta => {
      const applied = applyGameResult(stateRef.current, result);
      stateRef.current = applied.nextState;
      setState(applied.nextState);
      if (auth.currentUser) {
        void syncMyProfile(auth.currentUser, applied.nextState)
          .then((synced) => setProfile(synced))
          .catch(() => {});
      }
      return applied;
    },
    []
  );

  const handleDuelReward = useCallback(
    (gameId: DuelGameId, outcome: 'win' | 'loss' | 'draw') => {
      const nextState = applyDuelReward(stateRef.current, gameId, outcome);
      stateRef.current = nextState;
      setState(nextState);
      if (auth.currentUser) {
        void syncMyProfile(auth.currentUser, nextState)
          .then((synced) => setProfile(synced))
          .catch(() => {});
      }
    },
    []
  );

  const nextDailyGameId =
    activeGameId && state.dailyGameIds.includes(activeGameId)
      ? state.dailyGameIds.find(
          (id) => id !== activeGameId && !state.dailyCompletedIds.includes(id)
        ) ?? null
      : null;

  const arenaBadge =
    incomingInvites.length +
    friendEdges.filter((e) => e.status === 'pending' && e.toUid === uid).length;

  const inFocusMode = Boolean(activeGameId || activeDuelRoom);

  return (
    <div className="min-h-screen w-full flex items-start md:items-center justify-center md:py-5 md:px-4">
      <div className="relative w-full md:max-w-[430px] min-h-screen md:min-h-0 md:h-[820px] md:max-h-[92vh] bg-[#F8FAFC] dark:bg-[#0F172A] md:rounded-[40px] md:border-[6px] md:border-white/90 dark:md:border-slate-800 md:shadow-[0_30px_76px_rgba(15,23,42,0.28)] flex flex-col overflow-x-hidden md:overflow-hidden">
        <main className="flex-1 w-full overflow-y-auto no-scrollbar">
          {activeDuelRoom && uid ? (
            <DuelMatchView
              initialRoom={activeDuelRoom}
              myUid={uid}
              onExit={() => {
                setActiveDuelRoom(null);
                setActiveTab('arena');
              }}
              onReward={handleDuelReward}
            />
          ) : activeGameId ? (
            <GameShell
              gameId={activeGameId}
              bestScore={state.bestScores[activeGameId] ?? 0}
              soundEnabled={state.soundEnabled}
              onToggleSound={handleToggleSound}
              onFinishSession={handleFinishSession}
              onExit={() => setActiveGameId(null)}
              nextDailyGameId={nextDailyGameId}
              onPlayNextDaily={(nextId) => setActiveGameId(nextId)}
            />
          ) : activeTab === 'home' ? (
            <HomeScreen
              state={state}
              onStartGame={handleStartGame}
              onToggleTheme={handleToggleTheme}
              onToggleSound={handleToggleSound}
              onOpenStats={() => setActiveTab('stats')}
              onOpenLibrary={() => setActiveTab('library')}
              onOpenArena={() => setActiveTab('arena')}
            />
          ) : activeTab === 'library' ? (
            <LibraryScreen state={state} onStartGame={handleStartGame} />
          ) : activeTab === 'arena' ? (
            <ArenaScreen
              profile={profile}
              authLoading={!authReady || authBusy}
              onSignIn={handleSignIn}
              friendEdges={friendEdges}
              incomingInvites={incomingInvites}
              onEnterRoom={(room) => setActiveDuelRoom(room)}
              onToast={showToast}
            />
          ) : (
            <StatsScreen
              state={state}
              profile={profile}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onBack={() => setActiveTab('home')}
            />
          )}
        </main>

        {!inFocusMode && (
          <BottomNav
            active={activeTab}
            onChange={setActiveTab}
            arenaBadge={arenaBadge}
          />
        )}

        {toast && (
          <div className="pointer-events-none fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full bg-slate-900 text-white text-xs font-bold shadow-lg animate-pop-in whitespace-nowrap">
            {toast}
          </div>
        )}
      </div>
    </div>
  );
}
