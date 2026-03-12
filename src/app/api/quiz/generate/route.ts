import { NextRequest, NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/auth';
import { extractFolderId, listFilesInFolder, downloadFile } from '@/lib/drive';
import { extractTextFromPdf } from '@/lib/pdf-parser';
import { generateQuizQuestions } from '@/lib/gemini';
import { createQuizForm, copyFormForClass } from '@/lib/forms';
import { createDraftAssignment } from '@/lib/classroom';
import type { GenerateQuizRequest, ClassroomResult, QuizSummary } from '@/types';

/** テキスト長の上限（Geminiのコンテキストウィンドウ考慮） */
const MAX_TEXT_LENGTH = 500_000;

export async function POST(request: NextRequest) {
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: '認証が必要です' },
        { status: 401 }
      );
    }

    const body: GenerateQuizRequest = await request.json();
    const { title, folderId, chapterRange, numQuestions, immediateRelease, classroomIds } = body;

    // バリデーション
    if (!title || !folderId || !classroomIds || classroomIds.length === 0) {
      return NextResponse.json(
        { success: false, error: 'タイトル、フォルダID、配信先クラスは必須です' },
        { status: 400 }
      );
    }

    const resolvedFolderId = extractFolderId(folderId);

    // サーバーサイドバリデーション（numQuestions）
    const questionCount = Math.max(1, Math.min(50, numQuestions || 10));

    // 1. Driveからファイル一覧取得
    console.info(`フォルダ読み取り: folderId=${resolvedFolderId}`);
    const files = await listFilesInFolder(accessToken, resolvedFolderId);
    const pdfFiles = files.filter((f) => f.mimeType === 'application/pdf');

    if (pdfFiles.length === 0) {
      return NextResponse.json(
        { success: false, error: '指定フォルダにPDFファイルが見つかりませんでした' },
        { status: 400 }
      );
    }
    console.info(`フォルダ読み取り完了: ファイル数=${pdfFiles.length}`);

    // 2. PDFからテキスト抽出（並列ダウンロード + 個別エラーハンドリング）
    const extractionResults = await Promise.allSettled(
      pdfFiles.map(async (file) => {
        const buffer = await downloadFile(accessToken, file.id);
        return extractTextFromPdf(buffer);
      })
    );

    const textParts: string[] = [];
    const failedFiles: string[] = [];
    extractionResults.forEach((result, index) => {
      if (result.status === 'fulfilled' && result.value.trim()) {
        textParts.push(result.value);
      } else {
        failedFiles.push(pdfFiles[index].name);
      }
    });

    if (failedFiles.length > 0) {
      console.error(`PDFテキスト抽出失敗: ${failedFiles.join(', ')}`);
    }

    const fullText = textParts.join('\n\n');

    if (!fullText.trim()) {
      return NextResponse.json(
        { success: false, error: 'PDFからテキストを抽出できませんでした' },
        { status: 400 }
      );
    }

    // テキスト長チェック（Geminiコンテキストウィンドウ考慮）
    if (fullText.length > MAX_TEXT_LENGTH) {
      return NextResponse.json(
        { success: false, error: `教材テキストが長すぎます（${Math.round(fullText.length / 1000)}K文字）。章範囲を絞るか、PDFの数を減らしてください。` },
        { status: 400 }
      );
    }

    // 3. Gemini APIで問題生成
    console.info(`Gemini API呼び出し: 章範囲=${chapterRange}, 問題数=${questionCount}`);
    const questions = await generateQuizQuestions(fullText, chapterRange, questionCount);

    // 4. Google Formsクイズ作成（マスター）
    console.info(`Forms作成開始: タイトル=${title}, 問題数=${questions.length}`);
    const masterForm = await createQuizForm(accessToken, title, questions, immediateRelease);

    // 5. Classroom下書き登録
    const classroomResults: ClassroomResult[] = [];

    if (classroomIds.length === 1) {
      // 1クラスの場合: マスターを直接使用
      const cls = classroomIds[0];
      try {
        await createDraftAssignment(
          accessToken,
          cls.id,
          title,
          masterForm.formId,
          masterForm.totalPoints
        );
        console.info(`Classroom登録完了: courseId=${cls.id}`);
        classroomResults.push({
          className: cls.name,
          formTitle: title,
          formEditUrl: masterForm.editUrl,
          success: true,
        });
      } catch (error) {
        console.error(`Classroom登録失敗: courseId=${cls.id}`, error);
        classroomResults.push({
          className: cls.name,
          formTitle: title,
          formEditUrl: masterForm.editUrl,
          success: false,
          error: error instanceof Error ? error.message : '登録に失敗しました',
        });
      }
    } else {
      // 複数クラスの場合: クラスごとにコピー
      for (const cls of classroomIds) {
        const classTitle = `${title}【${cls.name}】`;
        try {
          const copied = await copyFormForClass(accessToken, masterForm.formId, classTitle);
          await createDraftAssignment(
            accessToken,
            cls.id,
            classTitle,
            copied.formId,
            masterForm.totalPoints
          );
          console.info(`Classroom登録完了: courseId=${cls.id}`);
          classroomResults.push({
            className: cls.name,
            formTitle: classTitle,
            formEditUrl: copied.editUrl,
            success: true,
          });
        } catch (error) {
          console.error(`Classroom登録失敗: courseId=${cls.id}`, error);
          classroomResults.push({
            className: cls.name,
            formTitle: classTitle,
            formEditUrl: '',
            success: false,
            error: error instanceof Error ? error.message : '登録に失敗しました',
          });
        }
      }
    }

    const summary: QuizSummary = {
      title,
      questionsCreated: masterForm.questionsCreated,
      questionsTotal: masterForm.questionsTotal,
      totalPoints: masterForm.totalPoints,
      folderUrl: masterForm.folderUrl,
      immediateRelease,
      classrooms: classroomResults,
    };

    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    console.error('クイズ生成処理エラー:', error);

    // Google APIエラーの種別判定
    const statusCode = (error as { code?: number })?.code;
    if (statusCode === 401 || statusCode === 403) {
      return NextResponse.json(
        { success: false, error: '認証エラーが発生しました。再ログインしてください。' },
        { status: 401 }
      );
    }
    if (statusCode === 404) {
      return NextResponse.json(
        { success: false, error: '指定されたリソースが見つかりませんでした。フォルダIDやテンプレートIDを確認してください。' },
        { status: 404 }
      );
    }
    if (statusCode === 429) {
      return NextResponse.json(
        { success: false, error: 'APIのリクエスト制限に達しました。しばらく待ってから再試行してください。' },
        { status: 429 }
      );
    }

    return NextResponse.json(
      { success: false, error: '予期せぬエラーが発生しました。しばらく待ってから再試行してください。' },
      { status: 500 }
    );
  }
}
