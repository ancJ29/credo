/** The letter of the drawn mark: the first of the name, in capitals; none for a name with nothing in it. */
export const markLetter = (name: string): string => name.trim().charAt(0).toUpperCase();
