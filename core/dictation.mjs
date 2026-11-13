export function appendDictation(existing, transcript) {
  const text = String(transcript || '').trim();
  if (!text) return existing;
  return existing + (existing && !/\s$/.test(existing) && !/^[.,!?;:]/.test(text) ? ' ' : '') + text;
}
