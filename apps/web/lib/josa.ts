/** 12/10 받침에 맞는 조사를 붙인 말 (「야자 화분을」·「선베드를」). 끝 글자가 한글이 아니면 받침 없는 쪽 — 무거운 모듈(rpg·cooking) 없이 쓰는 작은 도우미 */
export function josa(word: string, withBatchim: string, without: string): string {
  const w = word.replace(/[」』)\]\s]+$/, "");
  const c = w.charCodeAt(w.length - 1);
  return `${word}${c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 !== 0 ? withBatchim : without}`;
}
