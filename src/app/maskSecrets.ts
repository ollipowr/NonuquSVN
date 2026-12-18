export function maskSecrets(text: string): string {
  return text.replace(/(--password)\s+\S+/g, '$1 ***');
}
