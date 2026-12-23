'use client';

import { Result } from '@/games/timeline/components/Result';
import type { TimelineDictionary } from '@/games/timeline/i18n/ru';
import type {
  Config,
  DatasetEvent,
  Plan,
  State,
} from '@/games/timeline/logic/types';
import { useGameT } from '@/shared/i18n/GameI18nProvider';
import { VictoryScreen } from '@/shared/game-kit/VictoryScreen';
import type { ScoreTeam } from '@/shared/game-kit/types';

/**
 * Финал партии, §1.3–§1.4 UI и клиента: последний разбор остаётся на экране,
 * победители объявляются встроенно, действия реванша и программы явные.
 * Глобальные Enter и → финал не сбрасывают.
 */

export interface FinalProps {
  match: State;
  config: Config;
  plan: Plan;
  events: ReadonlyMap<string, DatasetEvent>;
  visuals: boolean;
  onRematch: () => void;
  onChangeProgram: () => void;
}

export function Final({
  match,
  config,
  plan,
  events,
  visuals,
  onRematch,
  onChangeProgram,
}: FinalProps) {
  const t = useGameT<TimelineDictionary>();
  const question = plan.blocks[match.blockIndex]?.questions[match.questionIndex] ?? null;

  const allTeams: ScoreTeam[] = match.teams.map((team, index) => ({
    id: String(index),
    name: config.names[index] ?? '',
    score: team.score,
    colorIndex: index,
  }));
  const activeTeams = allTeams.filter(
    (_, index) =>
      config.limit === null || (match.teams[index]?.errors ?? 0) < config.limit,
  );

  return (
    <section className="flex flex-col gap-4">
      {match.lastResult ? (
        <Result
          result={match.lastResult}
          question={question}
          events={events}
          author={config.names[match.lastResult.teamIndex] ?? ''}
          nextTeam={null}
        />
      ) : null}
      {match.finishedReason === 'last-team' ? (
        <p className="text-sm font-semibold text-fg-muted">{t.final.lastTeam}</p>
      ) : null}
      <VictoryScreen
        embedded
        confetti={visuals}
        ranking={activeTeams.length > 0 ? activeTeams : allTeams}
        onPlayAgain={onRematch}
        onExit={onChangeProgram}
        playAgainLabel={t.final.rematch}
        exitLabel={t.final.changeProgram}
      />
    </section>
  );
}
