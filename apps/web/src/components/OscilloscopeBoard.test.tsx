import '@testing-library/jest-dom/vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConceptStateRow, SubjectStateCounts } from '../app/concept-register';
import { resetConceptLighting } from './concept-lighting';
import { OscilloscopeBandAnalyzer, OscilloscopeHud } from './OscilloscopeBoard';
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
  { subject: 'computer-organization', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
  { subject: 'operating-systems', unstarted: 0, practicing: 0, consolidating: 0, stable: 0 },
  { subject: 'computer-networks', unstarted: 0, practicing: 0, consolidating: 0, stable: 1 },
];

afterEach(() => {
  cleanup();
  resetConceptLighting();
  resetSoundStateForTest();
  window.localStorage.removeItem(SOUND_STORAGE_KEY);
});

describe('OscilloscopeBoard', () => {
  it('renders HUD waveform, toggles trace mode & sound, and dispatches Space on trigger click', () => {
    const onSpace = vi.fn();
    window.addEventListener('keydown', onSpace);
    try {
      render(
        <MemoryRouter>
          <OscilloscopeHud
            dateLabel="2026.12.01"
            weekdayZh="周二"
            weekdayEn="TUESDAY"
            giantNumber="04"
            doneCount={3}
            totalCount={7}
            remainingTotal={4}
            questionTotal={5}
            cardTotal={2}
            todayConceptCount={4}
            allCompleted={false}
            loading={false}
            hasConcepts
            weeklyStudyDays={5}
          />
        </MemoryRouter>,
      );

      expect(screen.getByRole('heading', { name: '琥珀示波台' })).toBeVisible();
      expect(screen.getByLabelText('今日剩余 4 项')).toHaveTextContent('04');
      expect(screen.getByRole('img', { name: /今日进度示波波形：已完成 3 \/ 7 项（43%）/ })).toBeInTheDocument();

      const modeBtn = screen.getByRole('button', { name: /切换示波波形模式/ });
      expect(modeBtn).toHaveTextContent('MODE · 方波 PULSE');
      fireEvent.click(modeBtn);
      expect(modeBtn).toHaveTextContent('MODE · 采样 SAMPLE');

      const soundBtn = screen.getByRole('button', { name: '开启示波合成音' });
      expect(soundBtn).toHaveAttribute('aria-pressed', 'false');
      fireEvent.click(soundBtn);
      expect(screen.getByRole('button', { name: '关闭示波合成音' })).toHaveAttribute('aria-pressed', 'true');

      const trigBtn = screen.getByRole('button', { name: /发射触发脉冲并推进今日下一项/ });
      trigBtn.focus();
      fireEvent.click(trigBtn);
      expect(onSpace).toHaveBeenCalledTimes(1);
      expect(onSpace.mock.calls[0]?.[0]).toMatchObject({ key: ' ', code: 'Space' });
    } finally {
      window.removeEventListener('keydown', onSpace);
    }
  });

  it('rotates subject bands via rotary knob click and arrow keys and updates the probe readout', () => {
    render(
      <MemoryRouter>
        <OscilloscopeBandAnalyzer
          concepts={sampleConcepts}
          subjects={sampleSubjects}
          todayConceptIds={['ds.linear.stack']}
        />
      </MemoryRouter>,
    );

    const aside = screen.getByRole('complementary', { name: /四科波段旋钮/ });
    expect(aside).toHaveTextContent('栈与队列应用');
    expect(aside.querySelector('.osc-knob-needle')).toHaveStyle({ transform: 'rotate(-54deg)' });

    const knob = within(aside).getByRole('button', { name: /旋转波段旋钮切换科目/ });
    fireEvent.click(knob);
    expect(aside).toHaveTextContent('CSMA/CD 与 CSMA/CA');
    expect(aside.querySelector('.osc-knob-needle')).toHaveStyle({ transform: 'rotate(54deg)' });
    expect(within(aside).getByRole('link', { name: '查看概念详情 →' })).toHaveAttribute(
      'href',
      '/knowledge?subject=computer-networks&node=cn.mac.csma',
    );

    fireEvent.keyDown(knob, { key: 'ArrowLeft' });
    expect(aside).toHaveTextContent('栈与队列应用');
    expect(aside.querySelector('.osc-knob-needle')).toHaveStyle({ transform: 'rotate(-54deg)' });
  });
});
