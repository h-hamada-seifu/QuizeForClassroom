import { google } from 'googleapis';
import { createOAuth2Client } from '@/lib/google-auth';
import type { DriveFile } from '@/types';

/** Google Drive IDとして有効な文字パターン */
const VALID_DRIVE_ID_PATTERN = /^[a-zA-Z0-9_-]+$/;

/** URLまたはIDからフォルダIDを抽出・バリデーション */
export function extractFolderId(input: string): string {
  const trimmed = input.trim();

  // Google Drive フォルダURL形式
  const urlMatch = trimmed.match(/\/folders\/([a-zA-Z0-9_-]+)/);
  if (urlMatch) {
    return urlMatch[1];
  }

  // ID形式（英数字・ハイフン・アンダースコアのみ）
  if (VALID_DRIVE_ID_PATTERN.test(trimmed)) {
    return trimmed;
  }

  throw new Error('無効なフォルダIDまたはURLです。Google DriveのフォルダURLまたはフォルダIDを入力してください。');
}

/** フォルダ内のファイル一覧を取得 */
export async function listFilesInFolder(
  accessToken: string,
  folderId: string
): Promise<DriveFile[]> {
  // フォルダIDのバリデーション（クエリインジェクション防止）
  if (!VALID_DRIVE_ID_PATTERN.test(folderId)) {
    throw new Error('無効なフォルダIDです');
  }

  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });

  const response = await drive.files.list({
    q: `'${folderId}' in parents and trashed = false`,
    fields: 'files(id, name, mimeType, size)',
    orderBy: 'name',
    pageSize: 100,
  });

  if (!response.data.files) {
    return [];
  }

  return response.data.files.map((file) => ({
    id: file.id || '',
    name: file.name || '',
    mimeType: file.mimeType || '',
    size: formatFileSize(Number(file.size || 0)),
  }));
}

/** ファイルをダウンロード（バイナリ） */
export async function downloadFile(
  accessToken: string,
  fileId: string
): Promise<Buffer> {
  if (!VALID_DRIVE_ID_PATTERN.test(fileId)) {
    throw new Error('無効なファイルIDです');
  }

  const auth = createOAuth2Client(accessToken);
  const drive = google.drive({ version: 'v3', auth });

  const response = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'arraybuffer' }
  );

  return Buffer.from(response.data as ArrayBuffer);
}

/** ファイルサイズをフォーマット */
function formatFileSize(bytes: number): string {
  if (bytes === 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${units[i]}`;
}
