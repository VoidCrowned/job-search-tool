// Application letters: shared types for server and web app.

export type LetterLanguage = 'de' | 'en';
export type LanguageChoice = LetterLanguage | 'auto';
export type LetterSource = 'template' | 'claude' | 'edit';

export interface LetterVersion {
  id: string;
  createdAt: string;
  source: LetterSource;
  language: LetterLanguage;
  text: string;
  /** Keywords from the ad (Claude only); used by the ATS check. */
  adKeywords?: string[];
  /** Points the profile didn't cover, left out of the letter (Claude only). Shown next to the letter, never in it. */
  missing?: string[];
  /** Left-out points the candidate ticked as true; Claude used them as facts for this letter. */
  confirmed?: string[];
  /** The candidate's own instructions for this one letter (#104), carried into later regenerations. */
  instructions?: string;
}

export interface LetterFile {
  refnr: string;
  jobTitle: string;
  company?: string;
  /** Oldest first. */
  versions: LetterVersion[];
}

export const MAX_LETTER_LENGTH = 20_000;
/** Limits for the ticked left-out points sent with a regeneration. */
export const MAX_CONFIRMED = 20;
export const MAX_CONFIRMED_LENGTH = 300;

/** Checks the "confirmed" list from a request: undefined if absent, null if invalid. Trimmed and de-duplicated. */
export function parseConfirmed(value: unknown): string[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_CONFIRMED) return null;
  if (!value.every((v) => typeof v === 'string' && v.trim() && v.length <= MAX_CONFIRMED_LENGTH)) return null;
  return [...new Set((value as string[]).map((v) => v.trim()))];
}
export const MAX_INSTRUCTIONS_LENGTH = 1000;

/** Checks the per-letter instructions from a request: undefined if absent or blank, null if invalid. Trimmed. */
export function parseInstructions(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.length > MAX_INSTRUCTIONS_LENGTH) return null;
  return value.trim() || undefined;
}
/** Older versions beyond this are dropped. */
export const MAX_VERSIONS = 50;

/** Placeholders the user still has to fill look like "[Your name]". */
export const PLACEHOLDER = /\[[^\]\n]{2,80}\]/g;

/**
 * Last-resort cleanup for AI letters: takes "[…]" placeholders out of the text (so they can be listed next to it),
 * then drops lines left empty and stray spaces. Blank lines between paragraphs stay.
 */
export function extractPlaceholders(text: string): { text: string; removed: string[] } {
  const removed = [...new Set((text.match(PLACEHOLDER) ?? []).map((p) => p.slice(1, -1).replace(/^\s*optional\s*:\s*/i, '').trim()))].filter(Boolean);
  return { text: removePlaceholders(text), removed };
}

function removePlaceholders(text: string): string {
  return text
    .split('\n')
    .flatMap((line) => {
      if (!line.match(PLACEHOLDER)) return [line];
      const cleaned = line
        .replace(PLACEHOLDER, '')
        .replace(/[ \t]{2,}/g, ' ')
        .replace(/ +([.,;:!?])/g, '$1')
        .trim();
      return cleaned && !/^[.,;:!?]+$/.test(cleaned) ? [cleaned] : [];
    })
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function isLanguageChoice(v: unknown): v is LanguageChoice {
  return v === 'de' || v === 'en' || v === 'auto';
}
