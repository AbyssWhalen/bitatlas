import assert from 'node:assert/strict';
import test from 'node:test';
import { applyCrops } from './question-packs-draft3.mjs';
import { applyEdits, assertNoFooters, assertPackOutsideQuestions, planKnowledgePointRepairs, planQuestionSurface, verifyQuestion } from './question-packs-draft3-edits.mjs';
import { subjectOf } from './build-year.mjs';

const questions = [{ id: 'q', stem: [{ type: 'text', text: '图' }, { type: 'image', assetId: 'a' }, { type: 'image', assetId: 'b' }] }];
const first = { assetId: 'a', x: 0.2, y: 0, width: 0.8, height: 1 };
test('按题干中的图片顺序裁切，null 保留整页', () => {
  const fixture = structuredClone(questions);
  applyCrops(fixture, { q: [first, null] });
  assert.deepEqual(fixture[0].stem[1].crop, { x: 0.2, y: 0, width: 0.8, height: 1 });
  assert.deepEqual(fixture[0].stem[2], questions[0].stem[2]);
});

const image = (assetId) => ({ type: 'image', assetId, alt: `原图 ${assetId}` });
const text = (value) => ({ type: 'text', text: value });
const assets = new Set(['a', 'b', 'c', 'd', 'extra']);
const box = (assetId, alt) => ({ ...first, assetId, ...(alt === undefined ? {} : { alt }) });

function candidate(before, entries) {
  const plan = planQuestionSurface(before, entries, assets);
  const next = structuredClone(before);
  applyEdits(next, plan.edits);
  next.contentVersion = `${before.year}.0-draft.3`;
  verifyQuestion(before, next, plan);
  return { next, plan };
}

const base = { id: 'cn408-2014-q42', year: 2014, contentVersion: '2014.0-draft.2', source: { answer: { locator: 'p6' } } };

test('同年改指、改 alt 和删除按原图序执行；保留声明的无关资产，去除末次引用，去重新页', () => {
  const before = { ...base, assetIds: ['a', 'b', 'extra', 'd'],
    stem: [image('a'), text('说明'), image('b'), image('b'), image('d'), image('a')] };
  const { next, plan } = candidate(before, [box('c', '前题图'), 'remove', box('c', '同一页'), 'remove', box('a', '新说明')]);
  assert.deepEqual(next.assetIds, ['a', 'c', 'extra']);
  assert.deepEqual(next.stem.map((b) => b.assetId ?? b.text), ['c', '说明', 'c', 'a']);
  assert.deepEqual(next.stem.filter((b) => b.type === 'image').map((b) => b.alt), ['前题图', '同一页', '新说明']);
  assert.deepEqual(plan.images.repointed.map((r) => r.imageIndex), [0, 2]);
  assert.deepEqual(plan.images.removed.map((r) => r.imageIndex), [1, 3]);
  assert.deepEqual(plan.images.cropped.map((r) => r.imageIndex), [0, 2, 4]);
  assert.deepEqual(plan.images.altChanged.map((r) => r.imageIndex), [0, 2, 4]);
  for (const tamper of [(q) => { q.stem[0].crop.y = 0.1; }, (q) => { q.stem[0].alt = '篡改'; }, (q) => q.assetIds.reverse(),
    (q) => q.stem.push(image('b')), (q) => { q.unknown = true; }]) {
    const changed = structuredClone(next);
    tamper(changed);
    assert.throws(() => verifyQuestion(before, changed, plan));
  }
});

test('题干以外的图片继续持有旧 id；目标已声明时沿用其原位置', () => {
  const outside = { options: [{ id: 'A', content: [image('a')] }], answer: { reference: [image('a')] },
    explanation: [{ content: [image('a')] }], hints: [[image('a')]] };
  for (const [key, value] of Object.entries(outside)) {
    const before = { ...base, [key]: value, assetIds: ['a', 'extra', 'b'], stem: [image('a'), image('b')] };
    assert.deepEqual(candidate(before, [box('b', '另一页'), 'remove']).next.assetIds, before.assetIds);
  }
  const before = { ...base, assetIds: ['a', 'extra', 'b'], stem: [text('题干'), image('a'), image('b')] };
  assert.deepEqual(candidate(before, [box('b', '另一页'), null]).next.assetIds, ['extra', 'b']);
  const cleared = candidate(before, ['remove', 'remove']).next;
  assert.deepEqual(cleared.stem, [text('题干')]);
  assert.deepEqual(cleared.assetIds, ['extra']);
});

test('拒绝跨年、未指定改指 alt、空白或非字符串 alt、未知动作或字段；整份清单验证后再写', () => {
  for (const bad of [box('outside', '跨年'), box('b'), box('b', '  '), box('a', ''), box('a', null), 'keep', { ...box('a'), label: '图' }]) {
    const initial = [{ id: 'one', stem: [image('a')], assetIds: ['a'] }, { id: 'two', stem: [image('a')], assetIds: ['a'] }];
    const copy = structuredClone(initial);
    assert.throws(() => applyCrops(copy, { one: ['remove'], two: [bad] }, [...assets].map((id) => ({ id }))));
    assert.deepEqual(copy, initial);
  }
});

test('页脚整行匹配，分别清理表头、单元格、代码和选项，保留缩进和非相邻空行', () => {
  const long = '2014 年全国硕士研究生入学统一考试计算机科学与技术学科联考计算机学科专业基础综合试题 ';
  const short = long.replace('计算机科学与技术学科联考', '');
  const full = long + '第 8 页（共 11 页）';
  const compact = long + '第8页，共11页';
  const basic = short + '第 8 页（共 11 页）';
  const prose = `${full} 是版面示例\n正文提及 ${compact}\n${short}第8页，共11页`;
  const before = { ...base, stem: [text(prose), { type: 'table', headers: [`表头 \n\n${full}`], rows: [[`${basic}\n\n格`]] },
    { type: 'code', code: `  line1  \r\n  \r\n\t${compact}  \r\n\r\n    line2  \r\n\r\n\r\nend  ` }],
    options: [{ id: 'A', content: [text(`选项\n${full}\n${basic}\n`)] }] };
  const { plan, next } = candidate(before);
  assert.equal(plan.footerLines, 5);
  assert.deepEqual(next.stem, [text(prose), { type: 'table', headers: ['表头'], rows: [['格']] },
    { type: 'code', code: '  line1\r\n    line2  \r\n\r\n\r\nend  ' }]);
  assert.equal(next.options[0].content[0].text, '选项');
  assert.throws(() => assertNoFooters(before));
  assertNoFooters(next);
  assert.equal(planQuestionSurface(next, undefined, assets).footerLines, 0);
});

test('两题逐字匹配末行和旧选项再覆盖，答案保持原 id；图示题沿用原题', () => {
  const originals = [...'ABCD'].map((id) => ({ id, content: [text(`选项 ${id} 为图示，请通过来源页对照原卷作答。`)] }));
  const cases = [
    ['cn408-2011-q10', 'A. 顺序存储B. 散列存储C. 链式存储D. 索引存储', ['顺序存储', '散列存储', '链式存储', '索引存储'], 'A'],
    ['cn408-2019-q24', 'A. 仅I B. 仅III C. 仅I、II D ．I、II、III', ['仅I', '仅III', '仅I、II', 'I、II、III'], 'C'],
  ];
  for (const [id, line, expected, optionId] of cases) {
    const before = { ...base, id, year: Number(id.slice(6, 10)), stem: [text(`题干 \n${line}`), image('a')], assetIds: ['a'],
      answer: { type: 'choice', optionId }, options: originals };
    const { plan, next } = candidate(before, ['remove']);
    assert.deepEqual(next.stem, [text('题干')]);
    assert.deepEqual(next.options.map((o) => o.content[0].text), expected);
    assert.deepEqual(plan.optionOverride.options.map((o) => o.before), originals.map((o) => o.content[0].text));
    assert.equal(next.answer.optionId, optionId);
    assert.throws(() => planQuestionSurface({ ...before, stem: [text(`题干\n${line}·`)] }, undefined, assets));
    assert.throws(() => planQuestionSurface({ ...before, options: next.options }, undefined, assets));
    for (const pictureId of ['cn408-2010-q03', 'cn408-2017-q08']) {
      assert.deepEqual(candidate({ ...before, id: pictureId }).next.options, originals);
    }
  }
});
test('逐题文字修正在页脚清理之后恰改一处，可还原核对', () => {
  const footerLine = '2023 年全国硕士研究生入学统一考试计算机学科专业基础综合试题 第 4 页（共 11 页）';
  const before = { ...base, id: 'cn408-2023-q33', year: 2023, stem: [text(`至少是\n（注：M=106）        。 \n${footerLine}`), image('a')],
    assetIds: ['a'] };
  const { plan, next } = candidate(before, ['remove']);
  assert.equal(next.stem[0].text, '至少是\n（注：M=10⁶）        。');
  assert.deepEqual(plan.textRepair.repairs, [{ path: 'stem.0.text', from: '（注：M=106）', to: '（注：M=10⁶）' }]);
  const changed = structuredClone(next);
  changed.stem[0].text = changed.stem[0].text.replace('10⁶', '10^6');
  assert.throws(() => verifyQuestion(before, changed, plan));
  assert.throws(() => planQuestionSurface({ ...before, stem: [text('（注：M=106）（注：M=106）')] }, undefined, assets));
  assert.throws(() => planQuestionSurface({ ...before, stem: [text('没有这一处')] }, undefined, assets));
});

test('综合题科目按原卷修正，题目、科目节点和本题知识点一起改，可还原核对', () => {
  const before = { ...base, id: 'cn408-2014-q43', subject: 'computer-organization', stem: [text('路由表')], assetIds: [],
    knowledgePointIds: ['subject-computer-organization', 'topic-2014-q43'] };
  const { next, plan } = candidate(before);
  assert.equal(next.subject, 'computer-networks');
  assert.deepEqual(next.knowledgePointIds, ['subject-computer-networks', 'topic-2014-q43']);
  assert.deepEqual(plan.subjectRepair, { id: 'cn408-2014-q43', from: 'computer-organization', to: 'computer-networks' });
  const changed = structuredClone(next);
  changed.subject = 'operating-systems';
  assert.throws(() => verifyQuestion(before, changed, plan));
  assert.throws(() => planQuestionSurface({ ...before, subject: 'computer-networks' }, undefined, assets));
  const topic = { id: 'topic-2014-q43', subject: 'computer-organization', name: '题', parentId: 'subject-computer-organization' };
  const pack = { manifest: { id: 'cn408-2014' }, questions: [before], knowledgePoints: [topic] };
  const edits = planKnowledgePointRepairs(pack);
  const repaired = structuredClone(pack);
  applyEdits(repaired, edits);
  assert.deepEqual(repaired.knowledgePoints[0], { ...topic, subject: 'computer-networks', parentId: 'subject-computer-networks' });
  assertPackOutsideQuestions(repaired, pack, edits);
  repaired.knowledgePoints[0].name = '改';
  assert.throws(() => assertPackOutsideQuestions(repaired, pack, edits));
  assert.equal(subjectOf(43, 2014), 'computer-networks');
  assert.equal(subjectOf(43, 2015), 'computer-organization');
});

test('拒绝错误的绑定、数量、形状与坐标，失败时不修改已有块', () => {
  for (const data of [null, [], { unknown: [] }, { q: [] }, { q: [null, first] }, { q: [{ ...first, extra: 1 }, null] },
    ...[{ x: -1 }, { y: 1.1 }, { width: 0 }, { height: 0 }, { width: 1 }, { y: 0.1 }, { x: '0' }, { x: NaN }].map((bad) => ({ q: [{ ...first, ...bad }, null] })),
    { q: [first, { ...first, width: 0 }] }]) {
    const fixture = structuredClone(questions);
    assert.throws(() => applyCrops(fixture, data));
    assert.deepEqual(fixture, questions);
  }
});
