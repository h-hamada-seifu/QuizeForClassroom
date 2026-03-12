/** 4択問題 */
export interface QuizQuestion {
  questionText: string;
  choices: string[];
  correctIndex: number;
  explanation: string;
}

/** Gemini APIからのレスポンス */
export interface GeminiQuizResponse {
  questions: QuizQuestion[];
}

/** クイズ生成リクエスト */
export interface GenerateQuizRequest {
  title: string;
  folderId: string;
  chapterRange: string;
  numQuestions: number;
  immediateRelease: boolean;
  classroomIds: ClassroomSelection[];
}

/** Classroom選択 */
export interface ClassroomSelection {
  id: string;
  name: string;
}

/** Classroomコース情報 */
export interface ClassroomCourse {
  id: string;
  name: string;
  section: string;
  description: string;
}

/** Driveファイル情報 */
export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: string;
}

/** Forms作成結果 */
export interface FormResult {
  formId: string;
  editUrl: string;
  publishedUrl: string;
  folderUrl: string;
  questionsCreated: number;
  questionsTotal: number;
  totalPoints: number;
}

/** Classroom登録結果 */
export interface ClassroomResult {
  className: string;
  formTitle: string;
  formEditUrl: string;
  success: boolean;
  error?: string;
}

/** API共通レスポンス */
export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
}

/** クイズ生成サマリー */
export interface QuizSummary {
  title: string;
  questionsCreated: number;
  questionsTotal: number;
  totalPoints: number;
  folderUrl: string;
  immediateRelease: boolean;
  classrooms: ClassroomResult[];
}
