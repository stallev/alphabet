'use client';

import { useEffect, useState } from 'react';

import type { TimelineStore } from './store';

/**
 * Сигналы результата, §1.3 UI и сценарии: звук через Web Audio и визуальный
 * эффект. Одна ревизия даёт не больше одного сигнала, при смене вопроса или
 * выключении эффектов прежний сигнал снимается. Отказ Web Audio не влияет
 * на переходы: звук просто не воспроизводится.
 */

export type SoundKind = 'correct' | 'wrong' | 'timeout';

export const FEEDBACK_DURATION_MS = 2000;

let audioContext: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!audioContext) {
      const Constructor =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!Constructor) return null;
      audioContext = new Constructor();
    }
    if (audioContext.state === 'suspended') void audioContext.resume();
    return audioContext;
  } catch {
    return null;
  }
}

function tone(
  context: AudioContext,
  frequency: number,
  startAt: number,
  duration: number,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(0.08, startAt + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);
  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
}

const NOTES: Record<SoundKind, readonly number[]> = {
  correct: [523.25, 659.25, 783.99],
  wrong: [392, 329.63, 261.63],
  timeout: [440, 349.23, 261.63],
};

/** Восходящий сигнал за верный ответ, нисходящий за ошибку или тайм-аут. */
export function playFeedbackSound(kind: SoundKind): void {
  const context = getAudioContext();
  if (!context) return;
  try {
    const start = context.currentTime;
    NOTES[kind].forEach((frequency, index) => {
      tone(context, frequency, start + index * 0.12, 0.18);
    });
  } catch {
    // Без Web Audio игра продолжается без звука.
  }
}

/** Последний сигнал партии для визуального слоя; сам звук играет здесь же. */
export function useFeedback(store: TimelineStore): SoundKind | null {
  const [feedback, setFeedback] = useState<SoundKind | null>(null);

  useEffect(() => {
    let previous = store.getState().match;
    let questionKey = previous
      ? `${previous.blockIndex}:${previous.questionIndex}`
      : '';

    const unsubscribe = store.subscribe((state) => {
      const match = state.match;
      if (!match) {
        previous = null;
        questionKey = '';
        setFeedback(null);
        return;
      }
      const key = `${match.blockIndex}:${match.questionIndex}`;
      if (key !== questionKey) {
        questionKey = key;
        setFeedback(null);
      }
      if (!state.effects.visuals && !state.effects.sound) setFeedback(null);

      const prev = previous;
      previous = match;
      // Тик меняет только остаток: сигнала нет.
      if (prev !== null && match.revision === prev.revision) return;

      let kind: SoundKind | null = null;
      if (match.lastResult && match.lastResult !== prev?.lastResult) {
        kind =
          match.lastResult.reason === 'correct'
            ? 'correct'
            : match.lastResult.reason === 'timeout'
              ? 'timeout'
              : 'wrong';
      } else if (match.repairStage === 2 && prev?.repairStage === 1) {
        kind = 'correct';
      }
      if (!kind) return;
      if (state.effects.sound) playFeedbackSound(kind);
      if (state.effects.visuals) setFeedback(kind);
    });
    return unsubscribe;
  }, [store]);

  useEffect(() => {
    if (!feedback) return;
    const timer = setTimeout(() => setFeedback(null), FEEDBACK_DURATION_MS);
    return () => clearTimeout(timer);
  }, [feedback]);

  return feedback;
}
