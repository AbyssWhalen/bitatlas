import assert from 'node:assert/strict';

const footer = /^\d{4} 年全国硕士研究生入学统一考试(?:计算机科学与技术学科联考计算机学科专业基础综合试题 (?:第 \d+ 页（共 \d+ 页）|第\d+页，共\d+页)|计算机学科专业基础综合试题 第 \d+ 页（共 \d+ 页）)$/u;
const optionRepairs = new Map([
  ['cn408-2011-q10', { line: 'A. 顺序存储B. 散列存储C. 链式存储D. 索引存储', texts: ['顺序存储', '散列存储', '链式存储', '索引存储'] }],
  ['cn408-2019-q24', { line: 'A. 仅I B. 仅III C. 仅I、II D ．I、II、III', texts: ['仅I', '仅III', '仅I、II', 'I、II、III'] }],
]);
// OCR lost superscripts; each fix was read off the scan by the 2026-11-30 crop review.
const textRepairs = new Map([
  ['cn408-2023-q33', [{ from: '（注：M=106）', to: '（注：M=10⁶）' }]],
]);
// The importer assumed the usual 41–47 subject order; these three years differ.
// The targets equal the subjects in the reviewed member learning pack mappings.
export const subjectRepairs = new Map([
  ['cn408-2014-q43', ['computer-organization', 'computer-networks']],
  ['cn408-2014-q45', ['operating-systems', 'computer-organization']],
  ['cn408-2014-q47', ['computer-networks', 'operating-systems']],
  ['cn408-2016-q41', ['data-structures', 'computer-networks']],
  ['cn408-2016-q43', ['computer-organization', 'data-structures']],
  ['cn408-2016-q45', ['operating-systems', 'computer-organization']],
  ['cn408-2016-q47', ['computer-networks', 'operating-systems']],
  ['cn408-2019-q43', ['computer-organization', 'operating-systems']],
  ['cn408-2019-q44', ['computer-organization', 'operating-systems']],
  ['cn408-2019-q45', ['operating-systems', 'computer-organization']],
  ['cn408-2019-q46', ['operating-systems', 'computer-organization']],
]);

function repairSubject(question, edits) {
  const repair = subjectRepairs.get(question.id);
  if (!repair) return;
  const [from, to] = repair;
  assert.equal(question.subject, from, `${question.id} 原科目不符`);
  const index = question.knowledgePointIds.indexOf(`subject-${from}`);
  assert(index !== -1, `${question.id} 缺少科目知识点`);
  edits.push({ path: ['subject'], before: from, after: to });
  edits.push({ path: ['knowledgePointIds', index], before: `subject-${from}`, after: `subject-${to}` });
  return { id: question.id, from, to };
}

// Pack-level edits: each repaired question's own topic point moves under the new subject.
export function planKnowledgePointRepairs(pack) {
  const edits = [];
  for (const question of pack.questions) {
    const repair = subjectRepairs.get(question.id);
    if (!repair) continue;
    const [from, to] = repair;
    const topicId = `topic-${question.id.slice(6, 10)}-q${question.id.slice(-2)}`;
    assert(question.knowledgePointIds.includes(topicId), `${question.id} 缺少本题知识点`);
    assert.equal(pack.questions.filter((q) => q.knowledgePointIds.includes(topicId)).length, 1, `${topicId} 被多题引用`);
    const index = pack.knowledgePoints.findIndex((point) => point.id === topicId);
    const point = pack.knowledgePoints[index];
    assert(point && point.subject === from && point.parentId === `subject-${from}`, `${topicId} 原科目不符`);
    edits.push({ path: ['knowledgePoints', index, 'subject'], before: from, after: to });
    edits.push({ path: ['knowledgePoints', index, 'parentId'], before: `subject-${from}`, after: `subject-${to}` });
  }
  return edits;
}

function repairTexts(question, edits) {
  const repairs = textRepairs.get(question.id);
  if (!repairs) return;
  const applied = [];
  for (const { from, to } of repairs) {
    const hits = [...textFields(question)].filter(([, text]) => text.includes(from));
    assert.equal(hits.length, 1, `${question.id} 应恰有一处“${from}”`);
    const [[path, text]] = hits;
    assert.equal(text.split(from).length, 2, `${question.id} “${from}”出现多次`);
    const edit = { path, before: text, after: text.replace(from, to) };
    applyEdits(question, [edit]);
    edits.push(edit);
    applied.push({ path: path.join('.'), from, to });
  }
  return { id: question.id, repairs: applied };
}

function stripFooters(text) {
  const kept = [];
  let afterFooter = false, count = 0;
  // Keep each line's original terminator and indentation, including in code blocks.
  for (const line of text.split(/(?<=\n)|(?<=\r)(?!\n)/u)) {
    if (footer.test(line.trim())) {
      count++;
      while (kept.length && !kept.at(-1).trim()) kept.pop();
      if (kept.length) kept[kept.length - 1] = kept.at(-1).replace(/[^\S\r\n]+([\r\n]*)$/u, '$1');
      afterFooter = true;
    } else if (!afterFooter || line.trim()) {
      kept.push(line);
      afterFooter = false;
    }
  }
  const result = kept.join('');
  return { count, text: afterFooter ? result.trimEnd() : result };
}

function* textFields(question) {
  const groups = [[['stem'], question.stem], ...(question.options ?? []).map((o, i) => [['options', i, 'content'], o.content])];
  for (const [prefix, blocks] of groups) {
    for (const [index, block] of blocks.entries()) {
      const path = [...prefix, index];
      if (block.type === 'table') {
        for (const [i, text] of block.headers.entries()) yield [[...path, 'headers', i], text];
        for (const [i, row] of block.rows.entries()) {
          for (const [j, text] of row.entries()) yield [[...path, 'rows', i, j], text];
        }
      } else {
        const fields = { text: ['text'], code: ['code'], math: ['expression'], image: ['alt', 'caption'] };
        for (const field of fields[block.type]) if (field in block) yield [[...path, field], block[field]];
      }
    }
  }
}

function repairOptions(question, edits) {
  const repair = optionRepairs.get(question.id);
  if (!repair) return;
  const blockIndex = question.stem.findLastIndex((b) => b.type === 'text');
  const stem = question.stem[blockIndex]?.text;
  const suffix = '\n' + repair.line;
  assert(stem?.endsWith(suffix), `${question.id} 题干选项原文不符`);
  assert.deepEqual(question.options.map((o) => o.id), ['A', 'B', 'C', 'D']);
  const options = question.options.map(({ id, content }, index) => {
    const before = `选项 ${id} 为图示，请通过来源页对照原卷作答。`;
    assert.deepEqual(content, [{ type: 'text', text: before }], `${question.id} 选项 ${id} 原文不符`);
    const after = repair.texts[index];
    edits.push({ path: ['options', index, 'content', 0, 'text'], before, after });
    return { id, before, after };
  });
  edits.push({ path: ['stem', blockIndex, 'text'], before: stem, after: stem.slice(0, -suffix.length).trimEnd() });
  return { id: question.id, removedLine: repair.line, options, answerOptionId: question.answer.optionId };
}

function planImages(q, entries, assets) {
  const images = q.stem.map((block, index) => ({ block, index })).filter(({ block }) => block.type === 'image');
  assert(Array.isArray(entries) && entries.length === images.length, `${q.id} 图片条数不符`);
  const changes = { id: q.id, cropped: [], repointed: [], removed: [], altChanged: [] };
  const edits = [], removals = [], replacements = new Map();
  const otherBlocks = [...(q.options ?? []).flatMap((o) => o.content), ...(q.answer?.reference ?? []),
    ...(q.explanation ?? []).flatMap((e) => e.content), ...(q.hints ?? []).flat()];
  const referenced = new Set(otherBlocks.filter((b) => b.type === 'image').map((b) => b.assetId));

  for (const [imageIndex, { block, index }] of images.entries()) {
    const entry = entries[imageIndex];
    const old = block.assetId;
    const path = ['stem', index];
    if (entry === null) { referenced.add(old); continue; }
    if (entry === 'remove') {
      if (!replacements.has(old)) replacements.set(old, new Set());
      removals.push({ path, before: block });
      changes.removed.push({ imageIndex, assetId: old });
      continue;
    }
    assert(entry && typeof entry === 'object' && !Array.isArray(entry), `${q.id} 裁切条目无效`);
    const { assetId, alt, x, y, width, height } = entry;
    const hasAlt = Object.hasOwn(entry, 'alt');
    const keys = ['assetId', 'height', 'width', 'x', 'y'];
    if (hasAlt) keys.unshift('alt');
    assert.deepEqual(Object.keys(entry).sort(), keys, `${q.id} 裁切字段不符`);
    assert(assets ? assets.has(assetId) : assetId === old, `${q.id} assetId 不在本年资产中或未提供资产列表`);
    assert(!hasAlt || (typeof alt === 'string' && alt.trim()), `${q.id} alt 必须为非空字符串`);
    assert([x, y, width, height].every((v) => Number.isFinite(v) && v >= 0 && v <= 1)
      && width > 0 && height > 0 && x + width <= 1 && y + height <= 1, `${q.id} 裁切坐标越界`);
    if (assetId !== old) {
      assert(hasAlt, `${q.id} 改指须指定 alt`);
      if (!replacements.has(old)) replacements.set(old, new Set());
      replacements.get(old).add(assetId);
      changes.repointed.push({ imageIndex, from: old, to: assetId });
    }
    const crop = { x, y, width, height };
    referenced.add(assetId);
    changes.cropped.push({ imageIndex, assetId, crop });
    if (hasAlt && alt !== block.alt) changes.altChanged.push({ imageIndex, before: block.alt, after: alt });
    edits.push({ path, before: block, after: { ...block, assetId, ...(hasAlt ? { alt } : {}), crop } });
  }
  if (replacements.size) {
    const declared = new Set(q.assetIds), added = new Set(), after = [];
    for (const id of q.assetIds) {
      if (!replacements.has(id) || referenced.has(id)) after.push(id);
      for (const target of replacements.get(id) ?? []) {
        if (!declared.has(target) && !added.has(target)) { after.push(target); added.add(target); }
      }
    }
    edits.push({ path: ['assetIds'], before: q.assetIds, after });
  }
  // Delete from the end so every index always refers to the original stem.
  return { changes, edits: [...edits, ...removals.reverse()] };
}

// Plan for one frozen question. Each allowed edit carries exactly the value it replaces.
export function planQuestionSurface(before, entries, assets) {
  const edits = [];
  let footerLines = 0;
  for (const [path, text] of textFields(before)) {
    const clean = stripFooters(text);
    if (clean.count) { edits.push({ path, before: text, after: clean.text }); footerLines += clean.count; }
  }
  const afterText = structuredClone(before);
  applyEdits(afterText, edits);
  const textRepair = repairTexts(afterText, edits);
  const optionOverride = repairOptions(afterText, edits);
  const subjectRepair = repairSubject(afterText, edits);
  const images = entries === undefined ? undefined : planImages(afterText, entries, assets);
  if (images) edits.push(...images.edits);
  return { id: before.id, edits, footerLines, textRepair, optionOverride, subjectRepair, images: images?.changes };
}

export function applyEdits(question, edits, restore = false) {
  for (const edit of restore ? [...edits].reverse() : edits) {
    const parent = edit.path.slice(0, -1).reduce((value, key) => value[key], question);
    const key = edit.path.at(-1);
    if (!Object.hasOwn(edit, 'after')) {
      if (restore) parent.splice(key, 0, structuredClone(edit.before));
      else { assert.deepEqual(parent[key], edit.before, question.id); parent.splice(key, 1); }
    } else {
      assert.deepEqual(parent[key], restore ? edit.after : edit.before, `${question.id} ${edit.path.join('.')}`);
      parent[key] = structuredClone(restore ? edit.before : edit.after);
    }
  }
}

export function assertNoFooters(question) {
  for (const [path, text] of textFields(question)) {
    assert(!text.split(/\r\n|\r|\n/u).some((line) => footer.test(line.trim())), `${question.id} ${path.join('.')} 残留页脚`);
  }
}

export function verifyQuestion(before, next, plan) {
  const restored = structuredClone(next);
  assertNoFooters(restored);
  applyEdits(restored, plan.edits, true);
  assert.equal(restored.contentVersion, `${before.year}.0-draft.3`);
  restored.contentVersion = before.contentVersion;
  if (before.source.answer.locator.includes('assumed')) {
    assert([2024, 2025].includes(before.year) && before.kind === 'single-choice');
    assert.equal(restored.source.answer.locator, `answers-1.jpg (printed page ${before.year === 2024 ? 84 : 85}); answer ${before.number}`);
    restored.source.answer.locator = before.source.answer.locator;
  }
  assert.deepEqual(restored, before, before.id);
}

export function surfaceReport(plans) {
  const footers = plans.filter((p) => p.footerLines).map(({ id, footerLines }) => ({ id, lines: footerLines }));
  const images = plans.filter((p) => p.images).map((p) => p.images);
  return {
    images, cropped: images.flatMap(({ id, cropped }) => cropped.map(({ assetId }) => ({ id, assetId }))),
    footerLines: footers.reduce((n, q) => n + q.lines, 0), footers,
    optionOverrides: plans.filter((p) => p.optionOverride).map((p) => p.optionOverride),
    textRepairs: plans.filter((p) => p.textRepair).map((p) => p.textRepair),
    subjectRepairs: plans.filter((p) => p.subjectRepair).map((p) => p.subjectRepair),
  };
}

// Undo the pack-level topic edits and compare everything except questions and manifest.
export function assertPackOutsideQuestions(next, before, knowledgePointEdits) {
  const restored = { ...next, knowledgePoints: structuredClone(next.knowledgePoints) };
  applyEdits(restored, knowledgePointEdits, true);
  assert.deepEqual({ ...restored, questions: before.questions, manifest: before.manifest }, before);
}

export function validateCropIds(questions, crops) {
  assert(crops && typeof crops === 'object' && !Array.isArray(crops), '裁切清单须为对象');
  const ids = new Set(questions.map((q) => q.id));
  for (const id of Object.keys(crops)) assert(ids.has(id), `未知题号 ${id}`);
}

export function applyCrops(questions, crops, assets) {
  validateCropIds(questions, crops);
  const allowed = assets && new Set(assets.map((a) => a.id));
  const plans = questions.filter((q) => Object.hasOwn(crops, q.id)).map((q) => [q, planImages(q, crops[q.id], allowed)]);
  for (const [q, plan] of plans) applyEdits(q, plan.edits);
}
