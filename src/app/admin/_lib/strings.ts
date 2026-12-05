/**
 * Every Admin area string (screens.md SCR-01…SCR-04). The Admin area is Ukrainian-only and outside
 * next-intl (CLAUDE.md i18n exception). The spec fixes «Введіть пароль», «Неправильний пароль» and
 * «Вийти» verbatim.
 */
export const ADMIN_STRINGS = {
  brand: 'ЗСЖ · Адмінка',
  signIn: {
    title: 'Вхід — Адмінка ЗСЖ',
    heading: 'Вхід в адмінку',
    passwordLabel: 'Пароль',
    submit: 'Увійти',
    pending: 'Вхід…',
    empty: 'Введіть пароль',
    wrong: 'Неправильний пароль',
    pauseStarted: 'Вхід з цієї адреси призупинено на 15 хвилин.',
    paused: (minutes: number) => `Забагато спроб. Спробуйте через ${minutesPhrase(minutes)}.`,
    sessionExpired: 'Сесія завершилася. Увійдіть знову.',
    unavailable: 'Вхід тимчасово недоступний.',
  },
  session: {
    signedIn: 'Ви увійшли',
    signOut: 'Вийти',
  },
  start: {
    heading: 'Адмінка ЗСЖ',
    issues: 'Номери',
  },
  issues: {
    title: 'Номери — Адмінка ЗСЖ',
    heading: 'Номери',
    create: '+ Створити номер',
    empty: 'Номерів ще немає.',
    languageShort: { uk: 'укр.', ru: 'рос.' },
    /** «українську версію» — the accusative after «Додано / Видалено». */
    languageVariant: { uk: 'українську версію', ru: 'російську версію' },
    noVariant: 'Немає версії',
    add: '+ Додати',
    noArticles: 'Ще без статей',
    published: (count: number) => `Опубліковано, ${count} ${articlesWord(count)}`,
    uploadArticles: 'Завантажити статті',
    replaceArticles: 'Замінити статті',
    replaceCover: 'Замінити обкладинку',
    delete: 'Видалити',
    coverMissing: 'Обкладинка недоступна',
    done: {
      created: (label: string) => `Створено ${label}`,
      added: (variant: string, label: string) => `Додано ${variant} ${label}`,
      replaced: 'Обкладинку замінено',
      deletedIssue: (label: string) => `Видалено ${label}`,
      deletedVariant: (variant: string, label: string) => `Видалено ${variant} ${label}`,
      published: (count: number, label: string, language: 'uk' | 'ru') =>
        `Опубліковано ${count} ${articlesWord(count)} — ${label}, ${language === 'uk' ? 'українська' : 'російська'} версія`,
    },
    error: {
      variant_published:
        'Цю версію не можна видалити: її статті опубліковані, і посилання читачів мають працювати',
      variant_gone: 'Цієї версії вже немає',
      issue_gone: 'Цього номера вже немає',
      publish_gone: 'Цієї версії вже немає — жодна стаття не стала публічною',
    },
  },
  notFound: {
    heading: 'Сторінку не знайдено',
    text: 'Такої сторінки в адмінці немає.',
    back: 'На стартову адмінки',
  },
  form: {
    restored: 'Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.',
    chooseFileAgain: 'Файл (наприклад, обкладинку) оберіть знову.',
    failed: 'Не вдалося зберегти. Спробуйте ще раз.',
    tooLarge: 'Файли завеликі',
    checkForm: 'Перевірте форму:',
    cancel: 'Скасувати',
    back: '← Номери',
    coverRules: 'JPEG, PNG або WebP, до 10 МБ, довша сторона 600–6 000 px',
  },
  createIssue: {
    title: 'Новий номер — Адмінка ЗСЖ',
    heading: 'Новий номер',
    year: 'Рік',
    number: 'Номер',
    numberHint: '11 або 7–8 для подвійного',
    languages: 'Мовні версії',
    languageName: { uk: 'Українська', ru: 'Російська' },
    cover: { uk: 'Обкладинка (укр.)', ru: 'Обкладинка (рос.)' },
    submit: 'Створити',
    pending: 'Створення…',
    rules: {
      year_required: 'Вкажіть рік',
      year_range: (maxYear: number) => `Рік — від 2002 до ${maxYear}`,
      number_required: 'Вкажіть номер',
      number_format: 'Номер — ціле від 1 до 24 або два послідовні, напр. 7–8',
      language_required: 'Оберіть хоча б одну мовну версію',
    },
    exists: (label: string) => `Номер ${label} вже існує.`,
    openIt: 'Відкрити його',
  },
  variantForm: {
    heading: (label: string, language: 'uk' | 'ru') =>
      `${label} — ${language === 'uk' ? 'українська' : 'російська'} версія`,
    addTitle: 'Нова мовна версія — Адмінка ЗСЖ',
    coverTitle: 'Заміна обкладинки — Адмінка ЗСЖ',
    cover: 'Обкладинка',
    newCover: 'Нова обкладинка',
    now: 'Зараз:',
    add: 'Додати',
    adding: 'Додавання…',
    replace: 'Замінити',
    replacing: 'Заміна…',
    publishedNote: 'Читачі побачать нову обкладинку протягом хвилини.',
    taken: (language: 'uk' | 'ru') =>
      `У номера може бути лише одна ${language === 'uk' ? 'українська' : 'російська'} версія.`,
    replaceItsCover: 'Замінити її обкладинку',
  },
  deleteVariant: {
    title: 'Видалення — Адмінка ЗСЖ',
    issueQuestion: (label: string) => `Видалити ${label}?`,
    variantQuestion: (variant: string, label: string) => `Видалити ${variant} ${label}?`,
    lastVariant:
      'Це остання версія номера — номер буде видалено разом з нею та її обкладинкою. Рік і номер звільняться.',
    oneOfTwo: (other: 'uk' | 'ru') =>
      `Буде видалено лише цю версію та її обкладинку. ${other === 'uk' ? 'Українська' : 'Російська'} версія не зміниться.`,
    deleteIssue: 'Так, видалити номер',
    deleteVariant: 'Так, видалити версію',
    deleting: 'Видалення…',
    changed: 'Поки ви підтверджували, номер змінився в іншій вкладці. Нічого не видалено — перевірте питання ще раз.',
    toList: 'До номерів',
  },
  articles: {
    title: 'Статті — Адмінка ЗСЖ',
    heading: (label: string, language: 'uk' | 'ru') =>
      `${label} — ${language === 'uk' ? 'українська' : 'російська'} версія: статті`,
    replaceWarning: (count: number) =>
      `Публікація замінить ${count} опублікованих статей цієї версії. До публікації читачі бачать їх як зараз.`,
    file: 'Файл Word',
    hint: '.docx, до 10 МБ',
    upload: 'Завантажити',
    reading: 'Читаю файл…',
    wait: 'Це може тривати до 30 секунд.',
    noVariant: 'Спершу створіть номер і його версію з обкладинкою.',
    toList: 'До номерів',
    failed: 'Не вдалося прочитати файл. Спробуйте ще раз.',
    hasPreview: 'У цій сесії вже є перегляд статей цієї версії.',
    openPreview: 'Відкрити перегляд',
    newFile: 'Завантажити інший файл',
    preview: {
      heading: (label: string, language: 'uk' | 'ru') =>
        `${label} — ${language === 'uk' ? 'укр.' : 'рос.'}: перегляд статей`,
      summary: (live: number, untagged: number, excluded: number) =>
        `${live} ${articlesWord(live)} · ${untagged} без тегу · ${excluded} виключено`,
      publish: 'Опублікувати',
      nothingToPublish: 'Немає статей для публікації',
      replaceAlert: (count: number) => `Публікація замінить ${count} опублікованих статей.`,
      willBeRemoved: (count: number) => `Буде видалено (${count})`,
      replaces: (title: string) => `Замінює: ${title}`,
      newArticle: 'Нова стаття',
      textChanged: 'Текст змінено — перевірте',
      addressChanged: 'Адреса зміниться',
      length: (chars: string) => `${chars} знаків`,
      tags: (tags: string) => `Теги: ${tags}`,
      noTag: 'Без тегу',
      seoTitle: 'SEO-назва',
      seoDescription: 'SEO-опис',
      fragment: 'Схоже, не стаття',
      excluded: 'Не буде опубліковано',
      join: '↑ Приєднати до попередньої',
      exclude: 'Виключити',
      restore: 'Повернути',
      pending: '…',
      blocked: {
        title: 'Не можна опублікувати:',
        noTag: 'Без тегу — кожна стаття має мати хоча б один тег:',
        seo: 'Назва для пошукових систем має бути від 1 до 70 символів / опис — від 1 до 160:',
        seoTitleLink: (title: string) => `${title} — назва`,
        seoDescriptionLink: (title: string) => `${title} — опис`,
      },
      stale: 'Перегляд змінився в іншій вкладці або новим файлом. Показано поточний — перевірте й повторіть дію.',
      failed:
        'Не вдалося опублікувати. Жодна стаття не стала публічною (опубліковані раніше лишилися як були). Перегляд з усіма виправленнями й тегами збережено — спробуйте ще раз.',
    },
    publish: {
      title: 'Публікація — Адмінка ЗСЖ',
      back: '← До перегляду',
      heading: (label: string, language: 'uk' | 'ru') =>
        `Опублікувати статті ${label} — ${language === 'uk' ? 'українська' : 'російська'} версія?`,
      first: (count: number) =>
        `${count} ${articlesWord(count)} ${articlesWord(count) === 'стаття' ? 'стане публічною' : 'стануть публічними'}: з'являться в пошуку, в архіві та за своїми адресами. Скасувати публікацію неможливо.`,
      replaced: (old: number, count: number) => `${old} опублікованих статей буде замінено ${count} новими.`,
      removed: (count: number) => `${count} буде видалено — їхні адреси стануть «сторінку не знайдено».`,
      addressesChanged: (count: number) =>
        `У ${count} ${articlesWord(count)} зміниться адреса — старі адреси вестимуть на нові.`,
      irreversible: 'Скасувати неможливо.',
      confirm: 'Так, опублікувати',
      publishing: 'Публікую… (до 2 хвилин)',
    },
    article: {
      back: '← Усі статті',
      place: (number: number, total: number) => `Стаття ${number} з ${total}`,
      saved: 'Збережено',
      saving: 'Збереження…',
      title: 'Назва',
      saveTitle: 'Зберегти назву',
      text: 'Текст',
      paragraph: (number: number) => `Абзац ${number}`,
      subheading: 'Підзаголовок',
      split: '✂ Нова стаття з цього абзацу',
      saveText: 'Зберегти текст',
      tags: 'Теги',
      tagPlaceholder: 'Додайте тег і натисніть Enter',
      removeTag: (tag: string) => `Видалити тег ${tag}`,
      issueNumberTag: (tag: string) => `Номер випуску не може бути тегом: «${tag}»`,
      seo: 'Для пошукових систем',
      seoTitle: 'Назва',
      seoDescription: 'Опис',
      seoSave: 'Зберегти',
      titleRule: 'Має бути від 1 до 70 символів',
      descriptionRule: 'Має бути від 1 до 160 символів',
      exclude: 'Виключити статтю',
      restore: 'Повернути',
      excludedAlert: 'Цю статтю виключено — її не буде опубліковано.',
      match: 'Попередня версія',
      noMatch: 'Нова стаття (без попередньої)',
      heldBy: (number: number) => ` — зіставлено зі статтею ${number}`,
      matchNote: 'Теги й опис для пошукових систем узято з попередньої версії',
      matchTaken: (title: string) =>
        `Цю статтю вже зіставлено зі статтею «${title}» — спершу змініть зіставлення там.`,
      openHolder: 'Відкрити цю статтю',
    },
    reasons: {
      file_required: 'Оберіть файл',
      file_too_large: 'Файл більший за 10 МБ',
      legacy_format: 'Це файл .doc (.rtf, .odt) — відкрийте його у Word і збережіть як .docx',
      not_docx: 'Це не документ Word у форматі .docx',
      unreadable: 'Файл не вдається прочитати — можливо, він пошкоджений',
      no_titles: 'У файлі не знайдено заголовків статей',
    },
  },
  covers: {
    choose: 'Обрати файл',
    change: 'Змінити',
    remove: 'Прибрати',
    pixels: (width: number, height: number) => `${width} × ${height} px`,
    reasons: {
      cover_required: 'Оберіть обкладинку',
      unsupported_type: 'Не JPEG, PNG чи WebP',
      unreadable: 'Файл не читається',
      file_too_large: 'Більше 10 МБ',
      side_too_short: 'Довша сторона менше 600 px',
      side_too_long: 'Довша сторона більше 6 000 px',
    },
  },
} as const;

const MINUTE_FORMS: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: 'хвилину',
  few: 'хвилини',
  many: 'хвилин',
};
const ukPlural = new Intl.PluralRules('uk');

const ARTICLE_FORMS: Partial<Record<Intl.LDMLPluralRule, string>> = {
  one: 'стаття',
  few: 'статті',
  many: 'статей',
};

/** «стаття / статті / статей» after a number. */
export function articlesWord(n: number): string {
  return ARTICLE_FORMS[ukPlural.select(n)] ?? 'статей';
}

/** «N хвилину / хвилини / хвилин» — the accusative after «через». */
export function minutesPhrase(n: number): string {
  return `${n} ${MINUTE_FORMS[ukPlural.select(n)] ?? 'хвилин'}`;
}
