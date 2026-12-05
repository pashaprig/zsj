/** The tag match key (AC-13b): lower case, trimmed, inner whitespace collapsed. Pure. */
export function tagKey(name: string): string {
  return name.trim().replace(/\s+/g, ' ').toLowerCase();
}
