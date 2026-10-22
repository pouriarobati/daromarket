// Mirrors the server's limits so customers see the problem before submitting.
export type ReviewDraft = { rating: number; text: string; displayName: string };

const length = (value: string) => [...value].length;

export function normalizeDraft(draft: ReviewDraft): ReviewDraft {
  return {
    rating: draft.rating,
    text: draft.text.replace(/\r\n?/g, '\n').trim(),
    displayName: draft.displayName.replace(/\s+/g, ' ').trim(),
  };
}

export function reviewDraftError(draft: ReviewDraft): string | null {
  const value = normalizeDraft(draft);
  if (!Number.isInteger(value.rating) || value.rating < 1 || value.rating > 5)
    return 'امتیاز را از ۱ تا ۵ ستاره انتخاب کنید.';
  if (length(value.text) < 10) return 'متن نظر باید دست‌کم ۱۰ نویسه باشد.';
  if (length(value.text) > 2000) return 'متن نظر حداکثر ۲۰۰۰ نویسه است.';
  if (length(value.displayName) < 2 || length(value.displayName) > 40)
    return 'نام نمایشی باید بین ۲ تا ۴۰ نویسه باشد.';
  return null;
}
