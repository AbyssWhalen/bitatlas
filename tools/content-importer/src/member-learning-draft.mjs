import { computeLearningPackHash, parseLearningPack, supplementBlockers } from '@408os/content-schema';
import { memberArticles, memberDraftVersion, memberErrata, previousArticles, previousErratum, previousSupplements } from '../../../content/learning/member-draft.mjs';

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
  const previous = new Map(publicPack.articles.map((article) => [article.conceptId, article]));
  for (const draft of previousArticles) previous.set(draft.conceptId, articleFrom(draft, publicPack.mappings));
  const baseline = digest({ ...publicPack, schemaVersion: 2, version: '2026.11.26.1', createdAt: '2026-11-25T16:30:11.519Z',
    articles: byConcept([...previous.values()]), questionSupplements: sortById([...previousSupplements, erratumFrom(previousErratum)]) });
  if (baseline.sha256 !== '3d9b4080fcaeb60bffc3d2ba49fdc5bbb6323f74476233db74fb34975a55dec1') throw new Error('Member baseline differs from the November 26 receipt');
  const mappings = baseline.mappings.map((entry) => entry.questionId === 'cn408-2012-q33'
    ? { ...entry, conceptIds: [...entry.conceptIds, 'cn.link.ppp'] } : entry);
  const articles = byConcept([...baseline.articles, ...memberArticles.map((draft) => articleFrom(draft, mappings))]);
  const pack = digest({ ...baseline, mappings, version: memberDraftVersion, createdAt: '2026-11-30T00:00:00.000Z', articles,
    questionSupplements: sortById([...baseline.questionSupplements, ...memberErrata.map(erratumFrom)]) });
  if (pack.concepts.some((entry) => entry.level === 'concept' && !articles.some((article) => article.conceptId === entry.id))) throw new Error('Missing leaf article');
  const blockers = supplementBlockers(pack, byQuestion, baseline);
  if (blockers.length) throw new Error(blockers.join('\n'));
  return pack;
}
