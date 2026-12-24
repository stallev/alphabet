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

export const alphabetRules: GameRules = {
  intro: {
    ru: "«Алфавит» — командная игра на большом экране. Команды по очереди открывают пары букв, а после совпадения могут отвечать на библейский вопрос и заработать дополнительные очки.",
    en: "Alphabet is a team game for a shared screen. Teams take turns opening letter pairs, and after a match they can answer a Bible question to earn extra points.",
  },
  sections: [
    {
      id: "goal",
      title: { ru: "Цель игры", en: "Goal" },
      items: [
        {
          ru: "Набрать больше очков, чем другие команды, к моменту, когда все пары букв открыты.",
          en: "Score more points than the other teams by the time all letter pairs are revealed.",
        },
        {
          ru: "Очки дают совпавшие пары и правильные ответы на вопросы.",
          en: "Points come from matched pairs and correct answers to questions.",
        },
      ],
    },
    {
      id: "setup",
      title: { ru: "Подготовка", en: "Setup" },
      items: [
        {
          ru: "Выберите число команд: от 2 до 5. Можно оставить названия по умолчанию или ввести свои.",
          en: "Choose the number of teams: from 2 to 5. You can keep the default names or enter your own.",
        },
        {
          ru: "Выберите набор вопросов. Перед началом видно, сколько вопросов каждого уровня есть в наборе.",
          en: "Choose a question set. Before the game starts you can see how many questions of each level are available.",
        },
        {
          ru: "При необходимости включите или выключите таймер и звук. Настройки можно изменить до старта партии.",
          en: "If needed, turn the timer or sound on or off. Settings can be changed before the round starts.",
        },
      ],
    },
    {
      id: "turn",
      title: { ru: "Как проходит ход", en: "How a turn works" },
      items: [
        {
          ru: "Активная команда открывает две карточки.",
          en: "The active team opens two cards.",
        },
        {
          ru: "Если буквы разные, карточки закрываются и ход переходит к следующей команде.",
          en: "If the letters are different, the cards close and the turn passes to the next team.",
        },
        {
          ru: "Если буквы совпали, команда получает очки за пару и, если включена викторина, выбирает уровень вопроса: лёгкий, средний или сложный.",
          en: "If the letters match, the team scores for the pair and, when quiz mode is on, chooses a question level: easy, medium or hard.",
        },
        {
          ru: "После вопроса ход переходит по обычным правилам раунда: команда продолжает играть после успешного действия, пока правила раунда это допускают.",
          en: "After the question, play continues by the normal round rules: the team keeps the turn after a successful action while the round rules allow it.",
        },
      ],
    },
    {
      id: "scoring",
      title: { ru: "Очки", en: "Scoring" },
      items: [
        {
          ru: "Совпавшая пара букв приносит 5 очков.",
          en: "A matched letter pair gives 5 points.",
        },
        {
          ru: "Правильный ответ на лёгкий вопрос приносит 10 очков, на средний — 20, на сложный — 30.",
          en: "A correct easy answer gives 10 points, medium gives 20, hard gives 30.",
        },
        {
          ru: "Неправильный ответ не даёт очков за вопрос, но очки за найденную пару остаются у команды.",
          en: "A wrong answer gives no question points, but the points for the matched pair stay with the team.",
        },
      ],
    },
    {
      id: "modes",
      title: { ru: "Режимы", en: "Modes" },
      items: [
        {
          ru: "Memory + викторина: основной режим. После пары команда отвечает на вопрос.",
          en: "Memory + quiz: the main mode. After a pair, the team answers a question.",
        },
        {
          ru: "Только Memory: вопросы отключены, команды зарабатывают очки только за пары букв.",
          en: "Memory only: questions are disabled and teams score only for letter pairs.",
        },
      ],
    },
    {
      id: "finish",
      title: { ru: "Завершение", en: "Finish" },
      items: [
        {
          ru: "Игра заканчивается, когда открыты все пары. Побеждает команда с наибольшим числом очков.",
          en: "The game ends when all pairs are open. The team with the highest score wins.",
        },
        {
          ru: "Если нужен новый раунд, ведущий может начать игру заново с теми же или новыми настройками.",
          en: "For a new round, the host can start over with the same or new settings.",
        },
      ],
    },
  ],
};
