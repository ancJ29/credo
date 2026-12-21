import { markLettersAreDrawn } from '@credo/shared';

/** The letters of the drawn mark: the company's own where it was given drawable ones, else the first of the name, in capitals; none for a name with nothing in it. */
export const markLetter = (name: string, markLetters?: string): string =>
  markLetters !== undefined && markLettersAreDrawn(markLetters)
    ? markLetters
    : name.trim().charAt(0).toUpperCase();
