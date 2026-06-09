import { GoogleGenerativeAI, SchemaType } from '@google/generative-ai';
import type { GenerativeModel } from '@google/generative-ai';
import type { QuizQuestion } from '@/types';

const MAX_RETRIES = 3;
// 指定問題数に届かない場合に不足分を追加生成するラウンドの上限
const MAX_TOPUP_ROUNDS = 3;

/** Gemini APIで4択問題を生成（指定問題数を保証するためtop-upリトライ付き） */
export async function generateQuizQuestions(
  text: string,
  chapterRange: string,
  numQuestions: number
): Promise<QuizQuestion[]> {
  const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY!);

  // 生成済みの問題を蓄積し、指定数に満たなければ不足分を追加生成する
  const collected: QuizQuestion[] = [];
  const seenTexts = new Set<string>();

  for (let round = 1; round <= MAX_TOPUP_ROUNDS; round++) {
    const remaining = numQuestions - collected.length;
    if (remaining <= 0) break;

    // 既出問題はプロンプトに元の問題文で提示し、重複生成を避けさせる
    const avoidTexts = collected.map((q) => q.questionText);

    let batch: QuizQuestion[];
    try {
      batch = await generateBatch(genAI, text, chapterRange, remaining, avoidTexts, round);
    } catch (error) {
      // 1ラウンド目で全滅した場合は問題が1問も無いので例外を送出
      if (collected.length === 0) {
        throw error;
      }
      // 追加生成ラウンドの失敗は、既に取得済みの問題を返すため握りつぶさずログのみ残す
      console.error(`追加生成ラウンド${round}に失敗（取得済み${collected.length}問で打ち切り）:`, error);
      break;
    }

    // 重複（同一問題文）を除外して蓄積
    const countBeforeRound = collected.length;
    for (const question of batch) {
      const key = normalizeQuestionText(question.questionText);
      if (seenTexts.has(key)) continue;
      seenTexts.add(key);
      collected.push(question);
      if (collected.length >= numQuestions) break;
    }

    console.info(`問題生成ラウンド${round}完了: 累計${collected.length}/${numQuestions}問`);

    // このラウンドで新規問題が1問も増えなかった場合、これ以上の追加生成は見込めないため打ち切る
    if (collected.length === countBeforeRound) break;
  }

  if (collected.length === 0) {
    throw new Error('有効な4択問題が生成されませんでした');
  }

  if (collected.length < numQuestions) {
    console.warn(`指定問題数に未達: 要求${numQuestions}問に対し${collected.length}問を返します`);
  }

  // 過剰生成された場合は指定数に切り詰める
  return collected.slice(0, numQuestions);
}

/** 重複判定用に問題文を正規化（空白除去・小文字化） */
function normalizeQuestionText(questionText: string): string {
  return questionText.replace(/\s+/g, '').toLowerCase();
}

/** 指定数の問題を1バッチ生成する（エラー時は指数バックオフでリトライ） */
async function generateBatch(
  genAI: GoogleGenerativeAI,
  text: string,
  chapterRange: string,
  count: number,
  avoidTexts: string[],
  round: number
): Promise<QuizQuestion[]> {
  const model = buildModel(genAI, count);
  const prompt = buildPrompt(text, chapterRange, count, avoidTexts);

  // リトライ付き実行（指数バックオフ）
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.info(
        `Gemini API呼び出し: 章範囲=${chapterRange}, 要求数=${count}, ラウンド=${round}, 試行=${attempt}`
      );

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

/** 指定数の問題を生成するモデルを構築（responseSchemaのminItemsで個数を補強） */
function buildModel(genAI: GoogleGenerativeAI, count: number): GenerativeModel {
  return genAI.getGenerativeModel({
    model: 'gemini-3.5-flash',
    generationConfig: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: {
        type: SchemaType.OBJECT,
        properties: {
          questions: {
            type: SchemaType.ARRAY,
            // スキーマ側でも最小件数を指定し、指定問題数の生成を補強する
            minItems: count,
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
}

/** プロンプトを構築 */
function buildPrompt(
  text: string,
  chapterRange: string,
  numQuestions: number,
  avoidTexts: string[] = []
): string {
  const rangeInstruction = chapterRange
    ? `\n\n【出題範囲】\n${chapterRange} の範囲から出題してください。`
    : '';

  // 追加生成ラウンドでは、既に生成済みの問題と重複しないよう指示する
  const avoidInstruction =
    avoidTexts.length > 0
      ? `\n\n【重複禁止】\n以下の問題はすでに作成済みです。これらと内容が重複しない、別の問題を作成してください。\n${avoidTexts
          .map((t, i) => `${i + 1}. ${t}`)
          .join('\n')}`
      : '';

  return `あなたは教材から理解度テストを作成する専門家です。
以下の教材の内容に基づいて、内容の理解度を測る4択問題を「正確に${numQuestions}問」作成してください。

【最重要：問題数】
- 必ず正確に${numQuestions}問を作成すること。${numQuestions}問に満たないのは禁止です。
- 教材内にすでに問題や設問が含まれていても、それをそのまま転記してはいけません。
  教材の知識・内容を理解しているかを問う問題を、あなた自身が新たに作成してください。
- 1つの題材から、観点を変えた複数の問題を作ってもかまいません（言い換え・応用・正誤判定など）。
- 教材の情報量が少ない場合でも、観点や問い方を工夫して、必ず${numQuestions}問に到達させること。

【ルール】
- 教材に書かれている知識の範囲内で出題すること（教材にない事実を捏造しないこと）
- 留学生にもわかりやすい、平易で自然な日本語で作成すること
- 各問題に簡潔な解説をつけること
- 選択肢は紛らわしい内容を含め、適度な難易度にすること
- correctIndexは正解の選択肢のインデックス（0から始まる）を指定すること
${rangeInstruction}${avoidInstruction}

【教材内容】
${text}

【出力前の最終確認】
出力する前に、問題数がちょうど${numQuestions}問あることを必ず確認してください。`;
}
