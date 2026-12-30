import type { Agent } from "./agent.ts";
import type { View } from "./site.ts";
import type { Log } from "./tools.ts";

type Nomination = NonNullable<View["nomination"]>;

export async function play(options: {
  storyteller: Agent;
  players: Agent[];
  observe: () => () => View | null;
  rounds: number;
  maxDays: number;
  setupOnly: boolean;
  log: Log;
}) {
  const { storyteller, players, rounds, log } = options;
  const names = players.map(({ name }) => name).join(", ");
  const everyone = (prompt: string) =>
    Promise.all(players.map((player) => player.turn(prompt)));

  await storyteller.turn(
    `Начинаем. Создай на сайте игры новую игру, добавь места для игроков (${names}) и выбери сценарий Trouble Brewing. Потом поприветствуй всех на площади и отправь ссылку на игру.`,
  );
  const view = options.observe();
  const phase = () => {
    const current = view();
    if (!current) throw new Error("no game view yet");
    return current.phase;
  };
  await everyone(
    "Рассказчик зовёт всех в игру. Прочитай чат, открой ссылку на игру и займи место со своим именем. Когда сядешь, напиши об этом на площади.",
  );
  if (options.setupOnly) {
    log({ type: "phase", phase: phase(), winner: view()?.winner });
    return;
  }
  await storyteller.turn(
    "Игроки рассаживаются. Проверь на сайте, что все сели, и помоги тем, у кого не получилось. Затем раздай роли, передай их игрокам и начни первую ночь.",
  );

  const seatName = (id: number | null) => {
    const seat = view()?.seats.find((seat) => seat.id === id);
    if (!seat) throw new Error(`no seat ${id}`);
    return seat.name;
  };

  async function vote(nomination: Nomination) {
    const nominee = seatName(nomination.nomineeSeatId);
    await storyteller.turn(
      `${seatName(nomination.nominatorSeatId)} номинирует ${nominee}. Дай обоим слово на площади и открой голосование на сайте или отклони номинацию, если она против правил.`,
    );
    if (view()?.nomination?.status !== "voting") return;
    await everyone(
      `Идёт голосование за казнь: ${nominee}. Реши, голосуешь ли ты «за», и подними или опусти руку на сайте, пока Рассказчик не запустил отсчёт. Можешь коротко объяснить решение на площади.`,
    );
    await storyteller.turn(
      "Все успели проголосовать. Запусти отсчёт голосов на сайте, дождись его конца, закрой голосование и объяви результат на площади.",
    );
  }

  async function nominate(day: number) {
    await storyteller.turn(
      `Пора номинаций дня ${day}. Объяви на площади, что номинации открыты.`,
    );
    let count = 0;
    for (let pass = 0; pass < 2; pass++) {
      const before = count;
      for (const player of players) {
        if (phase() !== "day" || count >= 3) return;
        await player.turn(
          `Идут номинации дня ${day}. Если хочешь номинировать кого-то на казнь, сделай это на сайте и коротко объясни на площади почему. Если не хочешь, ничего не делай.`,
        );
        const nomination = view()?.nomination;
        if (nomination && ["pending", "voting"].includes(nomination.status)) {
          count++;
          await vote(nomination);
        }
      }
      if (count === before) return;
    }
  }

  async function night(number: number) {
    for (let step = 0; step < 4 && phase() === "night"; step++) {
      await storyteller.turn(
        step
          ? `Игроки ответили, если было что. Продолжай ночь ${number}; когда закончишь со всеми, начни день.`
          : `Наступила ночь ${number}. Проведи её по порядку пробуждения: буди игроков, задавай вопросы и передавай информацию через сайт. Когда закончишь со всеми, начни день.`,
      );
      if (phase() !== "night") return;
      await everyone(
        `Ночь ${number}. Проверь сайт: если Рассказчик тебя разбудил и что-то спросил или показал, ответь там. Если нет, ничего не делай.`,
      );
    }
  }

  async function day(number: number) {
    await storyteller.turn(
      `Наступил день ${number}. Объяви на площади, что случилось ночью, и открой обсуждение.`,
    );
    for (let round = 1; round <= rounds; round++) {
      for (const player of players) {
        await player.turn(
          `День ${number}, обсуждение, раунд ${round} из ${rounds}. Прочитай новые сообщения и включись в разговор на площади или в личке. Можешь задать вопрос Рассказчику в личке.`,
        );
      }
      await storyteller.turn(
        `Раунд обсуждения ${round} закончился. Прочитай чат, ответь игрокам в личке и помоги растерянным.`,
      );
    }
    await nominate(number);
    if (phase() === "day") {
      await storyteller.turn(
        `Номинации дня ${number} закончились. Подведи итог: если голосов хватило, казни игрока на сайте, проверь условия победы и начни ночь или объяви победу.`,
      );
    }
  }

  if (phase() === "setup") {
    await storyteller.turn(
      "Игра ещё не началась. Раздай роли и начни первую ночь на сайте.",
    );
    if (phase() === "setup") throw new Error("the game did not start");
  }
  const steps = { night: 0, day: 0 };
  while (steps.day < options.maxDays) {
    const current = phase();
    log({ type: "phase", phase: current, winner: view()?.winner });
    if (current === "ended") break;
    if (current === "setup") throw new Error("the game went back to setup");
    await (current === "night" ? night : day)(++steps[current]);
    if (phase() === current) {
      await storyteller.turn(
        current === "night"
          ? "Ночь затянулась. Закончи её и начни день на сайте."
          : "День затянулся. Начни ночь на сайте или объяви победу.",
      );
      if (phase() === current) throw new Error(`stuck in ${current}`);
    }
  }
  if (phase() === "ended") {
    await storyteller.turn(
      "Игра окончена. Объяви итоги на площади и расскажи, у кого какая роль была.",
    );
  }
  log({ type: "phase", phase: phase(), winner: view()?.winner });
}
