import { NextResponse } from 'next/server';
import { getAccessToken } from '@/lib/auth';
import { getActiveClassrooms } from '@/lib/classroom';

export async function GET() {
  try {
    const accessToken = await getAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { success: false, error: '認証が必要です' },
        { status: 401 }
      );
    }

    const courses = await getActiveClassrooms(accessToken);
    return NextResponse.json({ success: true, data: courses });
  } catch (error) {
    console.error('Classroom一覧取得エラー:', error);
    return NextResponse.json(
      { success: false, error: 'Classroom一覧の取得に失敗しました' },
      { status: 500 }
    );
  }
}
