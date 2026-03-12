import { google } from 'googleapis';
import { createOAuth2Client } from '@/lib/google-auth';
import type { QuizQuestion, FormResult } from '@/types';

/** クイズフォームの保存先フォルダを取得（なければ作成） */
async function getOrCreateQuizFolder(accessToken: string): Promise<{ id: string; url: string }> {
  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });
  const folderName = process.env.QUIZ_FOLDER_NAME || 'クイズフォーム';
  // シングルクォートをエスケープ（Drive APIクエリインジェクション防止）
  const escapedFolderName = folderName.replace(/'/g, "\\'");

  // 既存フォルダを検索
  const searchResponse = await drive.files.list({
    q: `name = '${escapedFolderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
    fields: 'files(id, name)',
    pageSize: 1,
  });

  if (searchResponse.data.files && searchResponse.data.files.length > 0) {
    const folder = searchResponse.data.files[0];
    return {
      id: folder.id!,
      url: `https://drive.google.com/drive/folders/${folder.id}`,
    };
  }

  // フォルダ作成
  const createResponse = await drive.files.create({
    requestBody: {
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    },
    fields: 'id',
  });

  return {
    id: createResponse.data.id!,
    url: `https://drive.google.com/drive/folders/${createResponse.data.id}`,
  };
}

/** テンプレートをコピーしてクイズフォームを作成 */
export async function createQuizForm(
  accessToken: string,
  title: string,
  questions: QuizQuestion[],
  immediateRelease: boolean
): Promise<FormResult> {
  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });
  const forms = google.forms({ version: 'v1', auth });

  // 保存先フォルダ
  const folder = await getOrCreateQuizFolder(accessToken);

  // テンプレートをコピー
  const templateId = immediateRelease
    ? process.env.TEMPLATE_IMMEDIATE_ID
    : process.env.TEMPLATE_MANUAL_ID;

  if (!templateId) {
    throw new Error('テンプレートフォームIDが設定されていません');
  }

  const copiedFile = await drive.files.copy({
    fileId: templateId,
    requestBody: {
      name: title,
      parents: [folder.id],
    },
  });

  const formId = copiedFile.data.id!;

  // フォームのタイトルと説明を設定
  await forms.forms.batchUpdate({
    formId,
    requestBody: {
      requests: [
        {
          updateFormInfo: {
            info: {
              title,
              description: '全問回答してから「送信」ボタンを押してください。',
            },
            updateMask: 'title,description',
          },
        },
      ],
    },
  });

  // 既存のアイテムを取得して削除
  const formData = await forms.forms.get({ formId });
  const existingItems = formData.data.items || [];

  if (existingItems.length > 0) {
    const deleteRequests = existingItems.map(() => ({
      deleteItem: { location: { index: 0 } },
    }));

    await forms.forms.batchUpdate({
      formId,
      requestBody: { requests: deleteRequests },
    });
  }

  // 配点計算
  const pointsPerQuestion = Math.floor(100 / questions.length);

  // 問題を追加
  const createRequests = questions.map((q, i) => ({
    createItem: {
      item: {
        title: `問${i + 1}. ${q.questionText}`,
        questionItem: {
          question: {
            required: true,
            grading: {
              pointValue: pointsPerQuestion,
              correctAnswers: {
                answers: [{ value: q.choices[q.correctIndex] }],
              },
              generalFeedback: {
                text: q.explanation,
              },
            },
            choiceQuestion: {
              type: 'RADIO',
              options: q.choices.map((choice) => ({ value: choice })),
            },
          },
        },
      },
      location: { index: i },
    },
  }));

  await forms.forms.batchUpdate({
    formId,
    requestBody: { requests: createRequests },
  });

  // 共有設定（ドメイン内リンク共有）
  await shareFileForClassroom(accessToken, formId);

  // フォーム情報を取得
  const updatedForm = await forms.forms.get({ formId });

  const totalPoints = pointsPerQuestion * questions.length;

  console.info(`Forms作成完了: title=${title}, 問題数=${questions.length}, formId=${formId}`);

  return {
    formId,
    editUrl: updatedForm.data.responderUri
      ? updatedForm.data.responderUri.replace('/viewform', '/edit')
      : `https://docs.google.com/forms/d/${formId}/edit`,
    publishedUrl: updatedForm.data.responderUri || `https://docs.google.com/forms/d/${formId}/viewform`,
    folderUrl: folder.url,
    questionsCreated: questions.length,
    questionsTotal: questions.length,
    totalPoints,
  };
}

/** フォームをコピー（複数クラス配信用） */
export async function copyFormForClass(
  accessToken: string,
  originalFormId: string,
  newTitle: string
): Promise<{ formId: string; editUrl: string; publishedUrl: string }> {
  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });

  const folder = await getOrCreateQuizFolder(accessToken);

  const copiedFile = await drive.files.copy({
    fileId: originalFormId,
    requestBody: {
      name: newTitle,
      parents: [folder.id],
    },
  });

  const formId = copiedFile.data.id!;

  // 共有設定
  await shareFileForClassroom(accessToken, formId);

  return {
    formId,
    editUrl: `https://docs.google.com/forms/d/${formId}/edit`,
    publishedUrl: `https://docs.google.com/forms/d/${formId}/viewform`,
  };
}

/** ファイルをClassroom用に共有設定 */
async function shareFileForClassroom(accessToken: string, fileId: string): Promise<void> {
  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });

  try {
    await drive.permissions.create({
      fileId,
      requestBody: {
        type: 'domain',
        role: 'reader',
        domain: 'default',
      },
      sendNotificationEmail: false,
    });
  } catch (error) {
    // ドメイン共有が失敗した場合はログを記録し、処理を継続
    // 意図しない全公開を防ぐため、anyoneへのフォールバックは行わない
    console.error(`共有設定に失敗しました（fileId=${fileId}）:`, error);
    console.warn('Classroomでの配信時に生徒がアクセスできない場合があります。手動で共有設定を確認してください。');
  }
}
