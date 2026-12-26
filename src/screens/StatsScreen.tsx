import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Copy,
  Check,
  Flame,
  Share2,
  Star,
  Trophy,
  X,
  Award,
  Crown,
  LogOut,
  Users,
  RefreshCw,
} from 'lucide-react';
import { CloudProfile, PlayerState } from '../core/types';
import { calculateBrainIndex, getLast14Days, getRankInfo, RANKS } from '../core/brainMath';
import { fetchLeaderboard } from '../core/socialService';
import { BrainyMascot } from '../components/BrainyMascot';
import { PillarShieldBadge } from '../components/GameArtwork';
import { RadarChart } from '../components/RadarChart';
import { AmbientBackdrop } from '../components/VisualFX';
import { soundEngine } from '../core/soundEngine';

interface StatsScreenProps {
  state: PlayerState;
  profile: CloudProfile | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onBack: () => void;
}

export const StatsScreen: React.FC<StatsScreenProps> = ({
  state,
  profile,
  onSignIn,
  onSignOut,
  onBack,
}) => {
  const [view, setView] = useState<'profile' | 'leaderboard'>('profile');
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [leaders, setLeaders] = useState<CloudProfile[]>([]);
  const [loadingLeaders, setLoadingLeaders] = useState(false);

  const brainIndex = calculateBrainIndex(state.pillarScores);
  const { current: rank, next: nextRank, progressPct } = getRankInfo(brainIndex);
  const last14 = getLast14Days();
  const activeDaysCount = last14.filter((d) => (state.history[d.key]?.sessions ?? 0) > 0).length;

  const loadLeaderboard = async () => {
    if (!profile) return;
    setLoadingLeaders(true);
    try {
      const list = await fetchLeaderboard(25);
      setLeaders(list);
    } catch {
      setLeaders([]);
    } finally {
      setLoadingLeaders(false);
    }
  };

  useEffect(() => {
    if (view === 'leaderboard' && profile) {
      void loadLeaderboard();
    }
  }, [view, profile?.uid]);

  const shareSummaryText = [
    `🧠 Brain Up V2 — Hồ sơ Não bộ của tôi`,
    `🏆 Cấp bậc: ${rank.name} (${brainIndex}/1000 điểm)`,
    `🔥 Chuỗi luyện tập: ${state.streak} ngày liên tiếp`,
    `⚔️ Thắng 2P: ${state.totalWins2P}/${state.totalMatches2P}`,
    `• Tư duy & Ngôn ngữ: ${state.pillarScores.logic}`,
    `• Trí nhớ: ${state.pillarScores.memory}`,
    `• Phản xạ & Tốc độ: ${state.pillarScores.reflex}`,
  ].join('\n');

  const handleCopy = async () => {
    soundEngine.playTap();
    try {
      await navigator.clipboard.writeText(shareSummaryText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const el = document.createElement('textarea');
      el.value = shareSummaryText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="relative bg-wash-stats min-h-full px-5 pt-4 pb-28 overflow-hidden">
      <AmbientBackdrop variant="stats" />

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between pb-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            onBack();
          }}
          aria-label="Quay về trang chủ"
          className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/10 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-900 dark:text-white btn-3d cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>

        <h1 className="text-base font-extrabold text-slate-950 dark:text-white">
          Chỉ số & Leo Rank
        </h1>

        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setShareOpen(true);
          }}
          aria-label="Chia sẻ thành tích"
          className="w-11 h-11 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-900/10 dark:border-slate-700 shadow-sm flex items-center justify-center text-slate-900 dark:text-white btn-3d cursor-pointer"
        >
          <Share2 className="w-5 h-5" />
        </button>
      </header>

      {/* Sub-tab switch: Hồ sơ của tôi | Bảng xếp hạng */}
      <div className="relative z-10 flex gap-1.5 p-1.5 bg-white/90 dark:bg-slate-800/90 rounded-2xl border-2 border-slate-900/10 dark:border-slate-700 shadow-sm mb-3">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setView('profile');
          }}
          className={`flex-1 py-2 rounded-xl text-xs font-extrabold cursor-pointer transition-all ${
            view === 'profile'
              ? 'bg-gradient-to-r from-[#38BDF8] to-[#6366F1] text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          Hồ sơ của tôi
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setView('leaderboard');
          }}
          className={`flex-1 py-2 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1 cursor-pointer transition-all ${
            view === 'leaderboard'
              ? 'bg-gradient-to-r from-[#F59E0B] to-[#F97316] text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Crown className="w-3.5 h-3.5" />
          <span>Bảng xếp hạng</span>
        </button>
      </div>

      {/* ---- LEADERBOARD VIEW ---- */}
      {view === 'leaderboard' && (
        <div className="relative z-10 space-y-3">
          {!profile ? (
            <div className="bg-white/95 dark:bg-slate-800 rounded-[28px] border-2 border-slate-900/10 dark:border-slate-700 p-5 text-center space-y-3 shadow-md">
              <BrainyMascot mood="wink" size={112} />
              <h2 className="font-extrabold text-lg text-slate-900 dark:text-white">
                Leo rank toàn cầu cùng Brain Up!
              </h2>
              <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                Đăng nhập Google để đồng bộ Brain Index, tranh hạng #1 và lưu giữ thành tích 2P.
              </p>
              <button
                type="button"
                onClick={onSignIn}
                className="w-full h-12 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#6366F1] border-b-4 border-indigo-900 text-white font-bold text-sm btn-3d btn-shimmer cursor-pointer"
              >
                Đăng nhập Google để vào bảng xếp hạng
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between px-1">
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <Users className="w-4 h-4 text-sky-600" />
                  <span>Top cao thủ theo Brain Index</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    void loadLeaderboard();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-indigo-700 dark:text-indigo-300 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingLeaders ? 'animate-spin' : ''}`} />
                  Làm mới
                </button>
              </div>

              {loadingLeaders && leaders.length === 0 ? (
                <div className="bg-white/80 dark:bg-slate-800/80 rounded-2xl p-6 text-center text-xs font-bold text-slate-500">
                  Đang tải bảng xếp hạng...
                </div>
              ) : leaders.length === 0 ? (
                <div className="bg-white/80 dark:bg-slate-800/80 rounded-2xl p-6 text-center text-xs font-bold text-slate-500">
                  Chưa có dữ liệu — hãy là người đầu tiên giữ ngôi #1!
                </div>
              ) : (
                <div className="space-y-2">
                  {leaders.map((p, idx) => {
                    const isMe = p.uid === profile.uid;
                    const pRank = getRankInfo(p.brainIndex).current;
                    const medalBg =
                      idx === 0
                        ? 'from-amber-300 via-yellow-400 to-orange-400 border-amber-700 text-slate-950'
                        : idx === 1
                        ? 'from-slate-200 via-slate-300 to-slate-400 border-slate-600 text-slate-950'
                        : idx === 2
                        ? 'from-orange-200 via-amber-400 to-orange-500 border-orange-800 text-slate-950'
                        : isMe
                        ? 'from-indigo-50 to-sky-50 dark:from-indigo-950/60 dark:to-sky-950/60 border-indigo-400 text-slate-900 dark:text-white'
                        : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white';

                    return (
                      <div
                        key={p.uid}
                        className={`flex items-center gap-3 rounded-2xl border-2 px-3.5 py-2.5 shadow-sm ${
                          idx <= 2 || isMe ? `bg-gradient-to-r ${medalBg}` : medalBg
                        }`}
                      >
                        <div className="w-7 text-center font-display font-bold text-lg tabular-nums shrink-0">
                          {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                        </div>

                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-extrabold truncate">
                            {p.displayName} {isMe ? '(Bạn)' : ''}
                          </div>
                          <div className="text-[11px] font-bold opacity-80">
                            {pRank.name} · Thắng 2P: {p.totalWins2P ?? 0}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="font-display font-bold text-xl leading-none tabular-nums">
                            {p.brainIndex}
                          </div>
                          <div className="text-[10px] font-bold opacity-75">Index</div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  soundEngine.playTap();
                  onSignOut();
                }}
                className="w-full h-11 mt-2 rounded-2xl bg-white/80 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Đăng xuất ({profile.friendCode})</span>
              </button>
            </>
          )}
        </div>
      )}

      {/* ---- MY PROFILE VIEW ---- */}
      {view === 'profile' && (
        <>
          <section className="relative z-10 flex flex-col items-center text-center pt-1 pb-4">
            <h2 className="font-display font-bold text-[42px] leading-none tracking-tight text-slate-950 dark:text-white uppercase">
              {rank.name}
            </h2>

            <div className="grid grid-cols-[1fr_auto_1fr] items-center w-full max-w-[330px] mt-1 gap-2">
              <div className="text-center">
                <div className="font-display font-bold text-3xl text-slate-950 dark:text-white tabular-nums leading-none">
                  {brainIndex}
                </div>
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mt-1">
                  Brain Index
                </div>
              </div>

              <BrainyMascot mood={brainIndex >= 450 ? 'celebrate' : 'happy'} size={136} />

              <div className="text-center">
                <div className="font-display font-bold text-3xl text-slate-950 dark:text-white tabular-nums leading-none">
                  {state.totalSessions}
                </div>
                <div className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mt-1">
                  lượt chơi
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 mt-3 w-full max-w-[290px] text-left">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <Flame className="w-4 h-4 text-[#F97316] fill-[#FACC15] shrink-0" />
                <span className="tabular-nums">{state.streak} ngày</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <Star className="w-4 h-4 text-amber-500 fill-amber-400 shrink-0" />
                <span className="tabular-nums">{state.totalXP.toLocaleString('vi-VN')} XP</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <Trophy className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                <span className="tabular-nums">Thắng 2P: {state.totalWins2P}</span>
              </div>
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900 dark:text-white">
                <Award className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                <span className="tabular-nums">{activeDaysCount}/14 ngày</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-3.5 mt-5">
              <PillarShieldBadge pillar="logic" score={state.pillarScores.logic} label="Tư duy" />
              <PillarShieldBadge pillar="memory" score={state.pillarScores.memory} label="Trí nhớ" />
              <PillarShieldBadge pillar="reflex" score={state.pillarScores.reflex} label="Phản xạ" />
            </div>
          </section>

          <section className="relative z-10 mt-2 bg-white dark:bg-slate-800 rounded-[26px] border-2 border-slate-900/10 dark:border-slate-700 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                  Hành trình 7 cấp bậc
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {nextRank
                    ? `Còn ${nextRank.minIndex - brainIndex} điểm nữa lên ${nextRank.name}`
                    : 'Bạn đã đạt đỉnh cao Siêu trí tuệ!'}
                </p>
              </div>
              <span className="font-display font-bold text-xl text-indigo-600 dark:text-indigo-400 tabular-nums">
                {progressPct}%
              </span>
            </div>

            <div className="h-3.5 w-full rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#6366F1] via-[#EC4899] via-60% to-[#FACC15] transition-all duration-300"
                style={{ width: `${Math.max(5, progressPct)}%` }}
              />
            </div>

            <div className="flex flex-wrap gap-x-2 gap-y-1 text-[11px] font-bold">
              {RANKS.map((r) => {
                const reached = brainIndex >= r.minIndex;
                return (
                  <span
                    key={r.level}
                    className={
                      r.level === rank.level
                        ? 'text-indigo-600 dark:text-indigo-300 underline decoration-2 underline-offset-2'
                        : reached
                        ? 'text-slate-700 dark:text-slate-200'
                        : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {r.name}
                    {r.level < 7 && <span className="text-slate-300 dark:text-slate-600 ml-2">→</span>}
                  </span>
                );
              })}
            </div>
          </section>

          <section className="relative z-10 mt-4 bg-white dark:bg-slate-800 rounded-[26px] border-2 border-slate-900/10 dark:border-slate-700 p-4 shadow-sm">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white mb-2 text-center">
              Biểu đồ Radar 3 trụ cột
            </h3>
            <RadarChart scores={state.pillarScores} />
          </section>

          <section className="relative z-10 mt-4 bg-white dark:bg-slate-800 rounded-[26px] border-2 border-slate-900/10 dark:border-slate-700 p-4 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Lịch luyện tập 14 ngày
              </h3>
              <span className="text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {activeDaysCount} ngày có chơi
              </span>
            </div>

            <div className="grid grid-cols-7 gap-2">
              {last14.map((day) => {
                const entry = state.history[day.key];
                const active = (entry?.sessions ?? 0) > 0;
                const fullDaily = entry?.dailyCompleted ?? false;
                return (
                  <div key={day.key} className="flex flex-col items-center gap-1">
                    <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500">
                      {day.weekday}
                    </span>
                    <div
                      title={`${day.key}: ${entry?.sessions ?? 0} lượt`}
                      className={`w-8 h-8 rounded-full flex items-center justify-center text-[11px] font-extrabold tabular-nums transition-transform ${
                        fullDaily
                          ? 'bg-[#FACC15] text-slate-950 border-2 border-slate-900 shadow-sm'
                          : active
                          ? 'bg-[#10B981] text-white shadow-sm'
                          : day.isToday
                          ? 'bg-indigo-50 dark:bg-indigo-950/60 border-2 border-dashed border-indigo-400 text-indigo-600 dark:text-indigo-300'
                          : 'bg-slate-100 dark:bg-slate-700/70 text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {day.dayNum}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <button
            type="button"
            onClick={() => {
              soundEngine.playTap();
              setShareOpen(true);
            }}
            className="relative z-10 w-full mt-4 h-13 rounded-2xl bg-gradient-to-r from-[#0F172A] via-[#312E81] to-[#6366F1] dark:from-sky-400 dark:to-indigo-400 border-b-[5px] border-indigo-950 dark:border-sky-700 text-white dark:text-slate-950 font-display font-bold text-lg tracking-wide flex items-center justify-center gap-2 shadow-md btn-3d btn-shimmer cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
            <span>Chia sẻ thành tích</span>
          </button>
        </>
      )}

      {/* Share Achievement Card Modal */}
      {shareOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-5">
          <div className="w-full max-w-[340px] bg-white dark:bg-slate-800 rounded-[32px] border-2 border-slate-900 dark:border-slate-600 overflow-hidden shadow-2xl animate-pop-in">
            <div className="bg-gradient-to-br from-[#38BDF8] via-[#A855F7] to-[#EC4899] p-5 text-white text-center relative">
              <button
                type="button"
                onClick={() => setShareOpen(false)}
                aria-label="Đóng"
                className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/25 flex items-center justify-center text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="text-xs font-extrabold tracking-widest opacity-90">BRAIN UP V2</div>
              <div className="font-display font-bold text-3xl mt-1 uppercase">{rank.name}</div>
              <div className="flex justify-center my-2">
                <BrainyMascot mood="celebrate" size={96} animate={false} />
              </div>
              <div className="font-display font-bold text-4xl tabular-nums leading-none">
                {brainIndex}
                <span className="text-lg opacity-80">/1000</span>
              </div>
              <div className="text-xs font-bold mt-1 opacity-90">
                Streak {state.streak} ngày · Thắng 2P: {state.totalWins2P}/{state.totalMatches2P}
              </div>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-indigo-50 dark:bg-indigo-950/50 rounded-2xl py-2.5">
                  <div className="text-[11px] font-bold text-indigo-600 dark:text-indigo-300">Tư duy</div>
                  <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                    {state.pillarScores.logic}
                  </div>
                </div>
                <div className="bg-emerald-50 dark:bg-emerald-950/50 rounded-2xl py-2.5">
                  <div className="text-[11px] font-bold text-emerald-600 dark:text-emerald-300">Trí nhớ</div>
                  <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                    {state.pillarScores.memory}
                  </div>
                </div>
                <div className="bg-orange-50 dark:bg-orange-950/50 rounded-2xl py-2.5">
                  <div className="text-[11px] font-bold text-orange-600 dark:text-orange-300">Phản xạ</div>
                  <div className="font-display font-bold text-xl text-slate-900 dark:text-white tabular-nums">
                    {state.pillarScores.reflex}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopy}
                className={`w-full h-12 rounded-2xl font-bold text-sm flex items-center justify-center gap-2 border-b-4 btn-3d cursor-pointer ${
                  copied
                    ? 'bg-[#22C55E] border-emerald-800 text-white'
                    : 'bg-[#0F172A] dark:bg-[#FACC15] border-slate-700 dark:border-amber-600 text-white dark:text-slate-950'
                }`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Đã sao chép kết quả!' : 'Sao chép kết quả'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
