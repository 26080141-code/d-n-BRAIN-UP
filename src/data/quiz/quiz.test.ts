import assert from 'node:assert/strict';
import { loadQuizTopic, QUIZ_TOPICS, shuffleQuestionOptions } from './index';
import { TOPIC_PREFIX } from './types';

function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

async function runQuizBankTests() {
  const seenIds = new Set<string>();
  let totalCount = 0;

  for (const topic of QUIZ_TOPICS) {
    const questions = await loadQuizTopic(topic);
    assert.ok(
      questions.length >= 15,
      `Topic "${topic}" must have >= 15 questions, found ${questions.length}`
    );

    const diffCounts: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
    const prefix = TOPIC_PREFIX[topic];
    const idRegex = new RegExp(`^${prefix}\\d{4}$`);

    for (const q of questions) {
      // 1. Unique ID & prefix format
      assert.ok(idRegex.test(q.id), `Invalid ID format "${q.id}" for topic "${topic}"`);
      assert.ok(!seenIds.has(q.id), `Duplicate ID detected: "${q.id}"`);
      seenIds.add(q.id);

      // 2. Topic matches file
      assert.equal(q.topic, topic, `Question ${q.id} has mismatched topic "${q.topic}"`);

      // 3. Valid difficulty
      assert.ok([1, 2, 3].includes(q.difficulty), `Invalid difficulty on ${q.id}`);
      diffCounts[q.difficulty] += 1;

      // 4. Exactly 4 distinct non-empty options
      assert.equal(q.options.length, 4, `Question ${q.id} must have 4 options`);
      const normalizedSet = new Set(q.options.map((o) => o.trim().toLowerCase()));
      assert.equal(
        normalizedSet.size,
        4,
        `Question ${q.id} contains duplicate or blank options: ${JSON.stringify(q.options)}`
      );
      for (const opt of q.options) {
        assert.ok(opt.trim().length > 0, `Question ${q.id} has empty option`);
      }

      // 5. Valid correctIndex
      assert.ok(
        [0, 1, 2, 3].includes(q.correctIndex),
        `Question ${q.id} has invalid correctIndex ${q.correctIndex}`
      );

      // 6. funFact word limit (<= 25 whitespace-separated words)
      const words = countWords(q.funFact);
      assert.ok(
        words > 0 && words <= 25,
        `Question ${q.id} funFact has ${words} words (max 25): "${q.funFact}"`
      );

      // 7. Shuffle preserves correct answer mapping
      const correctText = q.options[q.correctIndex];
      const shuffled = shuffleQuestionOptions(q);
      assert.equal(
        shuffled.options[shuffled.correctIndex],
        correctText,
        `shuffleQuestionOptions broke correctIndex for ${q.id}`
      );
      assert.equal(
        new Set(shuffled.options).size,
        4,
        `shuffleQuestionOptions lost an option for ${q.id}`
      );
    }

    assert.ok(diffCounts[1] >= 5, `Topic "${topic}" needs >= 5 easy questions, got ${diffCounts[1]}`);
    assert.ok(diffCounts[2] >= 5, `Topic "${topic}" needs >= 5 medium questions, got ${diffCounts[2]}`);
    assert.ok(diffCounts[3] >= 5, `Topic "${topic}" needs >= 5 hard questions, got ${diffCounts[3]}`);

    totalCount += questions.length;
    console.log(`PASS [${topic}]: ${questions.length} câu (Dễ: ${diffCounts[1]}, TB: ${diffCounts[2]}, Khó: ${diffCounts[3]})`);
  }

  assert.ok(totalCount >= 60, `Total quiz count must be >= 60, got ${totalCount}`);
  console.log(`ALL QUIZ TESTS PASSED: ${totalCount} unique validated questions.`);
}

runQuizBankTests().catch((err) => {
  console.error('QUIZ TEST FAILED:', err);
  process.exit(1);
});
