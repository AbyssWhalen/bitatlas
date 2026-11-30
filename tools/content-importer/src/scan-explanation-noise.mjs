import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const papers = fileURLToPath(new URL('../../../apps/web/public/content/', import.meta.url));
const patterns = {
  io: /(?<![a-z])(?:V[O0]|1\s*\/\s*[O0]|I\s*\/\s*0)(?![a-z])/giu,
  frame: /顿|幀|数据贞|发送贞|接收贞/gu,
  folio: /[·•]\s*\d{2,3}\s*[·•]|第\s*\d+\s*页/gu,
  glyph: /�/gu,
  punctuation: /[,，]{2,}|[;；]{2,}|[。．]{2,}|[（(][^()（）\n]{1,32}(?:\)|）)/gu,
};
const candidates = [];
for (const year of [2019, 2021, 2024, 2025]) {
  const paper = JSON.parse(await readFile(path.join(papers, `${year}.json`), 'utf8'));
  for (const question of paper.questions) for (const section of question.explanation) {
    for (const [blockIndex, block] of section.content.entries()) {
      if (block.type !== 'text') continue;
      for (const [signal, expression] of Object.entries(patterns)) for (const match of block.text.matchAll(expression)) {
        if (signal === 'punctuation' && /^(?:\(.*\)|（.*）)$/u.test(match[0])) continue;
        candidates.push({ questionId: question.id, version: question.contentVersion, sectionId: section.id, blockIndex,
          offset: match.index, signal, token: match[0], context: block.text.slice(Math.max(0, match.index - 20), match.index + match[0].length + 20),
          answerPages: question.source.answer.pages });
      }
    }
  }
}
console.log(JSON.stringify(candidates, null, 2));
