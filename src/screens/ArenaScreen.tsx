import React, { useState } from 'react';
import {
  Check,
  Copy,
  KeyRound,
  Plus,
  Search,
  Swords,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  Zap,
  X,
} from 'lucide-react';
import {
  CloudProfile,
  DuelGameId,
  FriendRequestRecord,
  MatchRoom,
} from '../core/types';
import {
  acceptFriendRequest,
  challengeFriend,
  createPrivateRoom,
  findProfileByFriendCode,
  joinMatchRoom,
  joinRoomByCode,
  quickMatch,
  removeFriendEdge,
  sendFriendRequest,
} from '../core/socialService';
import { getGameById } from '../data/games';
import { BrainyMascot } from '../components/BrainyMascot';
import { GameStickerTile } from '../components/GameArtwork';
import { AmbientBackdrop } from '../components/VisualFX';
import { soundEngine } from '../core/soundEngine';

interface ArenaScreenProps {
  profile: CloudProfile | null;
  authLoading: boolean;
  onSignIn: () => void;
  friendEdges: FriendRequestRecord[];
  incomingInvites: MatchRoom[];
  onEnterRoom: (room: MatchRoom) => void;
  onToast: (msg: string) => void;
}

const DUEL_GAMES: DuelGameId[] = ['caro-ai', 'stroop', 'speed-math', 'memory-grid'];

export const ArenaScreen: React.FC<ArenaScreenProps> = ({
  profile,
  authLoading,
  onSignIn,
  friendEdges,
  incomingInvites,
  onEnterRoom,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'match' | 'friends'>('match');
  const [selectedGame, setSelectedGame] = useState<DuelGameId>('caro-ai');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [friendCodeInput, setFriendCodeInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);

  const pendingIncoming = profile
    ? friendEdges.filter((e) => e.status === 'pending' && e.toUid === profile.uid)
    : [];
  const pendingOutgoing = profile
    ? friendEdges.filter((e) => e.status === 'pending' && e.fromUid === profile.uid)
    : [];
  const acceptedFriends = profile
    ? friendEdges.filter((e) => e.status === 'accepted')
    : [];

  const handleCopyFriendCode = async () => {
    if (!profile) return;
    soundEngine.playTap();
    try {
      await navigator.clipboard.writeText(profile.friendCode);
      setCopiedCode(true);
      onToast('Đã sao chép mã kết bạn!');
      window.setTimeout(() => setCopiedCode(false), 1800);
    } catch {
      onToast(`Mã của bạn: ${profile.friendCode}`);
    }
  };

  const handleQuickMatch = async () => {
    if (!profile || busy) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const room = await quickMatch(profile, selectedGame);
      onEnterRoom(room);
    } catch {
      onToast('Không thể ghép trận lúc này, thử lại nhé!');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateRoom = async () => {
    if (!profile || busy) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const room = await createPrivateRoom(profile, selectedGame);
      onEnterRoom(room);
    } catch {
      onToast('Chưa tạo được phòng, thử lại nhé!');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinByCode = async () => {
    if (!profile || busy || !roomCodeInput.trim()) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const res = await joinRoomByCode(profile, roomCodeInput);
      if (res === 'not_found') onToast('Không tìm thấy phòng với mã này!');
      else if (res === 'full') onToast('Phòng này đã đủ người hoặc đã kết thúc.');
      else if (res === 'self') onToast('Bạn đang là chủ phòng này rồi!');
      else onEnterRoom(res);
    } catch {
      onToast('Vào phòng thất bại, kiểm tra mã nhé!');
    } finally {
      setBusy(false);
    }
  };

  const handleAddFriend = async () => {
    if (!profile || busy || !friendCodeInput.trim()) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const found = await findProfileByFriendCode(friendCodeInput);
      if (!found) {
        onToast('Không tìm thấy mã kết bạn (vd: BR-4F2K).');
      } else {
        const res = await sendFriendRequest(profile, found);
        if (res === 'self') onToast('Đây là mã của chính bạn đó!');
        else if (res === 'already') onToast('Hai bạn đã gửi lời mời hoặc đã kết bạn rồi!');
        else {
          onToast(`Đã gửi lời mời kết bạn tới ${found.displayName}!`);
          setFriendCodeInput('');
        }
      }
    } catch {
      onToast('Gửi lời mời thất bại, thử lại nhé!');
    } finally {
      setBusy(false);
    }
  };

  const handleChallengeFriend = async (friendUid: string) => {
    if (!profile || busy) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const room = await challengeFriend(profile, friendUid, selectedGame);
      onEnterRoom(room);
    } catch {
      onToast('Chưa gửi được lời thách đấu!');
    } finally {
      setBusy(false);
    }
  };

  const handleAcceptInvite = async (room: MatchRoom) => {
    if (!profile || busy) return;
    soundEngine.playTap();
    setBusy(true);
    try {
      const joined = await joinMatchRoom(profile, room);
      onEnterRoom(joined);
    } catch {
      onToast('Lời mời này đã hết hạn rồi!');
    } finally {
      setBusy(false);
    }
  };

  // ---- Signed Out View ----
  if (!profile) {
    return (
      <div className="relative bg-wash-arena min-h-full px-5 pt-6 pb-28 overflow-hidden flex flex-col">
        <AmbientBackdrop variant="arena" />
        <header className="relative z-10 text-center pb-3">
          <h1 className="font-display font-bold text-[44px] leading-none text-slate-950 dark:text-white">
            ĐẤU 2P
          </h1>
          <div className="-mt-3 flex justify-center">
            <BrainyMascot mood="celebrate" size={142} />
          </div>
        </header>

        <div className="relative z-10 bg-white/95 dark:bg-slate-800/95 rounded-[28px] border-2 border-slate-900/15 dark:border-slate-700 p-5 shadow-xl text-center space-y-4 mt-1">
          <h2 className="font-extrabold text-lg text-slate-900 dark:text-white">
            Kết bạn & So tài trực tiếp!
          </h2>
          <p className="text-sm font-medium text-slate-600 dark:text-slate-300 leading-relaxed">
            Đăng nhập nhanh bằng Google để nhận <strong>mã kết bạn riêng</strong>, mời bạn chơi
            <strong> Caro 2P & Đua điểm tốc độ</strong>, và lưu danh lên <strong>Bảng xếp hạng</strong>!
          </p>

          <div className="grid grid-cols-3 gap-2 text-[11px] font-bold pt-1">
            <div className="rounded-2xl bg-pink-50 dark:bg-pink-500/15 text-pink-700 dark:text-pink-200 p-2.5">
              <Users className="w-5 h-5 mx-auto mb-1" />
              Kết bạn
            </div>
            <div className="rounded-2xl bg-indigo-50 dark:bg-indigo-500/15 text-indigo-700 dark:text-indigo-200 p-2.5">
              <Swords className="w-5 h-5 mx-auto mb-1" />
              Ghép 2P
            </div>
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-500/15 text-amber-700 dark:text-amber-200 p-2.5">
              <Zap className="w-5 h-5 mx-auto mb-1" />
              Leo rank
            </div>
          </div>

          <button
            type="button"
            disabled={authLoading}
            onClick={() => {
              soundEngine.playTap();
              onSignIn();
            }}
            className="w-full h-14 rounded-2xl bg-gradient-to-r from-[#EC4899] via-[#A855F7] to-[#6366F1] border-b-[5px] border-indigo-900 text-white font-display font-bold text-lg tracking-wide shadow-lg btn-3d btn-shimmer cursor-pointer disabled:opacity-60"
          >
            {authLoading ? 'Đang kết nối...' : 'Đăng nhập bằng Google'}
          </button>
          <p className="text-[11px] text-slate-400">
            Bạn vẫn có thể chơi đơn leo chỉ số ở mục Hôm nay mà không cần đăng nhập.
          </p>
        </div>
      </div>
    );
  }

  // ---- Signed In View ----
  return (
    <div className="relative bg-wash-arena min-h-full px-5 pt-4 pb-28 overflow-hidden">
      <AmbientBackdrop variant="arena" />

      <header className="relative z-10 text-center pb-3">
        <h1 className="font-display font-bold text-[40px] leading-none text-slate-950 dark:text-white">
          ĐẤU TRƯỜNG 2P
        </h1>
        <p className="text-xs font-bold text-slate-900/80 dark:text-slate-200 mt-1">
          So tài cùng bạn bè · Cộng điểm leo rank!
        </p>
      </header>

      {/* Player Friend Code Card */}
      <div className="relative z-10 bg-white/95 dark:bg-slate-800/95 rounded-[24px] border-2 border-slate-900/15 dark:border-slate-700 p-3.5 shadow-md flex items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className="w-11 h-11 rounded-2xl flex items-center justify-center font-display font-bold text-xl text-white border-2 border-white shadow shrink-0"
            style={{
              background: `linear-gradient(135deg, hsl(${profile.avatarHue}, 85%, 60%), hsl(${(profile.avatarHue + 50) % 360}, 85%, 48%))`,
            }}
          >
            {profile.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <div className="font-extrabold text-sm text-slate-900 dark:text-white truncate">
              {profile.displayName}
            </div>
            <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
              Index {profile.brainIndex} · Thắng {profile.totalWins2P}/{profile.totalMatches2P}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleCopyFriendCode}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-500/20 border-2 border-indigo-200 dark:border-indigo-700 text-indigo-700 dark:text-indigo-200 font-display font-bold text-sm tracking-wide shrink-0 btn-3d cursor-pointer"
        >
          <span>{profile.friendCode}</span>
          {copiedCode ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
        </button>
      </div>

      {/* Live Incoming Duel Invites */}
      {incomingInvites.length > 0 && (
        <div className="relative z-10 space-y-2 mb-4">
          {incomingInvites.map((inv) => {
            const g = getGameById(inv.gameId);
            return (
              <div
                key={inv.id}
                className="flex items-center justify-between gap-2 bg-[#FACC15] border-2 border-slate-900 rounded-2xl p-3 shadow-md animate-pop-in"
              >
                <div className="min-w-0">
                  <div className="text-xs font-extrabold text-slate-950 truncate">
                    ⚔️ {inv.hostName} thách đấu {g.title}!
                  </div>
                  <div className="text-[11px] font-bold text-slate-800">
                    Bấm để vào trận trực tiếp ngay
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleAcceptInvite(inv)}
                  className="px-3.5 py-2 rounded-xl bg-slate-950 text-white text-xs font-extrabold shrink-0 btn-3d cursor-pointer"
                >
                  Đấu ngay
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Sub-tabs: Ghép trận | Bạn bè */}
      <div className="relative z-10 flex gap-1.5 p-1.5 bg-white/90 dark:bg-slate-800/90 rounded-2xl border-2 border-slate-900/10 dark:border-slate-700 shadow-sm mb-4">
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setSubTab('match');
          }}
          className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'match'
              ? 'bg-gradient-to-r from-[#EC4899] to-[#8B5CF6] text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Swords className="w-4 h-4" />
          <span>Ghép trận 2P</span>
        </button>
        <button
          type="button"
          onClick={() => {
            soundEngine.playTap();
            setSubTab('friends');
          }}
          className={`flex-1 py-2.5 rounded-xl text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
            subTab === 'friends'
              ? 'bg-gradient-to-r from-[#6366F1] to-[#0EA5E9] text-white shadow'
              : 'text-slate-600 dark:text-slate-300'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>
            Bạn bè ({acceptedFriends.length})
            {pendingIncoming.length > 0 ? ` · +${pendingIncoming.length}` : ''}
          </span>
        </button>
      </div>

      {/* ---- TAB 1: MATCHMAKING ---- */}
      {subTab === 'match' && (
        <div className="relative z-10 space-y-4">
          <div className="grid grid-cols-2 gap-2.5">
            {DUEL_GAMES.map((gid) => {
              const g = getGameById(gid);
              const selected = selectedGame === gid;
              return (
                <button
                  key={gid}
                  type="button"
                  onClick={() => {
                    soundEngine.playTap();
                    setSelectedGame(gid);
                  }}
                  className={`flex flex-col items-center text-center p-3 rounded-[22px] border-2 transition-all btn-3d cursor-pointer ${
                    selected
                      ? 'bg-white dark:bg-slate-800 border-slate-900 dark:border-[#FACC15] border-b-[5px] shadow-md scale-[1.02]'
                      : 'bg-white/75 dark:bg-slate-800/75 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <GameStickerTile gameId={gid} size="sm" />
                  <div className="font-extrabold text-xs text-slate-900 dark:text-white mt-2 leading-tight">
                    {gid === 'caro-ai' ? 'Cờ Caro 2P' : `${g.title} 2P`}
                  </div>
                  <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 mt-0.5">
                    {gid === 'caro-ai' ? 'Đánh lượt X / O' : 'Đua điểm cùng đề'}
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleQuickMatch}
            className="w-full h-14 rounded-2xl bg-gradient-to-r from-[#F97316] via-[#EC4899] to-[#8B5CF6] border-b-[5px] border-purple-950 text-white font-display font-bold text-xl tracking-wide shadow-lg flex items-center justify-center gap-2 btn-3d btn-shimmer cursor-pointer disabled:opacity-60"
          >
            <Zap className="w-5 h-5 fill-current" />
            <span>{busy ? 'Đang tìm phòng...' : 'Ghép trận nhanh'}</span>
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={handleCreateRoom}
            className="w-full h-12 rounded-2xl bg-[#0F172A] dark:bg-white border-b-[4px] border-slate-700 dark:border-slate-300 text-white dark:text-slate-950 font-bold text-sm flex items-center justify-center gap-2 btn-3d cursor-pointer disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo phòng riêng lấy mã 6 ký tự</span>
          </button>

          {/* Join by room code */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-3 shadow-sm flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
            <input
              type="text"
              maxLength={6}
              value={roomCodeInput}
              onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
              placeholder="Nhập mã phòng..."
              className="flex-1 min-w-0 bg-transparent text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none tracking-widest uppercase"
            />
            <button
              type="button"
              disabled={busy || roomCodeInput.length < 6}
              onClick={handleJoinByCode}
              className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs font-extrabold btn-3d cursor-pointer disabled:opacity-40 shrink-0"
            >
              Vào phòng
            </button>
          </div>
        </div>
      )}

      {/* ---- TAB 2: FRIENDS ---- */}
      {subTab === 'friends' && (
        <div className="relative z-10 space-y-4">
          {/* Add friend by code */}
          <div className="bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-3 shadow-sm space-y-2">
            <label className="text-xs font-extrabold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <UserPlus className="w-4 h-4 text-indigo-500" />
              Thêm bạn bằng mã (VD: BR-4F2K)
            </label>
            <div className="flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 ml-1 shrink-0" />
              <input
                type="text"
                maxLength={7}
                value={friendCodeInput}
                onChange={(e) => setFriendCodeInput(e.target.value.toUpperCase())}
                placeholder="BR-XXXX"
                className="flex-1 min-w-0 bg-transparent text-sm font-bold text-slate-900 dark:text-white placeholder:text-slate-400 outline-none tracking-wider uppercase"
              />
              <button
                type="button"
                disabled={busy || friendCodeInput.trim().length < 4}
                onClick={handleAddFriend}
                className="px-4 py-2 rounded-xl bg-[#10B981] border-b-[3px] border-emerald-800 text-white text-xs font-extrabold btn-3d cursor-pointer disabled:opacity-40 shrink-0"
              >
                Kết bạn
              </button>
            </div>
          </div>

          {/* Pending incoming requests */}
          {pendingIncoming.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-200 px-1">
                Lời mời kết bạn mới ({pendingIncoming.length})
              </h3>
              {pendingIncoming.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 rounded-2xl border-2 border-emerald-300 dark:border-emerald-700 p-3 shadow-sm"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                      {req.fromName}
                    </div>
                    <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      Brain Index: {req.fromBrainIndex}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playCorrect(2);
                        void acceptFriendRequest(req.id).then(() => onToast('Đã kết bạn thành công!'));
                      }}
                      className="w-9 h-9 rounded-xl bg-[#22C55E] text-white flex items-center justify-center btn-3d cursor-pointer"
                      aria-label="Chấp nhận"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playTap();
                        void removeFriendEdge(req.id);
                      }}
                      className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 flex items-center justify-center btn-3d cursor-pointer"
                      aria-label="Từ chối"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Accepted Friends List */}
          <div className="space-y-2">
            <h3 className="text-xs font-extrabold text-slate-800 dark:text-slate-200 px-1 flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
              Danh sách bạn bè · Đang chọn đấu: {selectedGame === 'caro-ai' ? 'Caro 2P' : getGameById(selectedGame).title}
            </h3>

            {acceptedFriends.length === 0 ? (
              <div className="bg-white/85 dark:bg-slate-800/80 rounded-2xl border-2 border-dashed border-slate-300 dark:border-slate-700 p-5 text-center space-y-1">
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  Chưa có bạn bè nào
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Gửi mã <strong className="text-indigo-600 dark:text-indigo-300">{profile.friendCode}</strong> cho bạn bè để kết nối nhé!
                </p>
              </div>
            ) : (
              acceptedFriends.map((edge) => {
                const isFromMe = edge.fromUid === profile.uid;
                const friendUid = isFromMe ? edge.toUid : edge.fromUid;
                const friendName = isFromMe ? edge.toName : edge.fromName;
                const friendIdx = isFromMe ? edge.toBrainIndex : edge.fromBrainIndex;
                return (
                  <div
                    key={edge.id}
                    className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 rounded-2xl border-2 border-slate-200 dark:border-slate-700 p-3 shadow-sm"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-extrabold text-slate-900 dark:text-white truncate">
                        {friendName}
                      </div>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        Index {friendIdx}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleChallengeFriend(friendUid)}
                        className="px-3 py-2 rounded-xl bg-gradient-to-r from-[#EC4899] to-[#8B5CF6] text-white text-xs font-extrabold btn-3d cursor-pointer"
                      >
                        Mời đấu
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          soundEngine.playTap();
                          void removeFriendEdge(edge.id).then(() => onToast('Đã xóa khỏi danh sách bạn.'));
                        }}
                        aria-label="Hủy kết bạn"
                        className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {pendingOutgoing.length > 0 && (
            <div className="space-y-1.5 pt-1">
              <div className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                Đang chờ phản hồi ({pendingOutgoing.length})
              </div>
              {pendingOutgoing.map((req) => (
                <div
                  key={req.id}
                  className="flex items-center justify-between bg-white/60 dark:bg-slate-800/60 rounded-xl px-3 py-2 text-xs font-bold text-slate-600 dark:text-slate-300"
                >
                  <span className="truncate">{req.toName}</span>
                  <button
                    type="button"
                    onClick={() => void removeFriendEdge(req.id)}
                    className="text-[11px] text-rose-500 font-bold cursor-pointer"
                  >
                    Hủy
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
