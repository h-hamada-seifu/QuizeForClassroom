'use client';

interface Props {
  disabled: boolean;
  loading: boolean;
  onClick: () => void;
}

export function GenerateButton({ disabled, loading, onClick }: Props) {
  return (
    <>
      <button
        className="btn btn-primary"
        disabled={disabled || loading}
        onClick={onClick}
        type="button"
      >
        {loading ? 'クイズを作成中...' : 'クイズを作成して下書き登録'}
      </button>

      {loading && (
        <div className="loading-overlay active">
          <div className="spinner" />
          <div className="loading-text">クイズを作成中...</div>
        </div>
      )}
    </>
  );
}
