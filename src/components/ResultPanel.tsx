'use client';

import type { QuizSummary } from '@/types';

interface Props {
  result: { success: boolean; data?: QuizSummary; error?: string } | null;
}

export function ResultPanel({ result }: Props) {
  if (!result) return null;

  if (!result.success || !result.data) {
    return (
      <div style={{ marginTop: 16 }}>
        <div className="result-error">
          <div className="result-title">エラー</div>
          <div style={{ whiteSpace: 'pre-wrap' }}>{result.error}</div>
        </div>
      </div>
    );
  }

  const s = result.data;
  const releaseLabel = s.immediateRelease ? '送信直後に表示' : '手動で発表';

  return (
    <div style={{ marginTop: 16 }}>
      <div className="result-success">
        <div className="result-title">クイズの作成が完了しました</div>
        <div className="result-item">タイトル：{s.title}</div>
        <div className="result-item">
          作成された問題数：{s.questionsCreated}/{s.questionsTotal}問
          （合計 {s.totalPoints}点）
        </div>
        <div className="result-item">結果発表：{releaseLabel}</div>
        <div className="result-item">
          保存先：
          <a href={s.folderUrl} target="_blank" rel="noopener noreferrer">
            Googleドライブ「クイズフォーム」フォルダ
          </a>
        </div>

        <div style={{ marginTop: 12, fontWeight: 'bold' }}>Classroom登録結果：</div>
        {s.classrooms.map((cr, i) => (
          <div key={i} className="result-classroom">
            {cr.success ? (
              <>
                <span className="status-ok">OK</span>{' '}
                <strong>{cr.className}</strong> — 下書き登録完了
                <br />
                <a href={cr.formEditUrl} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13 }}>
                  フォームを確認する
                </a>
              </>
            ) : (
              <>
                <span className="status-ng">NG</span>{' '}
                <strong>{cr.className}</strong> — エラー: {cr.error}
              </>
            )}
          </div>
        ))}
      </div>

      <div className="next-steps">
        <h3>次のステップ（重要）</h3>
        <ol>
          <li>Google Classroomを開き、下書き課題を確認する</li>
          <li>「成績のインポート」がONになっていることを確認する</li>
          <li>期限日時を設定して「割り当て」ボタンで配信する</li>
        </ol>
      </div>
    </div>
  );
}
