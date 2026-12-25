import type { LocalizedText } from "@/shared/game-kit/manifest";

export interface RuleSection {
  id: string;
  title: LocalizedText;
  lead?: LocalizedText;
  items: LocalizedText[];
}

export interface GameRules {
  intro: LocalizedText;
  sections: RuleSection[];
}

export const timelineRules: GameRules = {
  intro: {
    ru: "«Таймлайн» — командная игра о хронологии библейских событий. Ведущий показывает поле на общем экране, а команды по очереди решают, как правильно расположить события во времени.",
    en: "Timeline is a team game about the chronology of Bible events. The host shows the board on a shared screen, and teams take turns deciding how events should be placed in time.",
  },
  sections: [
    {
      id: "goal",
      title: { ru: "Цель игры", en: "Goal" },
      items: [
        {
          ru: "Набрать больше очков, чем соперники, к концу программы раундов.",
          en: "Score more points than the other teams by the end of the round program.",
        },
        {
          ru: "Очки начисляются за каждый правильный ответ сразу после проверки.",
          en: "Points are awarded for every correct answer right after it is checked.",
        },
      ],
    },
    {
      id: "setup",
      title: { ru: "Подготовка", en: "Setup" },
      items: [
        {
          ru: "Играют от 2 до 5 команд. Ведущий задаёт названия команд перед стартом.",
          en: "Two to five teams play. The host sets team names before the start.",
        },
        {
          ru: "Ведущий собирает программу из одного или нескольких блоков. В каждом блоке один режим и своё количество вопросов на все команды вместе.",
          en: "The host builds a program from one or more blocks. Each block has one mode and its own number of questions for all teams together.",
        },
        {
          ru: "Блоки идут в выбранном порядке. При переходе к следующему блоку команды, очки, ошибки и очередь хода сохраняются.",
          en: "Blocks run in the selected order. When the game moves to the next block, teams, scores, mistakes and turn order stay the same.",
        },
      ],
    },
    {
      id: "turn",
      title: { ru: "Как проходит ход", en: "How a turn works" },
      lead: {
        ru: "Ход принадлежит одной команде. Внутри хода может быть несколько вопросов подряд.",
        en: "A turn belongs to one team. A turn can include several questions in a row.",
      },
      items: [
        {
          ru: "Команда отвечает на вопрос текущего режима. Ведущий фиксирует выбор команды на экране.",
          en: "The team answers a question in the current mode. The host confirms the team's choice on screen.",
        },
        {
          ru: "Если ответ верный, команда получает очки. После этого ведущий выбирает: продолжить серию этой же командой или передать ход следующей.",
          en: "If the answer is correct, the team gets points. Then the host chooses whether the same team continues the streak or passes the turn to the next team.",
        },
        {
          ru: "Если ответ неверный, ход заканчивается, а команда получает ошибку. Заработанные в этом ходу очки остаются у команды.",
          en: "If the answer is wrong, the turn ends and the team gets a mistake. Points already earned in that turn stay with the team.",
        },
        {
          ru: "После ошибки кнопка на экране показывает, какая команда ходит следующей.",
          en: "After a mistake, the on-screen button shows which team goes next.",
        },
      ],
    },
    {
      id: "modes",
      title: { ru: "Режимы", en: "Modes" },
      items: [
        {
          ru: "Раньше или позже: из двух событий нужно выбрать то, которое произошло раньше. Верные ответы подряд образуют серию: +5, +10, +15, +20, +30 очков.",
          en: "Earlier or later: choose which of two events happened earlier. Correct answers in a row form a streak: +5, +10, +15, +20, +30 points.",
        },
        {
          ru: "Общая история: нужно вставить новое событие в правильное место растущей линии. Очки зависят от длины линии: +5, +10, +15 или +20.",
          en: "Shared story: place a new event into the correct spot in a growing line. Points depend on the line length: +5, +10, +15 or +20.",
        },
        {
          ru: "Восстанови историю: нужно расставить четыре карточки в правильном порядке. За полностью верный порядок команда получает +30 очков.",
          en: "Restore the story: arrange four cards in the correct order. A fully correct order gives +30 points.",
        },
        {
          ru: "Нарушена хронология: в линии из четырёх карточек одна стоит не на своём месте. Сначала команда выбирает лишнюю карточку (+10 за верное обнаружение), затем ставит её на правильную позицию (+10). Это один двухэтапный вопрос.",
          en: "Broken chronology: one card in a four-card line is in the wrong place. First the team picks the wrong card (+10 for finding it), then places it in the correct position (+10). This is one two-step question.",
        },
        {
          ru: "Найди своё место (дополнительный режим): нужно вставить событие в линию из четырёх карточек. Верный ответ даёт +10 очков.",
          en: "Find its place (extra mode): place an event into a four-card line. A correct answer gives +10 points.",
        },
      ],
    },
    {
      id: "speed",
      title: { ru: "Бонус за скорость", en: "Speed bonus" },
      items: [
        {
          ru: "По умолчанию бонус за скорость включён в режимах «Раньше или позже», «Общая история» и «Найди своё место». В режимах «Восстанови историю» и «Нарушена хронология» он выключен.",
          en: "By default the speed bonus is on for Earlier or later, Shared story and Find its place. It is off for Restore the story and Broken chronology.",
        },
        {
          ru: "Максимум за скорость — +3 очка к вопросу. В серии каждый ответ считается отдельным вопросом.",
          en: "The maximum speed bonus is +3 points per question. In a streak, each answer counts as a separate question.",
        },
        {
          ru: "В двухэтапном вопросе «Нарушена хронология» один бонус рассчитывается по суммарному времени обоих этапов.",
          en: "In the two-step Broken chronology question, one bonus is calculated from the total time of both steps.",
        },
        {
          ru: "Ведущий может отдельно включить или выключить бонус скорости для каждого блока.",
          en: "The host can turn the speed bonus on or off separately for each block.",
        },
      ],
    },
    {
      id: "mistakes",
      title: { ru: "Ошибки и выбывание", en: "Mistakes and elimination" },
      items: [
        {
          ru: "Ошибка завершает ход и увеличивает счётчик ошибок команды. Очки, которые команда уже заработала, не сгорают.",
          en: "A mistake ends the turn and increases the team's mistake counter. Points the team has already earned are not lost.",
        },
        {
          ru: "Если достигнут предел ошибок, команда выбывает. Если остаётся одна команда, она побеждает досрочно.",
          en: "When the mistake limit is reached, the team is eliminated. If only one team remains, it wins immediately.",
        },
        {
          ru: "Режим «Без выбывания» позволяет пройти всю программу даже при большом числе ошибок.",
          en: "The \"No elimination\" mode lets teams finish the whole program even with many mistakes.",
        },
      ],
    },
    {
      id: "finish",
      title: { ru: "Победитель", en: "Winner" },
      items: [
        {
          ru: "После завершения программы побеждает команда с наибольшим счётом среди оставшихся.",
          en: "After the program ends, the team with the highest score among the remaining teams wins.",
        },
        {
          ru: "Если у лидеров одинаковый результат, объявляется ничья.",
          en: "If the leaders have the same score, the result is a tie.",
        },
      ],
    },
  ],
};
