import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { computeContentPackHash, validateContentPack } from '@408os/content-schema';
import { applyEdits, assertPackOutsideQuestions, planKnowledgePointRepairs, planQuestionSurface, surfaceReport, validateCropIds, verifyQuestion } from './question-packs-draft3-edits.mjs';
export { applyCrops } from './question-packs-draft3-edits.mjs';

const root = fileURLToPath(new URL('../../../', import.meta.url));
const out = path.join(root, 'output', 'question-packs-draft3-2026-11-30');
const read = (file) => readFileSync(file, 'utf8');
const hash = (s) => createHash('sha256').update(s).digest('hex');
const years = Array.from({ length: 16 }, (_, i) => 2010 + i);

function baselineText(saved, active) {
  return read(existsSync(saved) ? saved : active);
}

function replace(file, text) {
  if (existsSync(file) && read(file) === text) return;
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, text, { flag: 'wx' });
  renameSync(temp, file);
}

function run() {
  const { values } = parseArgs({ options: { crops: { type: 'string' } } });
  const cropsText = values.crops ? read(values.crops) : null;
  const crops = cropsText === null ? {} : JSON.parse(cropsText);
  const catalog = JSON.parse(read(path.join(root, 'output/learning-release-2026-11-30-c/production-catalog-before.json')));
  const evidence = read(path.join(root, 'docs/content-answer-verification-2026-11-25.md'));
  const reviewed = new Map([...evidence.matchAll(/^\| `(cn408-\d{4}-q\d\d)` \| ([A-D]) \| \2 \| 一致 \|/gm)].map((m) => [m[1], m[2]]));
  assert.equal(reviewed.size, 46);
  const reportPath = path.join(out, 'report.json');
  const prior = existsSync(reportPath) ? JSON.parse(read(reportPath)).years : [];
  const inputs = years.map((year) => {
    const publicPath = path.join(root, `apps/web/public/content/${year}.json`);
    const generated = path.join(root, 'local-data/generated');
    const mirrorPath = path.join(generated, `${year}.pack.json`);
    const qualityPath = path.join(generated, `${year}.quality.json`);
    const savedPack = path.join(out, 'baseline', `${year}.json`);
    const savedQuality = path.join(out, 'baseline', `${year}.quality.json`);
    const baseText = baselineText(savedPack, publicPath);
    const qualityText = baselineText(savedQuality, qualityPath);
    const pack = JSON.parse(baseText), quality = JSON.parse(qualityText);
    const row = catalog.find((r) => r.id === `cn408-${year}` && r.kind === 'questions');
    assert.equal(row.version, `${year}.0-draft.2`);
    assert.equal(pack.manifest.contentVersion, row.version);
    assert.equal(pack.manifest.sha256, row.digest);
    assert.equal(computeContentPackHash(pack), row.digest, `${year} 生产摘要不符`);
    const last = prior.find((r) => r.year === year);
    if (last) assert.equal(hash(qualityText), last.baseQualityFile);
    for (const file of [publicPath, mirrorPath]) assert([hash(baseText), last?.file, last?.previousFile].includes(hash(read(file))), `${file} 有外部修改`);
    assert([hash(qualityText), last?.qualityFile].includes(hash(read(qualityPath))), `${year} 质量记录有外部修改`);
    return { year, pack, quality, baseText, qualityText, savedPack, savedQuality, publicPath, mirrorPath, qualityPath, row, last };
  });
  validateCropIds(inputs.flatMap((i) => i.pack.questions), crops);
  const rows = inputs.map((i) => {
    const { year, pack, quality, row } = i;
    const original = JSON.parse(i.baseText);
    const oldQuality = JSON.parse(i.qualityText);
    const version = `${year}.0-draft.3`;
    const marks = [], locators = [], plans = [];
    const assets = new Set(original.assets.map((a) => a.id));
    // 独立还原获准的字段后，逐年比较完整对象，连字段增删和数组次序也检查。
    pack.manifest.contentVersion = version;
    const knowledgePointEdits = planKnowledgePointRepairs(original);
    applyEdits(pack, knowledgePointEdits);
    for (const [index, q] of pack.questions.entries()) {
      const before = original.questions[index];
      const plan = planQuestionSurface(before, crops[q.id], assets);
      applyEdits(q, plan.edits);
      plans.push(plan);
      assert.equal(q.contentVersion, row.version);
      q.contentVersion = version;
      const record = quality.quality.find((r) => r.number === q.number);
      if (plan.subjectRepair) {
        assert.equal(record.subject, plan.subjectRepair.from);
        record.subject = plan.subjectRepair.to;
      }
      if (q.kind === 'single-choice') {
        assert.equal(record.verifiedAgainstRebuild === false, reviewed.has(q.id), q.id);
        if (reviewed.has(q.id)) {
          assert.equal(q.answer.optionId, reviewed.get(q.id));
          record.verifiedAgainstRebuild = true;
          marks.push(q.number);
        }
      }
      if (q.source.answer.locator.includes('assumed')) {
        assert((year === 2024 || year === 2025) && q.kind === 'single-choice');
        assert.deepEqual(q.source.answer.pages, [1]);
        assert.equal(q.source.answer.locator, `answer table (page 1 assumed); answer ${q.number}`);
        q.source.answer.locator = `answers-1.jpg (printed page ${year === 2024 ? 84 : 85}); answer ${q.number}`;
        locators.push(q.number);
      }
      verifyQuestion(before, q, plan);
    }
    assert.equal(locators.length, year >= 2024 ? 40 : 0);
    pack.manifest.sha256 = computeContentPackHash(pack);
    assertPackOutsideQuestions(pack, original, knowledgePointEdits);
    assert.deepEqual({ ...pack.manifest, contentVersion: row.version, sha256: row.digest }, original.manifest);
    const validation = validateContentPack(pack, { enforceExamShape: true });
    assert(validation.success, JSON.stringify(validation.issues));
    quality.answerKeyContract = `选择题 40/40 已核对；原生成器对照 ${40 - marks.length} 题，2026-11-25 独立读图补核 ${marks.length} 题。`;
    const restoredQuality = structuredClone(quality);
    restoredQuality.answerKeyContract = oldQuality.answerKeyContract;
    for (const entry of restoredQuality.quality) if (marks.includes(entry.number)) entry.verifiedAgainstRebuild = false;
    for (const { id, from } of plans.map((p) => p.subjectRepair).filter(Boolean)) {
      restoredQuality.quality.find((entry) => entry.number === Number(id.slice(-2))).subject = from;
    }
    assert.deepEqual(restoredQuality, oldQuality);
    i.text = JSON.stringify(pack);
    i.qualityResult = JSON.stringify(quality, null, 1);
    const file = hash(i.text);
    const previousFile = i.last?.file === file ? i.last.previousFile : i.last?.file;
    return { year, version, baseline: row.digest, digest: pack.manifest.sha256, file, previousFile, qualityFile: hash(i.qualityResult),
      baseQualityFile: hash(i.qualityText), marks, locators, ...surfaceReport(plans) };
  });
  assert.equal(rows.flatMap((r) => r.marks).length, 46);
  assert.equal(rows.reduce((n, r) => n + r.footerLines, 0), 163);
  assert.equal(rows.flatMap((r) => r.footers).length, 163);
  assert.deepEqual(rows.flatMap((r) => r.optionOverrides.map((q) => q.id)), ['cn408-2011-q10', 'cn408-2019-q24']);
  assert.deepEqual(rows.flatMap((r) => r.textRepairs.map((q) => q.id)), ['cn408-2023-q33']);
  assert.equal(rows.flatMap((r) => r.subjectRepairs).length, 11);
  mkdirSync(path.join(out, 'baseline'), { recursive: true });
  for (const i of inputs) {
    if (!existsSync(i.savedPack)) writeFileSync(i.savedPack, i.baseText, { flag: 'wx' });
    if (!existsSync(i.savedQuality)) writeFileSync(i.savedQuality, i.qualityText, { flag: 'wx' });
  }
  // 先记目标再逐文件原子替换，首次运行中断后可凭基线及回执继续。
  replace(reportPath, JSON.stringify({ cropsSha256: cropsText === null ? null : hash(cropsText), years: rows, strictDiff: true }, null, 2) + '\n');
  for (const i of inputs) {
    replace(i.publicPath, i.text);
    replace(i.mirrorPath, i.text);
    replace(i.qualityPath, i.qualityResult);
    assert.equal(read(i.publicPath), read(i.mirrorPath));
  }
  const images = rows.flatMap((r) => r.images);
  const counts = Object.fromEntries(['cropped', 'repointed', 'removed', 'altChanged'].map((k) => [k, images.flatMap((q) => q[k]).length]));
  console.log(`16 套题包，46 个核对标记，80 条 locator，163 行页脚，2 道选项覆盖，1 处文字修正，11 道科目修正。图片块 ${JSON.stringify(counts)}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run();
