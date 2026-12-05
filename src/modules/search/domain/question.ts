// The question rule (AC-02): 1–200 characters (Unicode code points) of text, after trimming.
export const QUESTION_MAX_LENGTH = 200;

export type QuestionCheck = { valid: true; text: string } | { valid: false };

export function checkQuestion(raw: string): QuestionCheck {
  const text = raw.trim();
  const length = [...text].length;
  if (length < 1 || length > QUESTION_MAX_LENGTH) return { valid: false };
  if (!/[\p{L}\p{N}]/u.test(text)) return { valid: false };
  return { valid: true, text };
}
