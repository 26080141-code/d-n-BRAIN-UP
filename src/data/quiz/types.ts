export type QuizTopic =
  | 'science'
  | 'vn_history_geo'
  | 'culture_life'
  | 'quick_logic';

export interface QuizQuestion {
  id: string;
  topic: QuizTopic;
  difficulty: 1 | 2 | 3;
  question: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  funFact: string;
}

export const TOPIC_PREFIX: Record<QuizTopic, string> = {
  science: 'sci_',
  vn_history_geo: 'vnhg_',
  culture_life: 'cul_',
  quick_logic: 'log_',
};

export const TOPIC_LABEL_VI: Record<QuizTopic, string> = {
  science: 'Khoa học',
  vn_history_geo: 'Lịch sử & Địa lý VN',
  culture_life: 'Văn hóa & Đời sống',
  quick_logic: 'Logic nhanh',
};
