import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import type { QuizQuestion } from '@/types';

const MAX_RETRIES = 3;

/** Gemini APIで4択問題を生成 */
export async function generateQuizQuestions(
  text: string,
  chapterRange: string,
  numQuestions: number
): Promise<QuizQuestion[]> {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

  const model = genAI.getGenerativeModel({
    model: 'gemini-2.5-pro-preview-05-06',
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          questions: {
            type: SchemaType.ARRAY,
            items: {
              type: SchemaType.OBJECT,
              properties: {
                questionText: { type: SchemaType.STRING, description: '問題文' },
                choices: {
                  type: SchemaType.ARRAY,
                  items: { type: SchemaType.STRING },
                  description: '4つの選択肢',
                },
                correctIndex: { type: SchemaType.INTEGER, description: '正解の選択肢インデックス（0-3）' },
                explanation: { type: SchemaType.STRING, description: '解説文' },
              },
              required: ['questionText', 'choices', 'correctIndex', 'explanation'],
            },
          },
        },
        required: ['questions'],
      },
    },
  });

  const prompt = buildPrompt(text, chapterRange, numQuestions);

  // リトライ付き実行（指数バックオフ）
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.info(`Gemini API呼び出し: 章範囲=${chapterRange}, 問題数=${numQuestions}, 試行=${attempt}`);

      const result = await model.generateContent(prompt);
      const responseText = result.response.text();
      const parsed = JSON.parse(responseText);

      if (!parsed.questions || !Array.isArray(parsed.questions)) {
        throw new Error('レスポンスにquestions配列が含まれていません');
      }

      // バリデーション（4択であることを厳密にチェック）
      const validQuestions = parsed.questions.filter((q: QuizQuestion) => {
        return (
          q.questionText &&
          Array.isArray(q.choices) &&
          q.choices.length === 4 &&
          typeof q.correctIndex === 'number' &&
          q.correctIndex >= 0 &&
          q.correctIndex < q.choices.length &&
          q.explanation
        );
      });

      if (validQuestions.length === 0) {
        throw new Error('有効な4択問題が生成されませんでした');
      }

      return validQuestions;
    } catch (error) {
      console.error(`Gemini API試行${attempt}/${MAX_RETRIES}失敗:`, error);
      if (attempt === MAX_RETRIES) {
        throw new Error(`Gemini APIでの問題生成に失敗しました（${MAX_RETRIES}回リトライ後）`);
      }
      // 指数バックオフ（1秒、2秒、4秒...）
      await new Promise((resolve) => setTimeout(resolve, 1000 * Math.pow(2, attempt - 1)));
    }
  }

  // ここには到達しないが型安全のため
  throw new Error('問題生成に失敗しました');
}

/** プロンプトを構築 */
function buildPrompt(text: string, chapterRange: string, numQuestions: number): string {
  const rangeInstruction = chapterRange
    ? `\n\n【出題範囲】\n${chapterRange} の範囲から出題してください。`
    : '';

  return `以下の教材内容から、内容の理解度を測る4択問題を${numQuestions}問作成してください。

【ルール】
- 教材に書かれている内容のみから出題すること
- 教材に記載のない情報は使用しないこと
- 留学生にもわかりやすい、平易な自然な日本語で作成すること
- 各問題に簡潔な解説をつけること
- 選択肢は紛らわしい内容を含め、適度な難易度にすること
- correctIndexは正解の選択肢のインデックス（0から始まる）を指定すること
${rangeInstruction}

【教材内容】
${text}`;
}
