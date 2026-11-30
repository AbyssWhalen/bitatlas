import { articleDrafts as first } from './drafts/articles-draft-2026-11-25.mjs';
import { articleDrafts as second } from './drafts/articles-draft-2026-11-25-b.mjs';
import { questionSupplementDrafts2024 } from './drafts/supplements-2024-draft-2026-11-25.mjs';
import { questionSupplementDrafts2025 } from './drafts/supplements-2025-draft-2026-11-26.mjs';
import { dataStructures } from './drafts/articles-2026-11-30-ds.mjs';
import { systems } from './drafts/articles-2026-11-30-systems.mjs';
import { networks } from './drafts/articles-2026-11-30-network.mjs';
import { ocrNotes, sourceNotes } from './drafts/errata-2026-11-30.mjs';

const priorVersion = '2026.11.25.5';
export const previousArticles = [...first.filter((draft) => draft.labPath), ...second]
  .map((draft) => ({ ...draft, version: draft.revisedVersion ?? priorVersion }));
export const previousSupplements = [...questionSupplementDrafts2024, ...questionSupplementDrafts2025]
  .map(({ doubts, ...entry }) => { void doubts; return entry; });
export const previousErratum = { questionId: 'cn408-2023-q40', questionContentVersion: '2023.0-draft.2',
  version: '2026.11.25.1', originalExcerpt: '二者相差了 64 位', roles: ['answer'],
  text: 'IPv6 地址长 128 位，IPv4 地址长 32 位，相差 96 位。完整理论地址空间的大小之比为 2¹²⁸ / 2³² = 2⁹⁶。答案 D。' };

// 2026.11.30.5 is live; .2, .4 and .6 are taken by the rollback packs of .1, .3 and .5. The next change must use .7.
export const memberDraftVersion = '2026.11.30.5';
export const memberCreatedAt = '2026-11-30T12:30:00.000Z';
export const memberArticles = [dataStructures, systems, networks].flatMap((batch, index) => batch.map(
  ([conceptId, references, explanation, workedExample, commonMistake]) => ({ conceptId, version: `2026.11.30.${index + 1}`,
    explanation, workedExample, commonMistake, sourceQuestionIds: references.split(' ').map((key) => `cn408-${key}`) })));
const lockedVersions = { 2013: '2013.0-draft.2', 2016: '2016.0-draft.2', 2017: '2017.0-draft.2', 2019: '2019.0-draft.2',
  2020: '2020.0-draft.2', 2021: '2021.0-draft.2', 2022: '2022.0-draft.2', 2023: '2023.0-draft.2',
  2024: '2024.0-draft.2', 2025: '2025.0-draft.2' };
export const memberErrata = [...sourceNotes, ...ocrNotes].map(([key, originalExcerpt, text]) => ({
  questionId: `cn408-${key}`, questionContentVersion: lockedVersions[key.slice(0, 4)], version: '2026.11.30.1',
  originalExcerpt, text, roles: ['answer', 'question'],
}));
