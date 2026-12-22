/** A drawn part's markup with what changes from one run to the next taken out: Mantine's generated ids, and the hash a stylesheet module adds to its class names. A test that says a part draws as it did compares this against the markup written down before the change. */
export const plain = (html: string) =>
  html
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/mantine-[a-z0-9]{9}(?![a-z0-9])/g, 'mantine-ID')
    .replace(/_(\w+?)_[0-9a-f]{6}\b/g, '_$1');
