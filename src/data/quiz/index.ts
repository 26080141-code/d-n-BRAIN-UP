import type { QuizQuestion, QuizTopic } from './types';

export * from './types';

export const QUIZ_TOPICS: QuizTopic[] = [
  'science',
  'vn_history_geo',
  'culture_life',
  'quick_logic',
];

/** Dynamically load a single quiz topic bundle to keep initial app load light */
export async function loadQuizTopic(topic: QuizTopic): Promise<QuizQuestion[]> {
  switch (topic) {
    case 'science': {
      const mod = await import('./science');
      return mod.scienceQuestions;
    }
    case 'vn_history_geo': {
      const mod = await import('./vn_history_geo');
      return mod.vnHistoryGeoQuestions;
    }
    case 'culture_life': {
      const mod = await import('./culture_life');
      return mod.cultureLifeQuestions;
    }
    case 'quick_logic': {
      const mod = await import('./quick_logic');
      return mod.quickLogicQuestions;
    }
  }
}

/** Dynamically load all quiz topics in parallel */
export async function loadAllQuizQuestions(): Promise<QuizQuestion[]> {
  const groups = await Promise.all(QUIZ_TOPICS.map((t) => loadQuizTopic(t)));
  return groups.flat();
}

/**
 * Shuffle the 4 answer choices using Fisher-Yates while accurately updating
 * correctIndex so it still points to the exact correct answer text.
 */
export function shuffleQuestionOptions(question: QuizQuestion): QuizQuestion {
  const tagged = question.options.map((text, idx) => ({
    text,
    isCorrect: idx === question.correctIndex,
  }));

  for (let i = tagged.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tagged[i], tagged[j]] = [tagged[j], tagged[i]];
  }

  const nextCorrectIndex = tagged.findIndex((item) => item.isCorrect) as 0 | 1 | 2 | 3;

  return {
    ...question,
    options: [
      tagged[0].text,
      tagged[1].text,
      tagged[2].text,
      tagged[3].text,
    ],
    correctIndex: nextCorrectIndex,
  };
}
