import { NextRequest, NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/auth';
import { listFilesInFolder, extractFolderId } from '@/lib/drive';

export async function GET(request: NextRequest) {
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: '認証が必要です' },
        { status: 401 }
      );
    }

    const folderId = request.nextUrl.searchParams.get('folderId');
    if (!folderId) {
      return NextResponse.json(
        { success: false, error: 'フォルダIDが指定されていません' },
        { status: 400 }
      );
    }

    const resolvedId = extractFolderId(folderId);
    const files = await listFilesInFolder(accessToken, resolvedId);
    return NextResponse.json({ success: true, data: files });
  } catch (error) {
    console.error('Driveファイル一覧取得エラー:', error);
    return NextResponse.json(
      { success: false, error: 'フォルダ内のファイル一覧の取得に失敗しました' },
      { status: 500 }
    );
  }
}
