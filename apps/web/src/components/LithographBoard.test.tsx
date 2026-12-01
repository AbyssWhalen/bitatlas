import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { resetConceptLighting } from './concept-lighting';
import { LithographBoard } from './LithographBoard';
import { resetSoundStateForTest, SOUND_STORAGE_KEY } from './ui-sound';

const sampleConcepts: ConceptStateRow[] = [
  {
    conceptId: 'ds.linear.stack',
    name: '栈与队列应用',
    subject: 'data-structures',
    state: 'consolidating',
    questionCount: 8,
    attemptedQuestions: 5,
    cardCount: 2,
    dueCards: 1,
    labIds: [],
    lastActivityAt: '2026-12-01T08:00:00+08:00',
  },
  {
    conceptId: 'co.memory.tlb',
    name: '虚拟地址、页表与 TLB',
    subject: 'computer-organization',
    state: 'practicing',
    questionCount: 12,
    attemptedQuestions: 4,
    cardCount: 3,
    dueCards: 2,
    labIds: [],
    lastActivityAt: '2026-12-01T08:30:00+08:00',
  },
  {
    conceptId: 'cn.mac.csma',
    name: 'CSMA/CD 与 CSMA/CA',
    subject: 'computer-networks',
    state: 'stable',
    questionCount: 10,
    attemptedQuestions: 9,
    cardCount: 3,
    dueCards: 0,
    labIds: [],
    lastActivityAt: '2026-12-01T09:00:00+08:00',
  },
];

const sampleSubjects: SubjectStateCounts[] = [
  { subject: 'data-structures', unstarted: 0, practicing: 0, consolidating: 1, stable: 0 },
  { subject: 'computer-organization', unstarted: 0, practicing: 1, consolidating: 0, stable: 0 },
  { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
  { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 1 },
];

afterEach(() => {
  cleanup();
  resetConceptLighting();
  resetSoundStateForTest();
  window.localStorage.removeItem(SOUND_STORAGE_KEY);
});

describe('LithographBoard', () => {
  it('renders PC//NN coordinate, clickable circular wafer dies with copper reticle, and toggles mask/sound', () => {
    render(
      <MemoryRouter>
        <LithographBoard
          dateLabel="2026.12.01"
          weekdayZh="周二"
          weekdayEn="TUESDAY"
          giantNumber="04"
          doneCount={3}
          totalCount={7}
          remainingTotal={4}
          questionTotal={5}
          cardTotal={2}
          todayConceptCount={1}
          allCompleted={false}
          loading={false}
          hasConcepts
          weeklyStudyDays={5}
          concepts={sampleConcepts}
          subjects={sampleSubjects}
          todayConceptIds={['co.memory.tlb']}
        />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { name: '深紫外晶圆' })).toBeVisible();
    expect(screen.getByLabelText('今日剩余 4 项')).toHaveTextContent('PC//04');

    const wafer = screen.getByRole('complementary', { name: /硅晶圆概念版图/ });
    const tlbDie = within(wafer).getByRole('button', { name: /虚拟地址、页表与 TLB.*今日任务涉及/ });
    expect(tlbDie).toHaveAttribute('aria-pressed', 'true');
    expect(tlbDie).toHaveClass('litho-die', 'is-today', 'is-selected');
    expect(wafer.querySelector('.litho-reticle-overlay')).toBeInTheDocument();
    expect(wafer.querySelector('.litho-copper-trace')).toBeInTheDocument();

    // Clicking another die moves the copper reticle and updates the telemetry HUD link.
    const cnDie = within(wafer).getByRole('button', { name: /CSMA\/CD 与 CSMA\/CA/ });
    fireEvent.click(cnDie);
    expect(cnDie).toHaveAttribute('aria-pressed', 'true');
    expect(tlbDie).toHaveAttribute('aria-pressed', 'false');
    expect(within(wafer).getByRole('link', { name: '查看晶粒详情 ↗' })).toHaveAttribute(
      'href',
      '/knowledge?subject=computer-networks&node=cn.mac.csma',
    );

    // Arrow key navigation steers the wafer reticle to an adjacent die and moves keyboard focus.
    cnDie.focus();
    fireEvent.keyDown(cnDie, { key: 'ArrowUp' });
    expect(tlbDie).toHaveAttribute('aria-pressed', 'true');
    expect(tlbDie).toHaveFocus();

    // Quadrant cell focuses its subject and dims unrelated dies.
    const dsQuad = screen.getByRole('button', { name: /Q1 数据结构/ });
    fireEvent.click(dsQuad);
    expect(dsQuad).toHaveAttribute('aria-pressed', 'true');
    expect(cnDie).toHaveClass('is-dimmed');

    // Today mask and crystal sound buttons toggle cleanly.
    const maskBtn = screen.getByRole('button', { name: /仅高亮今日涉及的 1 个概念晶粒/ });
    expect(maskBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(maskBtn);
    expect(maskBtn).toHaveAttribute('aria-pressed', 'true');

    const soundBtn = screen.getByRole('button', { name: '开启晶振谐振音' });
    expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(soundBtn);
    expect(screen.getByRole('button', { name: '关闭晶振谐振音' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('renders 6 pipeline stages (IF–CMT), supports arrow-key focus, and dispatches Space on step/stage click', () => {
    const onSpace = vi.fn();
    window.addEventListener('keydown', onSpace);
    try {
      render(
        <MemoryRouter>
          <LithographBoard
            dateLabel="2026.12.01"
            weekdayZh="周二"
            weekdayEn="TUESDAY"
            giantNumber="03"
            doneCount={3}
            totalCount={6}
            remainingTotal={3}
            questionTotal={4}
            cardTotal={2}
            todayConceptCount={2}
            allCompleted={false}
            loading={false}
            hasConcepts
            weeklyStudyDays={4}
            concepts={sampleConcepts}
            subjects={sampleSubjects}
            todayConceptIds={['ds.linear.stack']}
          />
        </MemoryRouter>,
      );

      const pipeline = screen.getByRole('list', { name: '六级指令流水线进度轨道' });
      const stageButtons = within(pipeline).getAllByRole('button');
      expect(stageButtons).toHaveLength(6);

      // 3/6 done -> IF, ID, EX committed; MEM is active PC stage.
      expect(stageButtons[0]).toHaveClass('is-done');
      expect(stageButtons[1]).toHaveClass('is-done');
      expect(stageButtons[2]).toHaveClass('is-done');
      expect(stageButtons[3]).toHaveClass('is-pc');
      expect(stageButtons[3]).toHaveAttribute('aria-current', 'step');
      expect(stageButtons[3]).toHaveTextContent('MEM');

      // Keyboard navigation moves focus across pipeline stages.
      stageButtons[3]!.focus();
      fireEvent.keyDown(stageButtons[3]!, { key: 'ArrowRight' });
      expect(stageButtons[4]).toHaveFocus();
      fireEvent.keyDown(stageButtons[4]!, { key: 'ArrowLeft' });
      expect(stageButtons[3]).toHaveFocus();

      onSpace.mockClear();

      // Clicking the active stage button dispatches Space advance.
      fireEvent.click(stageButtons[3]!);
      expect(onSpace).toHaveBeenCalledTimes(1);
      expect(onSpace.mock.calls[0]?.[0]).toMatchObject({ key: ' ', code: 'Space' });

      // Clicking the STEP PC button also dispatches Space advance.
      const stepBtn = screen.getByRole('button', { name: /步进指令流水线并推进今日下一项/ });
      stepBtn.focus();
      fireEvent.click(stepBtn);
      expect(onSpace).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('keydown', onSpace);
    }
  });

  it('marks all 6 stages committed and disables advance controls when all tasks are completed', () => {
    render(
      <MemoryRouter>
        <LithographBoard
          dateLabel="2026.12.01"
          weekdayZh="周二"
          weekdayEn="TUESDAY"
          giantNumber="00"
          doneCount={6}
          totalCount={6}
          remainingTotal={0}
          questionTotal={4}
          cardTotal={2}
          todayConceptCount={2}
          allCompleted
          loading={false}
          hasConcepts={false}
          weeklyStudyDays={6}
          concepts={[]}
          subjects={[]}
          todayConceptIds={[]}
        />
      </MemoryRouter>,
    );

    expect(screen.getByLabelText('今日剩余 0 项')).toHaveTextContent('PC//00');
    const stepBtn = screen.getByRole('button', { name: '今日流水线已全部提交完成' });
    expect(stepBtn).toBeDisabled();
    const stages = within(screen.getByRole('list', { name: '六级指令流水线进度轨道' })).getAllByRole('button');
    expect(stages).toHaveLength(6);
    for (const stage of stages) {
      expect(stage).toHaveClass('is-done');
      expect(stage).toBeDisabled();
    }
  });
});
