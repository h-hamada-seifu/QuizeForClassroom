import pdfParse from 'pdf-parse';

/** PDFバッファからテキストを抽出 */
export async function extractTextFromPdf(buffer: Buffer): Promise<string> {
  const result = await pdfParse(buffer);
  return result.text;
}
