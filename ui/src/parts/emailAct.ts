/** The words' key for the email act on a person: add where none is held, change where one is. */
export const emailActKey = (email: string | null | undefined) =>
  email ? 'person.emailChange' : 'person.emailAdd';
