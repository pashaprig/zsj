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
    articlesLater: 'З’явиться з завантаженням статей',
    replaceCover: 'Замінити обкладинку',
    delete: 'Видалити',
    coverMissing: 'Обкладинка недоступна',
    done: {
      created: (label: string) => `Створено ${label}`,
      added: (variant: string, label: string) => `Додано ${variant} ${label}`,
      replaced: 'Обкладинку замінено',
      deletedIssue: (label: string) => `Видалено ${label}`,
      deletedVariant: (variant: string, label: string) => `Видалено ${variant} ${label}`,
    },
    error: {
      variant_published:
        'Цю версію не можна видалити: її статті опубліковані, і посилання читачів мають працювати',
      variant_gone: 'Цієї версії вже немає',
      issue_gone: 'Цього номера вже немає',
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
    networkError:
      'Не вдалося надіслати. Перевірте з’єднання й надішліть ще раз — дані й обкладинки на місці.',
    serverError: 'Щось пішло не так, нічого не збережено. Спробуйте ще раз.',
    tooLarge: 'Разом обкладинки більші за 21 МБ. Оберіть менші файли.',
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
