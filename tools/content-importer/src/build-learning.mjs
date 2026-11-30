import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { computeLearningPackHash, parseLearningPack } from '@408os/content-schema';
import { concepts, prefixes } from '../../../content/learning/catalog.mjs';
import { articleDrafts } from '../../../content/learning/articles.mjs';
import { buildMemberDraft } from './member-learning-draft.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const sourceDir = path.join(root, 'content', 'learning');
const publicDir = path.join(root, 'apps', 'web', 'public', 'content');
const assignments = JSON.parse(await readFile(path.join(sourceDir, 'mappings.json'), 'utf8'));
const cardRows = (await readFile(path.join(sourceDir, 'cards.tsv'), 'utf8')).trim().split(/\r?\n/).filter((line) => !line.startsWith('#'));
const questions = [];
for (let year = 2009; year <= 2025; year++) {
  questions.push(...JSON.parse(await readFile(path.join(publicDir, `${year}.json`), 'utf8')).questions);
}
const sourceFor = (question) => ({
  questionId: question.id, questionContentVersion: question.contentVersion,
  documentSha256: question.source.question.sha256, pages: question.source.question.pages, locator: question.source.question.locator,
});
const mappings = questions.map((question) => {
  const assignment = assignments[question.id];
  if (!assignment?.length) throw new Error(`Missing explicit concept mapping: ${question.id}`);
  return {
    questionId: question.id, questionContentVersion: question.contentVersion, subject: concepts.find((concept) => concept.id === assignment[0])?.subject,
    primaryConceptId: assignment[0], conceptIds: assignment,
    legacyNodeIds: question.knowledgePointIds.filter((id) => !id.startsWith('subject-')),
    source: sourceFor(question), reviewStatus: 'needs-review',
  };
});
const cards = cardRows.map((row) => {
  const [id, conceptId, front, back, version, sourceQuestionIds] = row.split('\t');
  if (!id || !front?.trim() || !back?.trim()) throw new Error(`Incomplete card: ${id}`);
  const concept = concepts.find((item) => item.id === conceptId);
  if (!concept) throw new Error(`Unknown card concept: ${conceptId}`);
  const related = mappings.filter((mapping) => mapping.conceptIds.includes(conceptId));
  const byYear = [...new Map(related.map((mapping) => [mapping.questionId.slice(6, 10), mapping])).values()];
  const legacy = /^card-(ds|co|os|cn)-(0[1-9]|1\d|20)$/.test(id);
  if (!legacy && (!version || !sourceQuestionIds)) throw new Error(`New card needs explicit version and sources: ${id}`);
  const sourceIds = sourceQuestionIds?.split(',');
  if (sourceIds && new Set(sourceIds).size !== sourceIds.length) throw new Error(`Duplicate card source: ${id}`);
  const sources = sourceIds ? sourceIds.map((questionId) => {
    const mapping = related.find((entry) => entry.questionId === questionId);
    if (!mapping) throw new Error(`Card source does not map to its concept: ${id} / ${questionId}`);
    return mapping.source;
  }) : byYear.slice(0, 4).map((mapping) => mapping.source);
  return {
    id, version: version ?? '2026.11.20.1', subject: concept.subject, conceptIds: [conceptId],
    front: [{ type: 'text', text: front }], back: [{ type: 'text', text: back }],
    sources, reviewStatus: 'needs-review',
  };
});
const cardQuotas = { 'data-structures': 39, 'computer-organization': 39, 'operating-systems': 36, 'computer-networks': 42 };
for (const [subject, count] of Object.entries(cardQuotas)) {
  if (cards.filter((card) => card.subject === subject).length !== count) throw new Error(`Expected ${count} ${subject} cards`);
}
if (Object.keys(assignments).length !== 799 || mappings.length !== 799) throw new Error('Expected exactly 799 mappings');
// The original 20 articles cover the top five cross-year concepts of each subject as mapped on 2026-11-20.
// Pinned so that a reviewed mapping change cannot reshuffle which articles count as the originals.
const selectedConceptIds = [
  'ds.sorting.sort-properties',
  'ds.foundations.stack',
  'ds.trees.huffman',
  'ds.trees.btree',
  'ds.graphs.graph-model',
  'co.processor.isa',
  'co.io.interrupt',
  'co.io.bus',
  'co.representation.integer',
  'co.memory.cache',
  'os.memory.paging',
  'os.process.scheduling',
  'os.process.semaphore',
  'os.memory.replacement',
  'os.files.file-layout',
  'cn.network.ip',
  'cn.foundations.layers',
  'cn.foundations.channel',
  'cn.link.arq',
  'cn.link.ethernet',
];
if (articleDrafts.length !== 32 || new Set(articleDrafts.map((draft) => draft.conceptId)).size !== 32
  || selectedConceptIds.some((id) => !articleDrafts.some((draft) => draft.conceptId === id))) throw new Error('Articles must cover the top five cross-year concepts of each subject');
const articles = [...articleDrafts].sort((a, b) => a.conceptId.localeCompare(b.conceptId)).map((draft) => {
  const concept = concepts.find((entry) => entry.id === draft.conceptId);
  const related = mappings.filter((mapping) => mapping.conceptIds.includes(draft.conceptId));
  if (!selectedConceptIds.includes(draft.conceptId) && (!draft.version || !draft.sourceQuestionIds?.length)) {
    throw new Error(`New article needs explicit version and sources: ${draft.conceptId}`);
  }
  const sourceIds = draft.sourceQuestionIds;
  if (sourceIds && new Set(sourceIds).size !== sourceIds.length) throw new Error(`Duplicate article source: ${draft.conceptId}`);
  const references = sourceIds ? sourceIds.map((questionId) => {
    const mapping = related.find((entry) => entry.questionId === questionId);
    if (!mapping) throw new Error(`Article source does not map to its concept: ${draft.conceptId} / ${questionId}`);
    return mapping;
  }) : related;
  return {
    id: `article:${draft.conceptId}`, version: draft.revisedVersion ?? draft.version ?? '2026.11.20.1', conceptId: draft.conceptId, subject: concept.subject,
    explanation: [{ type: 'text', text: draft.explanation }],
    workedExample: [{ type: 'text', text: draft.workedExample }],
    commonMistake: [{ type: 'text', text: draft.commonMistake }],
    questionIds: references.map((entry) => entry.questionId),
    cardIds: cards.filter((card) => card.conceptIds.includes(draft.conceptId)).map((card) => card.id),
    ...(draft.labPath ? { labPath: draft.labPath } : {}),
    sources: references.map((entry) => entry.source), authorship: 'ai-assisted', reviewStatus: 'needs-review',
  };
});
const pack = {
  // 2026.11.30.2: the 2026-11-30 article and mapping reviews changed 16 articles, 8 cards and the mappings; clients reject a changed pack under an old version.
  id: 'bitatlas-learning', schemaVersion: 1, version: '2026.11.30.2',
  createdAt: '2026-11-30T12:30:00.000Z', sha256: '0'.repeat(64), concepts, mappings, cards, articles,
};
pack.sha256 = computeLearningPackHash(pack);
parseLearningPack(pack);
const json = `${JSON.stringify(pack)}\n`;
const destination = path.join(publicDir, 'learning.json');
if (process.argv.includes('--check')) {
  if (await readFile(destination, 'utf8') !== json) throw new Error('Learning pack differs from deterministic source build');
} else { await writeFile(destination, json); }
const member = buildMemberDraft(pack, questions);
const memberDir = path.join(root, 'output', 'content-2026-11-30');
const memberFile = path.join(memberDir, 'learning.json');
const memberJson = `${JSON.stringify(member)}\n`;
if (process.argv.includes('--check')) {
  try {
    if (await readFile(memberFile, 'utf8') !== memberJson) throw new Error('Member draft differs from deterministic source build');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
} else {
  await mkdir(memberDir, { recursive: true });
  await writeFile(memberFile, memberJson);
}
const coverage = concepts.filter((item) => item.level === 'concept').map((concept) => ({
  ...concept,
  questions: member.mappings.filter((mapping) => mapping.conceptIds.includes(concept.id)).map((mapping) => mapping.questionId),
  cards: cards.filter((card) => card.conceptIds.includes(concept.id)).map((card) => card.id),
}));
await mkdir(path.join(root, 'docs', 'learning'), { recursive: true });
const coverageFile = path.join(root, 'docs', 'learning', 'coverage.json');
const report = JSON.stringify({
  scope: 'local-member-draft', version: member.version, sha256: member.sha256,
  publicStatic: { version: pack.version, sha256: pack.sha256, articleCount: articles.length },
  memberBaseline: { version: '2026.11.26.1', articleCount: 47 },
  questionCount: mappings.length, cardCount: cards.length, articleCount: member.articles.length,
  articleConceptIds: member.articles.map((article) => article.conceptId), humanReviewedArticles: 0,
  mappedCoverage: 1, humanReviewedMappings: 0, humanReviewedCards: 0, reviewStatus: 'needs-review', concepts: coverage,
}, null, 2);
if (process.argv.includes('--check')) {
  if (await readFile(coverageFile, 'utf8') !== report) throw new Error('Draft coverage differs from source');
} else { await writeFile(coverageFile, report); }
console.log(`Static v1: ${articles.length} articles. Local member v2: ${member.articles.length} articles, ${member.questionSupplements.length} supplements/errata, sha256 ${member.sha256}`);
