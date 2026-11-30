import { readFileSync } from 'node:fs';
import { computeLearningPackHash, parseLearningPack, supplementBlockers } from '@408os/content-schema';
import { memberArticles, memberCreatedAt, memberDraftVersion, memberErrata, previousArticles, previousErratum, previousSupplements } from '../../../content/learning/member-draft.mjs';

// published/member.json is a copy of the member pack currently in production. Reviewed edits are checked against it,
// so every changed card, article or supplement must carry a higher item version. Replace it after each publish.
const publishedFile = new URL('../../../content/learning/published/member.json', import.meta.url);
const publishedVersion = '2026.11.30.3';
const publishedSha256 = 'b3ddae5bac677d3a1b82030193d99290f19e782bbd753a6d1bc625bd9752e6a0';
const versionAbove = (next, old) => next.localeCompare(old, 'en', { numeric: true }) > 0;

const digest = (pack) => parseLearningPack({ ...pack, sha256: computeLearningPackHash(pack) });
const sortById = (entries) => entries.sort((left, right) => left.id.localeCompare(right.id));
const byConcept = (entries) => entries.sort((left, right) => left.conceptId.localeCompare(right.conceptId));

export function buildMemberDraft(publicPack, questions) {
  const byQuestion = new Map(questions.map((question) => [question.id, question]));
  const articleFrom = (draft, mappings) => {
    const references = draft.sourceQuestionIds.map((id) => {
      const mapping = mappings.find((entry) => entry.questionId === id && entry.conceptIds.includes(draft.conceptId));
      if (!mapping) throw new Error(`Unmapped article reference: ${draft.conceptId} / ${id}`);
      return mapping.source;
    });
    return { id: `article:${draft.conceptId}`, conceptId: draft.conceptId, version: draft.version,
      subject: publicPack.concepts.find((entry) => entry.id === draft.conceptId)?.subject,
      explanation: [{ type: 'text', text: draft.explanation }], workedExample: [{ type: 'text', text: draft.workedExample }],
      commonMistake: [{ type: 'text', text: draft.commonMistake }], questionIds: draft.sourceQuestionIds,
      cardIds: publicPack.cards.filter((card) => card.conceptIds.includes(draft.conceptId)).map((card) => card.id),
      ...(draft.labPath ? { labPath: draft.labPath } : {}), sources: references, authorship: 'ai-assisted', reviewStatus: 'needs-review' };
  };
  const erratumFrom = (draft) => {
    const question = byQuestion.get(draft.questionId);
    if (question?.contentVersion !== draft.questionContentVersion) throw new Error(`Changed question: ${draft.questionId}`);
    return { id: `erratum:${question.id}`, version: draft.version, questionId: question.id, questionContentVersion: draft.questionContentVersion,
      kind: 'erratum', sectionId: `q${question.number}-analysis`, originalExcerpt: draft.originalExcerpt, body: [{ type: 'text', text: draft.text }],
      sources: draft.roles.map((role) => { const { sha256, pages, locator } = question.source[role];
        return { role, questionId: question.id, questionContentVersion: draft.questionContentVersion, documentSha256: sha256, pages, locator }; }),
      authorship: 'ai-assisted', reviewStatus: 'needs-review' };
  };
  const published = parseLearningPack(JSON.parse(readFileSync(publishedFile, 'utf8')));
  if (published.sha256 !== publishedSha256 || published.version !== publishedVersion) throw new Error('published/member.json differs from the recorded production pack');
  const previous = new Map(publicPack.articles.map((article) => [article.conceptId, article]));
  for (const draft of previousArticles) previous.set(draft.conceptId, articleFrom(draft, publicPack.mappings));
  const mappings = publicPack.mappings.map((entry) => entry.questionId === 'cn408-2012-q33'
    ? { ...entry, conceptIds: [...entry.conceptIds, 'cn.link.ppp'] } : entry);
  const articles = byConcept([...previous.values(), ...memberArticles.map((draft) => articleFrom(draft, mappings))]);
  const pack = digest({ ...publicPack, schemaVersion: 2, mappings, version: memberDraftVersion, createdAt: memberCreatedAt, articles,
    questionSupplements: sortById([...previousSupplements, erratumFrom(previousErratum), ...memberErrata.map(erratumFrom)]) });
  if (pack.concepts.some((entry) => entry.level === 'concept' && !articles.some((article) => article.conceptId === entry.id))) throw new Error('Missing leaf article');
  const blockers = supplementBlockers(pack, byQuestion, published);
  const priorCards = new Map(published.cards.map((card) => [card.id, card]));
  for (const card of pack.cards) {
    const old = priorCards.get(card.id);
    if (old && JSON.stringify(old) !== JSON.stringify(card) && !versionAbove(card.version, old.version)) blockers.push(`${card.id} 修改须提升卡片版本`);
  }
  const priorArticles = new Map(published.articles.map((article) => [article.id, article]));
  for (const article of pack.articles) {
    const old = priorArticles.get(article.id);
    if (old && JSON.stringify(old) !== JSON.stringify(article) && !versionAbove(article.version, old.version)) blockers.push(`${article.id} 修改须提升讲解版本`);
  }
  if (blockers.length) throw new Error(blockers.join('\n'));
  if (memberDraftVersion === published.version && pack.sha256 !== published.sha256) throw new Error('Member pack changed; raise memberDraftVersion');
  return pack;
}
