import { GameId, GameMeta, UpcomingGameMeta } from '../core/types';

export const GAMES: GameMeta[] = [
  {
    id: 'vua-tieng-viet',
    title: 'Vua Tiếng Việt',
    shortDesc: 'Xếp ô chữ xáo trộn thành từ đúng',
    pillar: 'logic',
    instructions: [
      'Chạm lần lượt các chữ cái để ghép thành từ tiếng Việt có nghĩa.',
      'Chạm lại ô đã chọn để hoàn tác. Dùng tối đa 2 gợi ý mỗi ván!',
    ],
    durationLabel: '60 giây · 3 tim',
    accentBg: 'from-indigo-500 to-violet-600',
    accentDark: 'bg-indigo-600',
    badgeColor: '#6366F1',
    maxExpectedRawScore: 320,
  },
  {
    id: 'noi-tu',
    title: 'Nối Từ',
    shortDesc: 'Đối đáp từ vựng cùng Bot hoặc bạn bè',
    pillar: 'logic',
    instructions: [
      'Dùng tiếng cuối của từ trước làm tiếng đầu cho từ ghép 2 tiếng mới.',
      'Mỗi lượt có 15 giây suy nghĩ, không lặp từ cũ — tối đa 2 gợi ý!',
    ],
    durationLabel: '15s/lượt · Bot & 2P',
    accentBg: 'from-indigo-500 to-fuchsia-600',
    accentDark: 'bg-indigo-600',
    badgeColor: '#6366F1',
    maxExpectedRawScore: 280,
  },
  {
    id: 'caro-ai',
    title: 'Cờ Caro AI',
    shortDesc: 'Đấu trí 5 ô liên tiếp cùng máy',
    pillar: 'logic',
    instructions: [
      'Chạm ô trống để đánh X (Tím). Nối 5 quân thẳng, ngang hoặc chéo để thắng!',
      'Cẩn thận nhé, máy AI biết chặn đường 3 mở và phản công nhanh lắm đấy.',
    ],
    durationLabel: 'Bàn 11×11 · Theo lượt',
    accentBg: 'from-violet-500 to-purple-700',
    accentDark: 'bg-violet-600',
    badgeColor: '#7C3AED',
    maxExpectedRawScore: 260,
  },
  {
    id: 'chimp-test',
    title: 'Thử thách Tinh tinh',
    shortDesc: 'Nhớ vị trí số ngay khi bị che',
    pillar: 'memory',
    instructions: [
      'Ghi nhớ vị trí các con số từ 1 trở đi trên bảng.',
      'Chạm vào số 1 các số còn lại sẽ ẩn đi — hãy bấm đúng thứ tự nhé!',
    ],
    durationLabel: '3 tim · Tăng dần',
    accentBg: 'from-emerald-400 to-teal-600',
    accentDark: 'bg-emerald-600',
    badgeColor: '#10B981',
    maxExpectedRawScore: 300,
  },
  {
    id: 'memory-grid',
    title: 'Ma trận Ô sáng',
    shortDesc: 'Chụp nhanh mẫu ô xanh ngọc',
    pillar: 'memory',
    instructions: [
      'Quan sát kỹ các ô màu xanh ngọc bật sáng trong 1,5 giây.',
      'Chạm lại chính xác tất cả các ô đó để lên lưới khó hơn!',
    ],
    durationLabel: '3 tim · Mở rộng lưới',
    accentBg: 'from-teal-400 to-emerald-600',
    accentDark: 'bg-teal-600',
    badgeColor: '#0D9488',
    maxExpectedRawScore: 320,
  },
  {
    id: 'stroop',
    title: 'Hiệu ứng Stroop',
    shortDesc: 'Chọn màu mực, bỏ qua nghĩa chữ',
    pillar: 'reflex',
    instructions: [
      'Nhìn thật nhanh và chọn đúng MÀU MỰC của chữ hiển thị.',
      'Đừng để nghĩa của chữ đánh lừa bạn! Combo càng cao đồng hồ càng nhanh.',
    ],
    durationLabel: '45 giây · 3 tim',
    accentBg: 'from-orange-400 to-rose-500',
    accentDark: 'bg-orange-500',
    badgeColor: '#F97316',
    maxExpectedRawScore: 340,
  },
  {
    id: 'speed-math',
    title: 'Toán Siêu tốc',
    shortDesc: 'Bấm Đúng hoặc Sai trong tích tắc',
    pillar: 'reflex',
    instructions: [
      'Kiểm tra nhanh phép tính trên màn hình đúng hay sai.',
      'Bấm nút ĐÚNG (xanh) hoặc SAI (đỏ) trước khi thanh thời gian cạn nhé!',
    ],
    durationLabel: '45 giây · 3 tim',
    accentBg: 'from-amber-400 to-orange-600',
    accentDark: 'bg-amber-500',
    badgeColor: '#F59E0B',
    maxExpectedRawScore: 340,
  },
  {
    id: 'bang-schulte',
    title: 'Bảng Schulte',
    shortDesc: 'Quét mắt tìm số siêu tốc ngoại vi',
    pillar: 'reflex',
    instructions: [
      'Chạm nhanh các con số theo đúng thứ tự yêu cầu trên bảng vuông.',
      'Giữ mắt vào chấm đỏ ở giữa để luyện tầm nhìn ngoại vi cực nhạy!',
    ],
    durationLabel: '3×3 / 5×5 / 6×6 · 3 chế độ',
    accentBg: 'from-orange-500 to-red-500',
    accentDark: 'bg-orange-600',
    badgeColor: '#F97316',
    maxExpectedRawScore: 340,
  },
];

export const UPCOMING_GAMES: UpcomingGameMeta[] = [
  {
    id: 'nha-thong-thai',
    title: 'Nhà Thông Thái',
    shortDesc: 'Đố vui kiến thức nhanh mỗi ngày',
    pillar: 'logic',
  },
  {
    id: 'ai-la-gian-diep',
    title: 'Ai là gián điệp',
    shortDesc: 'Suy luận tìm điểm khác biệt',
    pillar: 'logic',
  },
  {
    id: 'co-vua',
    title: 'Cờ Vua',
    shortDesc: 'Giải thế cờ tàn & đấu trí AI',
    pillar: 'memory',
  },
];

export function getGameById(id: GameId): GameMeta {
  return GAMES.find((g) => g.id === id) ?? GAMES[0];
}
