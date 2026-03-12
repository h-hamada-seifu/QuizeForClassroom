'use client';

interface Props {
  immediateRelease: boolean;
  onChange: (value: boolean) => void;
}

export function ReleaseToggle({ immediateRelease, onChange }: Props) {
  return (
    <div>
      <div className="release-toggle">
        <button
          className={`release-option ${immediateRelease ? 'active' : ''}`}
          onClick={() => onChange(true)}
          type="button"
        >
          送信直後に表示
        </button>
        <button
          className={`release-option ${!immediateRelease ? 'active' : ''}`}
          onClick={() => onChange(false)}
          type="button"
        >
          手動で発表
        </button>
      </div>
      <div className="release-description">
        {immediateRelease
          ? '生徒がテストを送信したら、すぐに点数・正解・不正解・解説が表示されます。日常の小テストに最適です。'
          : '先生が発表するまで生徒は結果を見られません。全員が回答し終わるのを待ってから結果を公開したい場合に使います。'}
      </div>
    </div>
  );
}
