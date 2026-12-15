let counter = 0;

/**
 * Short, collision-resistant ids for things created in the editor.
 * Not cryptographic; ids only need to be unique within one workflow.
 */
export function createId(prefix: string): string {
  counter = (counter + 1) % 1_000_000;
  const random = Math.random().toString(36).slice(2, 7);
  return `${prefix}-${Date.now().toString(36)}${counter.toString(36)}${random}`;
}

/** Turns "Number of employees" into "number-of-employees". */
export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}
