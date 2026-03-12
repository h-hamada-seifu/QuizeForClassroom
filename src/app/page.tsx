'use client';

import { useState } from 'react';
import { useSession } from 'next-auth/react';
import { AuthButton } from '@/components/AuthButton';
import { FolderInput } from '@/components/FolderInput';
import { ChapterRange } from '@/components/ChapterRange';
import { ReleaseToggle } from '@/components/ReleaseToggle';
import { ClassroomList } from '@/components/ClassroomList';
import { GenerateButton } from '@/components/GenerateButton';
import { ResultPanel } from '@/components/ResultPanel';
import type { ClassroomSelection, QuizSummary } from '@/types';

export default function Home() {
  const { data: session } = useSession();
  const isAuthenticated = !!session?.user;

  const [title, setTitle] = useState('');
  const [folderId, setFolderId] = useState('');
  const [chapterRange, setChapterRange] = useState('');
  const [numQuestions, setNumQuestions] = useState(10);
  const [immediateRelease, setImmediateRelease] = useState(true);
  const [selectedClassrooms, setSelectedClassrooms] = useState<ClassroomSelection[]>([]);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<{ success: boolean; data?: QuizSummary; error?: string } | null>(null);

  const isFormValid = isAuthenticated && title.trim() && folderId && selectedClassrooms.length > 0;

  async function handleGenerate() {
    if (!isFormValid) return;

    const classNames = selectedClassrooms.map((c) => c.name).join('\n  ');
    const releaseText = immediateRelease ? '送信直後に結果表示' : '手動で結果発表';
    const confirmed = window.confirm(
      `クイズを作成しますか？\n\n` +
      `タイトル: ${title}\n` +
      `問題数: ${numQuestions}問\n` +
      `結果発表: ${releaseText}\n` +
      `配信先 (${selectedClassrooms.length}クラス):\n  ${classNames}\n\n` +
      `※ Classroomには「下書き」として登録されます。`
    );
    if (!confirmed) return;

    setLoading(true);
    setResult(null);

    try {
      const res = await fetch('/api/quiz/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title,
          folderId,
          chapterRange,
          numQuestions,
          immediateRelease,
          classroomIds: selectedClassrooms,
        }),
      });
      const data = await res.json();
      setResult(data);
    } catch {
      setResult({ success: false, error: '通信エラーが発生しました' });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="container">
      <div className="header">
        <h1>クイズ作成ツール</h1>
        <p>教材PDFからGemini AIで問題を自動生成し、Google Forms + Classroomに登録</p>
      </div>

      <AuthButton />

      {session?.error === 'RefreshTokenError' && (
        <div className="card" style={{ background: '#fce8e6', border: '1px solid #d93025' }}>
          <p style={{ color: '#d93025', textAlign: 'center' }}>
            セッションの有効期限が切れました。再度ログインしてください。
          </p>
        </div>
      )}

      {!isAuthenticated ? (
        <div className="card">
          <p style={{ textAlign: 'center', color: '#5f6368' }}>
            Googleアカウントでログインしてください
          </p>
        </div>
      ) : (
        <>
          {/* Step 1: タイトル */}
          <div className="card">
            <h2><span className="step-num">1</span> クイズのタイトル</h2>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="例：N3文法テスト 第1回"
            />
          </div>

          {/* Step 2: フォルダ指定 */}
          <div className="card">
            <h2><span className="step-num">2</span> 教材フォルダを指定する</h2>
            <FolderInput onFolderIdChange={setFolderId} />
          </div>

          {/* Step 3: 章範囲 + 問題数 */}
          <div className="card">
            <h2><span className="step-num">3</span> 出題設定</h2>
            <ChapterRange value={chapterRange} onChange={setChapterRange} />
            <div style={{ marginTop: 16 }}>
              <label htmlFor="numQuestions">問題数</label>
              <input
                type="number"
                id="numQuestions"
                value={numQuestions}
                onChange={(e) => setNumQuestions(Math.max(1, Math.min(50, Number(e.target.value))))}
                min={1}
                max={50}
                style={{ width: 100 }}
              />
            </div>
          </div>

          {/* Step 4: 結果表示タイミング */}
          <div className="card">
            <h2><span className="step-num">4</span> 結果の発表タイミング</h2>
            <p style={{ fontSize: 14, marginBottom: 8 }}>
              生徒がフォームを送信した後、結果をいつ表示するかを選択してください。
            </p>
            <ReleaseToggle immediateRelease={immediateRelease} onChange={setImmediateRelease} />
          </div>

          {/* Step 5: Classroom選択 */}
          <div className="card">
            <h2><span className="step-num">5</span> 配信するClassroomを選択する</h2>
            <p style={{ fontSize: 14, marginBottom: 12 }}>
              下書き課題として登録されます。配信タイミングや期限はClassroomで設定できます。
              <br />
              複数選択すると、クラスごとに別のフォームが自動生成されます。
            </p>
            <ClassroomList onSelectionChange={setSelectedClassrooms} />
          </div>

          {/* 実行ボタン */}
          <GenerateButton
            disabled={!isFormValid}
            loading={loading}
            onClick={handleGenerate}
          />

          {/* 結果表示 */}
          <ResultPanel result={result} />
        </>
      )}

      <div className="footer">
        クイズ作成ツール v2.0 — Gemini AI + Forms + Classroom 連携
      </div>
    </div>
  );
}
