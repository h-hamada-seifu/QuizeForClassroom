'use client';

import { useState, useCallback } from 'react';
import type { DriveFile } from '@/types';

interface Props {
  onFolderIdChange: (folderId: string) => void;
}

export function FolderInput({ onFolderIdChange }: Props) {
  const [folderInput, setFolderInput] = useState('');
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchFiles = useCallback(async (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) {
      setFiles([]);
      setError(null);
      onFolderIdChange('');
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/drive/files?folderId=${encodeURIComponent(trimmed)}`);
      const data = await res.json();
      if (!data.success) {
        setError(data.error);
        setFiles([]);
        onFolderIdChange('');
        return;
      }
      setFiles(data.data);
      onFolderIdChange(trimmed);
    } catch {
      setError('ファイル一覧の取得に失敗しました');
      onFolderIdChange('');
    } finally {
      setLoading(false);
    }
  }, [onFolderIdChange]);

  function handleBlur() {
    if (folderInput.trim()) {
      fetchFiles(folderInput);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') {
      fetchFiles(folderInput);
    }
  }

  return (
    <div>
      <label htmlFor="folderId">GoogleドライブのフォルダURL または フォルダID</label>
      <input
        type="text"
        id="folderId"
        value={folderInput}
        onChange={(e) => setFolderInput(e.target.value)}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder="例: https://drive.google.com/drive/folders/xxxxx または フォルダID"
      />
      <p className="hint">フォルダURLを貼り付けるか、フォルダIDを入力してEnterキーを押してください</p>

      {loading && <p className="hint" style={{ marginTop: 8 }}>ファイル一覧を取得中...</p>}

      {error && <p className="classroom-error" style={{ marginTop: 8 }}>{error}</p>}

      {files.length > 0 && (
        <div className="file-list">
          {files.map((file) => (
            <div key={file.id} className="file-item">
              <span className="file-name">{file.name}</span>
              <span className="file-type">{file.mimeType.split('/').pop()}</span>
              <span className="file-size">{file.size}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
