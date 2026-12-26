export interface VietnameseWordEntry {
  word: string;
  hint: string;
  difficulty: 1 | 2 | 3;
}

// 42 curated, accurately spelled Vietnamese words & compound phrases (2–3 syllables).
export const VIETNAMESE_WORDS: VietnameseWordEntry[] = [
  // Difficulty 1 — Familiar, crisp 2-syllable words
  { word: 'BÌNH MINH', hint: 'Khoảnh khắc mặt trời vừa ló dạng đầu ngày', difficulty: 1 },
  { word: 'HOÀNG HÔN', hint: 'Lúc mặt trời dần khuất vào cuối buổi chiều', difficulty: 1 },
  { word: 'CẦU VỒNG', hint: 'Dải bảy sắc xuất hiện sau cơn mưa', difficulty: 1 },
  { word: 'MẶT TRĂNG', hint: 'Vệ tinh tự nhiên phát sáng dịu về đêm', difficulty: 1 },
  { word: 'SAO BĂNG', hint: 'Vệt sáng vụt qua bầu trời đêm để ước nguyện', difficulty: 1 },
  { word: 'BỜ BIỂN', hint: 'Nơi những con sóng vỗ vào bãi cát dài', difficulty: 1 },
  { word: 'ĐỒI CÁT', hint: 'Những triền cát vàng uốn lượn theo gió', difficulty: 1 },
  { word: 'DÒNG SUỐI', hint: 'Làn nước trong chảy róc rách qua khe núi', difficulty: 1 },
  { word: 'RỪNG XANH', hint: 'Không gian bạt ngàn cây cối tươi tốt', difficulty: 1 },
  { word: 'MÙA XUÂN', hint: 'Mùa đầu năm tràn ngập hoa nở ấm áp', difficulty: 1 },
  { word: 'GIÓ MÁT', hint: 'Làn khí nhẹ thổi qua làm dịu cái nắng', difficulty: 1 },
  { word: 'ĐÈN LỒNG', hint: 'Vật trang trí lung linh mỗi dịp Trung thu', difficulty: 1 },
  { word: 'TRÀ ĐÀO', hint: 'Thức uống giải khát thơm dịu vị trái cây', difficulty: 1 },
  { word: 'BÁNH CHƯNG', hint: 'Món ăn vuông vức biểu tượng ngày Tết Việt', difficulty: 1 },
  { word: 'PHỞ BÒ', hint: 'Món nước nổi tiếng với hương hồi quế nồng nàn', difficulty: 1 },

  // Difficulty 2 — Richer vocabulary, slightly trickier diacritics
  { word: 'TỰ TIN', hint: 'Cảm giác vững vàng tin vào khả năng bản thân', difficulty: 2 },
  { word: 'KIÊN NHẪN', hint: 'Giữ bình tĩnh và bền bỉ chờ đợi kết quả', difficulty: 2 },
  { word: 'SÁNG TẠO', hint: 'Nghĩ ra những ý tưởng mới mẻ và độc đáo', difficulty: 2 },
  { word: 'TẬP TRUNG', hint: 'Dành trọn sự chú ý vào một việc duy nhất', difficulty: 2 },
  { word: 'TRÍ NHỚ', hint: 'Khả năng lưu giữ và gợi lại thông tin', difficulty: 2 },
  { word: 'PHẢN XẠ', hint: 'Đáp ứng cực nhanh trước tác động bất ngờ', difficulty: 2 },
  { word: 'CHIẾN THẮNG', hint: 'Kết quả ngọt ngào sau khi vượt qua thử thách', difficulty: 2 },
  { word: 'HÀNH TRÌNH', hint: 'Chặng đường dài đầy trải nghiệm phía trước', difficulty: 2 },
  { word: 'KHÁM PHÁ', hint: 'Tìm hiểu và phát hiện những điều chưa biết', difficulty: 2 },
  { word: 'TÌNH BẠN', hint: 'Mối gắn bó chân thành giữa những người tri kỷ', difficulty: 2 },
  { word: 'HẠNH PHÚC', hint: 'Cảm giác vui vẻ, bình yên và trọn vẹn', difficulty: 2 },
  { word: 'KỶ NIỆM', hint: 'Dấu ấn đẹp đẽ lưu lại mãi trong ký ức', difficulty: 2 },
  { word: 'LẠC QUAN', hint: 'Luôn nhìn nhận mọi chuyện theo hướng tích cực', difficulty: 2 },
  { word: 'DŨNG CẢM', hint: 'Không chùn bước trước khó khăn hay nỗi sợ', difficulty: 2 },
  { word: 'CHÂN THÀNH', hint: 'Cư xử thật lòng, không chút giả dối', difficulty: 2 },

  // Difficulty 3 — 3-syllable expressions & thoughtful Vietnamese terms
  { word: 'NHÀ THÁM HIỂM', hint: 'Người dũng cảm đi khám phá những vùng đất mới', difficulty: 3 },
  { word: 'MÂY BỒNG BỀNH', hint: 'Những đám mây trắng nhẹ trôi lơ lửng trên trời', difficulty: 3 },
  { word: 'PHÁO HOA RỰC', hint: 'Màn trình diễn ánh sáng rực rỡ đêm giao thừa', difficulty: 3 },
  { word: 'TRÍ TUỆ SÁNG', hint: 'Đầu óc minh mẫn, nhanh nhạy trước mọi câu hỏi', difficulty: 3 },
  { word: 'HOA HƯỚNG DƯƠNG', hint: 'Loài hoa vàng rực luôn hướng về phía mặt trời', difficulty: 3 },
  { word: 'BÁNH MÌ GIÒN', hint: 'Món ăn sáng đường phố nổi tiếng khắp thế giới', difficulty: 3 },
  { word: 'ĐÈN ĐƯỜNG VÀNG', hint: 'Ánh sáng ấm áp soi lối mỗi tối trên phố', difficulty: 3 },
  { word: 'BẦU TRỜI XANH', hint: 'Khoảng không cao rộng trong vắt những ngày nắng', difficulty: 3 },
  { word: 'CHÂN TRỜI XA', hint: 'Đường ranh giới nơi trời và biển gặp nhau', difficulty: 3 },
  { word: 'GIẤC MƠ ĐẸP', hint: 'Những khung cảnh êm đềm xuất hiện khi say ngủ', difficulty: 3 },
  { word: 'VƯỜN HOA THƠM', hint: 'Góc thiên nhiên ngập tràn hương sắc mỗi sáng', difficulty: 3 },
  { word: 'NỤ CƯỜI TƯƠI', hint: 'Biểu cảm lan tỏa niềm vui đến mọi người', difficulty: 3 },
];
