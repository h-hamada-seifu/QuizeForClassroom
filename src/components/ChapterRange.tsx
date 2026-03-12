'use client';

interface Props {
  value: string;
  onChange: (value: string) => void;
}

export function ChapterRange({ value, onChange }: Props) {
  return (
    <div>
      <label htmlFor="chapterRange">抽出範囲（章指定）</label>
      <input
        type="text"
        id="chapterRange"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="例: 第3章〜第5章、3-5、Chapter 3 など（空欄で全範囲）"
      />
      <p className="hint">Gemini APIが自然言語で解釈するため、自由な形式で入力できます</p>
    </div>
  );
}
