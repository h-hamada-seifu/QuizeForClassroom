# プロジェクト AI ガイド（課題自動生成・登録システム）

> このファイルは、**QuizeForClassroom プロジェクト専用の AI 向けルール集**です。
> 共通ルール（`~/.claude/CLAUDE.md`）に加えて、このプロジェクト固有の前提・例外・開発規約を定義します。

---

## 1. プロジェクト概要

- **プロジェクト名**: 課題自動生成・登録システム (QuizeForClassroom)
- **概要**:
  - Googleドライブ上の教材（PDF等）を指定し、Gemini APIで4択問題を自動生成
  - 生成された問題をGoogle Formsクイズとして作成（テンプレートコピー方式）
  - Google Classroomに「下書き課題」として自動登録
  - 章範囲の指定による出題範囲の制御
- **想定ユーザー**:
  - 教職員（クイズ作成・Classroom配信）
- **関連ドキュメント**:
  - `docs/要求仕様書.md` — 初期の要求仕様
  - `docs/要件定義書.md` — 確定した要件定義
  - `old/` — 旧システム（GAS版）の参考コード

---

## 2. 技術スタック

### 2.1 フレームワーク・言語

| レイヤー | 技術 |
|---------|------|
| フロントエンド | React / Next.js / TypeScript |
| バックエンド | Node.js（Next.js API Routes） |
| LLM | Gemini API（Gemini 2.5 Pro） |
| デプロイ | Vercel |
| 認証 | Google OAuth 2.0（Phase 1） |

### 2.2 外部API・サービス

| API | 用途 |
|-----|------|
| Google Drive API | フォルダ内ファイル一覧取得、PDFダウンロード |
| Google Forms API | クイズフォーム作成（テンプレートコピー＋問題設定） |
| Google Classroom API | クラス一覧取得、下書き課題の作成 |
| Gemini API | 教材テキストから4択問題をJSON生成 |

### 2.3 主要パッケージ（想定）

- `next` — フレームワーク
- `googleapis` — Google API クライアント
- `@google/generative-ai` — Gemini API SDK
- `pdf-parse` — PDFテキスト抽出
- `next-auth` or カスタムOAuth — 認証

> AI への指示：
> 「このプロジェクトでは Next.js（App Router）+ TypeScript を使用します。
> サーバー側処理は API Routes に実装し、クライアント側は React コンポーネントで構成してください。」

---

## 3. ディレクトリ構成ルール

```text
QuizeForClassroom/
├── docs/                    # ドキュメント
│   ├── 要求仕様書.md
│   └── 要件定義書.md
├── old/                     # 旧システム（参考用、変更しない）
│   ├── code.js
│   └── index.html
├── src/
│   ├── app/                 # Next.js App Router
│   │   ├── page.tsx         # メインUI
│   │   ├── layout.tsx       # レイアウト
│   │   └── api/             # APIルート
│   │       ├── auth/        # Google OAuth
│   │       ├── classrooms/  # Classroom一覧
│   │       ├── drive/       # Driveファイル一覧
│   │       └── quiz/        # 問題生成・登録
│   ├── components/          # Reactコンポーネント
│   ├── lib/                 # ビジネスロジック
│   │   ├── google-auth.ts   # OAuth関連
│   │   ├── drive.ts         # Drive API操作
│   │   ├── forms.ts         # Forms API操作
│   │   ├── classroom.ts     # Classroom API操作
│   │   ├── gemini.ts        # Gemini API操作
│   │   └── pdf-parser.ts    # PDFテキスト抽出
│   └── types/               # 型定義
│       └── index.ts
├── .env.local               # 環境変数（gitignore対象）
├── package.json
├── tsconfig.json
└── next.config.js
```

### ディレクトリに関するルール

- `src/app/api/`: API Routes（サーバーサイド処理）
- `src/components/`: UI コンポーネント（1コンポーネント1ファイル）
- `src/lib/`: 外部API連携・ビジネスロジック
- `src/types/`: 共通型定義
- `old/`: 旧システムのコード。**参考用であり変更しない**
- `.env.local`: 環境変数設定（絶対にコミットしない）

---

## 4. コーディング規約

### 4.1 TypeScript スタイル

```typescript
// 型定義は明示的に
interface QuizQuestion {
  questionText: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

// API Routes は async で統一
export async function POST(request: Request): Promise<Response> {
  try {
    const body = await request.json();
    // 処理
    return Response.json({ success: true, data: result });
  } catch (error) {
    console.error('Quiz generation failed:', error);
    return Response.json(
      { success: false, error: 'クイズの生成に失敗しました' },
      { status: 500 }
    );
  }
}
```

### 4.2 プロジェクト固有のパターン

#### APIレスポンス形式（統一）

```typescript
// 成功時
{ success: true, data: { ... } }

// エラー時
{ success: false, error: "ユーザー向けエラーメッセージ" }
```

#### コンポーネントパターン

```typescript
// クライアントコンポーネントは 'use client' を明示
'use client';

interface Props {
  // props は interface で定義
}

export function ComponentName({ prop1, prop2 }: Props) {
  // ロジック
  return <div>...</div>;
}
```

---

## 5. ビルド・リンタエラー解消ルール

### 5.1 実装完了時の必須チェック

```bash
# 型チェック
npx tsc --noEmit

# リンタ
npx next lint

# ビルド確認
npx next build
```

### 5.2 よくあるエラーと対処法

| エラー種別 | 例 | 対処法 |
|-----------|-----|--------|
| 型エラー | `Type 'string' is not assignable` | 明示的な型注釈を追加 |
| 未使用変数 | `'x' is declared but never used` | 削除または `_` プレフィックス |
| Client/Server | `useState is not allowed in Server Components` | `'use client'` を追加 |
| 環境変数 | `process.env.X is possibly undefined` | `!` アサーションまたはデフォルト値 |
| import | `Module not found` | パスエイリアス `@/` を使用 |

---

## 6. エラーハンドリング・ロギング

### 6.1 エラーハンドリングパターン

```typescript
// API Routes でのエラーハンドリング
try {
  const result = await generateQuiz(params);
  return Response.json({ success: true, data: result });
} catch (error) {
  // 内部ログにはスタックトレースを残す
  console.error('Quiz generation failed:', error);

  // ユーザーには安全なメッセージのみ返す
  if (error instanceof GoogleAPIError) {
    return Response.json(
      { success: false, error: 'Google APIとの通信に失敗しました' },
      { status: 502 }
    );
  }
  return Response.json(
    { success: false, error: '予期せぬエラーが発生しました' },
    { status: 500 }
  );
}
```

### 6.2 必須のログポイント

| 処理 | ログレベル | 記録内容 |
|------|----------|----------|
| ユーザーログイン | info | email |
| フォルダ読み取り | info | folderId, ファイル数 |
| Gemini API呼び出し | info | 章範囲, 問題数 |
| Forms作成 | info | タイトル, 問題数, formId |
| Classroom登録 | info | courseId, courseworkId |
| APIエラー | error | エラー種別, 詳細, スタックトレース |

---

## 7. セキュリティルール

### 7.1 APIキー・秘密情報の管理

- Gemini APIキー: `GEMINI_API_KEY` 環境変数（サーバーサイドのみ）
- Google OAuth: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` 環境変数
- テンプレートID: `TEMPLATE_IMMEDIATE_ID`, `TEMPLATE_MANUAL_ID` 環境変数
- **フロントエンドに秘密情報を露出させない**（`NEXT_PUBLIC_` プレフィックスを付けない）

### 7.2 環境変数一覧

| 変数名 | 用途 | 公開可否 |
|--------|------|---------|
| `GEMINI_API_KEY` | Gemini APIキー | サーバーのみ |
| `GOOGLE_CLIENT_ID` | OAuth クライアントID | サーバーのみ |
| `GOOGLE_CLIENT_SECRET` | OAuth クライアントシークレット | サーバーのみ |
| `TEMPLATE_IMMEDIATE_ID` | 送信直後表示テンプレートのフォームID | サーバーのみ |
| `TEMPLATE_MANUAL_ID` | 手動発表テンプレートのフォームID | サーバーのみ |
| `QUIZ_FOLDER_NAME` | Forms保存先フォルダ名 | サーバーのみ |

---

## 8. テスト方針

### 8.1 テスト実行方法

```bash
# 開発サーバー起動
npm run dev

# ビルド確認
npm run build

# 動作確認URL
# http://localhost:3000 — メインUI
```

### 8.2 重要なテスト項目

- Google OAuth ログインフロー
- Drive APIでのフォルダ内ファイル一覧取得
- PDFテキスト抽出の精度
- Gemini APIからのJSON出力パース
- Google Formsクイズ作成（テンプレートコピー）
- Classroom下書き課題登録
- 複数クラスへの一括登録
- 配点計算（100点満点換算）
- エラー時のUI表示

---

## 9. デプロイ（Vercel）

### 9.1 デプロイ手順

```bash
# Vercel CLIでデプロイ
vercel

# 本番デプロイ
vercel --prod
```

### 9.2 環境変数の設定

Vercelダッシュボード > Settings > Environment Variables で以下を設定:
- `GEMINI_API_KEY`
- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `TEMPLATE_IMMEDIATE_ID`
- `TEMPLATE_MANUAL_ID`

### 9.3 注意事項

- Vercel Serverless Functions のタイムアウトは最大60秒（Proプラン）
- Gemini APIの応答が長い場合、ストリーミングレスポンスを検討
- 大きなPDFのアップロードはVercelの関数ペイロード制限（4.5MB）に注意

---

## 10. プロジェクト固有の注意事項

### 10.1 Google Forms API の制約

- Forms APIでは「テスト」設定（成績の発表タイミング）をプログラムから変更できない
- → テンプレートコピー方式で対応（2種類のテンプレートを事前作成）
- テンプレートIDは環境変数で管理

### 10.2 Gemini API 利用時の注意

- Temperature: `0.0`〜`0.1`（ハルシネーション防止）
- 出力はJSON形式を強制し、パース失敗時はリトライ（最大3回）
- 教材テキストが長い場合、Geminiのコンテキストウィンドウに収まるか確認

### 10.3 配点計算ルール

```typescript
// 100点満点に近づくよう計算
const pointsPerQuestion = Math.floor(100 / numQuestions);
const totalPoints = pointsPerQuestion * numQuestions;
// 例: 10問 → 10点×10 = 100点
// 例: 7問 → 14点×7 = 98点
```

### 10.4 複数クラス配信時のフロー

1. マスターFormsを1つ作成
2. 2クラス目以降はマスターをコピー
3. 各Formsを対応するClassroomに下書き登録
4. 1クラスのみの場合はコピーせずマスターを直接使用

---

## 11. コードレビュー観点

### 11.1 セキュリティ

- [ ] APIキーがフロントエンドに露出していないか
- [ ] OAuthトークンの管理が適切か（httpOnlyクッキー推奨）
- [ ] ユーザー入力のサニタイズ（フォルダID、章範囲）

### 11.2 API連携

- [ ] Google APIのエラーレスポンスが適切にハンドリングされているか
- [ ] Gemini APIのJSON出力がスキーマに準拠しているか検証しているか
- [ ] APIレート制限を考慮した設計になっているか

### 11.3 UX

- [ ] ローディング中の進捗表示が適切か
- [ ] エラーメッセージがユーザーにとって分かりやすいか
- [ ] 長時間処理のタイムアウト対策があるか

---

## 12. このファイルの運用ルール

- APIエンドポイント追加時: セクション3, 4を更新
- パッケージ追加時: セクション2.3を更新
- 環境変数追加時: セクション7.2を更新
- デプロイ設定変更時: セクション9を更新

---

### 更新履歴

- 2026-03-12: 初版作成（要件定義書に基づきプロジェクト固有ルールを策定）
