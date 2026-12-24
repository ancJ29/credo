import { SETTINGS_FILE_MAX_BYTES } from '@credo/shared';

/** A chosen file's text, or why it is not read: over the bound, it is refused unread; a decode that fails (not
 * UTF-8) is text that is not JSON. (Never `FileReader`: the walks page's jsdom refuses it for a file of another
 * realm.) */
export async function chosenText(
  file: File,
): Promise<
  | { kind: 'text'; text: string }
  | { kind: 'refused'; problems: [{ kind: 'tooBig' } | { kind: 'not-json' }] }
> {
  if (file.size > SETTINGS_FILE_MAX_BYTES)
    return { kind: 'refused', problems: [{ kind: 'tooBig' }] };
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
    return { kind: 'text', text };
  } catch {
    return { kind: 'refused', problems: [{ kind: 'not-json' }] };
  }
}
