import type en from "./en.ts";

export default {
  title: {
    townSquare: "Blood on the Clocktower — Городской сквер",
    grimoire: "Blood on the Clocktower — Гримуар",
  },
  menu: {
    grimoire: {
      title: "Гримуар",
      hide: "Скрыть",
      show: "Показать",
      nightOrder: "Порядок ночи",
      zoom: "Масштаб",
      backgroundImage: "Фоновое изображение",
      showCustomImages: "Показывать кастомные изображения",
      disableAnimations: "Отключить анимации",
      muteSounds: "Отключить звук",
      language: "Язык",
    },
    session: {
      title: "Сессия",
      hosting: "Рассказчик",
      playing: "Игрок",
      hostST: "Создать (Рассказчик)",
      joinPlayer: "Присоединиться (Игрок)",
      copyPlayerLink: "Скопировать ссылку",
      copyStorytellerLink: "Скопировать ссылку рассказчика",
      sendCharacters: "Отправить персонажей",
      leaveSession: "Выйти из сессии",
      gameNotFound: "Такой игры нет.",
    },
    players: {
      title: "Игроки",
      add: "Добавить",
      randomize: "Перемешать",
      removeAll: "Убрать всех",
    },
    characters: {
      title: "Персонажи",
      selectEdition: "Выбрать редакцию",
      chooseAssign: "Выбрать и назначить",
      addFabled: "Добавить легендарного",
      removeAll: "Убрать всех",
    },
    help: {
      title: "Помощь",
      referenceSheet: "Справочник",
      nightOrderSheet: "Порядок ночи",
      gameStateJson: "JSON состояния игры",
      joinDiscord: "Вступить в Discord",
      sourceCode: "Исходный код",
    },
    tooltips: {
      sessionPlayers:
        "{count} другой игрок в сессии | {count} других игрока в сессии | {count} других игроков в сессии",
    },
    prompts: {
      backgroundUrl: "Введите URL фонового изображения",
      joinSession:
        "Введите код или ссылку сессии, к которой хотите присоединиться",
      playerName: "Имя игрока",
    },
    confirms: {
      distributeRoles: "Отправить назначенных персонажей всем ЗАНЯТЫМ игрокам?",
      customImages:
        "Разрешить кастомные изображения? Автор вредоносного файла может узнать ваш IP-адрес.",
      randomizeSeats: "Перемешать места случайным образом?",
      removePlayers: "Убрать всех игроков?",
      removeRoles: "Убрать роли всех игроков?",
      leaveSession: "Выйти из активной игровой сессии?",
    },
  },
  player: {
    cancel: "Отмена",
    swapSeats: "Поменяться местами",
    moveToSeat: "Переместить на это место",
    ghostVote: "Голос мертвеца",
    menu: {
      changePronouns: "Изменить местоимения",
      rename: "Переименовать",
      move: "Переместить",
      swap: "Поменять места",
      remove: "Удалить",
      emptySeat: "Освободить место",
      shownRole: "Показываемый персонаж",
      claimSeat: "Занять место",
      vacateSeat: "Покинуть место",
      seatOccupied: "Место занято",
    },
    prompts: {
      pronouns: "Местоимения игрока",
      rename: "Имя игрока",
    },
  },
  townSquare: {
    otherCharacters: "Другие персонажи",
    demonBluffs: "Блефы демона",
    fabled: "Легендарные",
    confirms: {
      removePlayer: "Удалить игрока {name}?",
    },
  },
  townInfo: {
    addMorePlayers: "Добавьте больше игроков!",
    by: "автор: {author}",
  },
  intro: {
    welcome:
      "Добро пожаловать в (неофициальный) Виртуальный Городской Сквер и Гримуар для Blood on the Clocktower!",
    addPlayers: "Пожалуйста, добавьте игроков через",
    host: "Пожалуйста, создайте игру через",
    menu: "Меню",
    shortcut: "в правом верхнем углу или нажав",
    joinSession: "Вы также можете присоединиться к сессии, нажав",
    footer:
      "Этот проект является бесплатным с открытым исходным кодом, доступен на GitHub. Не аффилирован с The Pandemonium Institute. «Blood on the Clocktower» является торговой маркой Стивена Медуэя и The Pandemonium Institute.",
    chineseVersion: "你想使用中文版魔典吗?",
  },
  teams: {
    townsfolk: "Горожане",
    outsider: "Чужаки",
    minion: "Прислужники",
    demon: "Демон",
    traveler: "Путники",
    fabled: "Легендарные",
  },
  modals: {
    edition: {
      selectEdition: "Выберите редакцию:",
      customScript: "Собственный скрипт / персонажи",
      loadCustomScript: "Загрузить собственный скрипт / персонажей",
      instructions:
        "Для игры с собственным скриптом выберите нужных персонажей в официальном Script Tool и загрузите сгенерированный файл «custom-list.json» напрямую или укажите URL к размещённому JSON файлу.",
      scriptToolLink: "Script Tool",
      customCharsInstructions:
        "Для игры с кастомными персонажами ознакомьтесь с документацией по созданию файла определения персонажей.",
      customCharsLink: "Кастомные персонажи",
      warning:
        "Загружайте кастомные JSON файлы только из доверенных источников!",
      popularScripts: "Популярные скрипты:",
      uploadJson: "Загрузить JSON",
      enterUrl: "Ввести URL",
      useClipboard: "Из буфера обмена",
      back: "Назад",
      prompts: {
        enterUrl: "Введите URL файла custom-script.json",
      },
      errors: {
        reading: "Ошибка чтения скрипта: ",
        invalid: "это не список персонажей.",
        unknown: "Эти персонажи неизвестны и были пропущены: ",
      },
    },
    fabled: {
      chooseCharacter: "Выберите легендарного персонажа для добавления в игру",
    },
    gameState: {
      title: "Текущее состояние игры",
      copyJson: "Копировать JSON",
      loadState: "Загрузить состояние",
      errors: {
        parseJson: "Не удалось разобрать JSON: ",
        invalid:
          "это не сохранённое состояние игры не более чем на {max} игроков.",
      },
    },
    nightOrder: {
      title: "Порядок ночи",
      customScript: "Собственный скрипт",
      firstNight: "Первая ночь",
      otherNights: "Другие ночи",
      minionInfo: "Инфо для прислужников",
      minionInfoText:
        "• Если прислужников больше одного — они встречаются взглядом. • Покажите карту «Это демон». Укажите на демона.",
      demonInfo: "Инфо для демона и блефы",
      demonInfoText:
        "• Покажите карту «Это ваши прислужники». Укажите на каждого. • Покажите карту «Этих персонажей нет в игре». Покажите 3 жетона персонажей света, которых нет в игре.",
      showReference: "Показать справочник",
    },
    reference: {
      title: "Справочник персонажей",
      customScript: "Собственный скрипт",
      jinxed: "Проклятые",
      showNightOrder: "Показать порядок ночи",
    },
    reminder: {
      chooseToken: "Выберите жетон напоминания:",
      good: "Добро",
      evil: "Зло",
      customNote: "Заметка",
      prompts: {
        customNote: "Добавить заметку",
      },
    },
    role: {
      chooseForPlayer: "Выбрать нового персонажа для {name}",
      chooseShownForPlayer: "Выберите персонажа, которого видит {name}",
      chooseForBluff: "Выбрать нового персонажа для блефа",
      editionRoles: "Персонажи редакции",
      otherTravelers: "Другие странники",
    },
    roles: {
      selectCharacters:
        "Выберите персонажей для {count} игрока: | Выберите персонажей для {count} игроков: | Выберите персонажей для {count} игроков:",
      warning:
        "Внимание: выбраны персонажи, изменяющие состав игры! Генератор не учитывает этих персонажей.",
      allowDuplicates: "Разрешить повторяющихся персонажей",
      assignRoles:
        "Назначить {count} персонажа случайно | Назначить {count} персонажей случайно | Назначить {count} персонажей случайно",
      shuffleCharacters: "Перемешать персонажей",
    },
  },
} satisfies typeof en;
