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
  },
  notFound: {
    heading: 'Сторінку не знайдено',
    text: 'Такої сторінки в адмінці немає.',
    back: 'На стартову адмінки',
  },
  form: {
    restored: 'Сесія завершилася, нічого не збережено. Перевірте дані й надішліть ще раз.',
    chooseFileAgain: 'Файл (наприклад, обкладинку) оберіть знову.',
  },
} as const;

const MINUTE_FORMS: Partial<Record<Intl.LDMLPluralRule, string>> = { one: 'хвилину', few: 'хвилини', many: 'хвилин' };
const ukPlural = new Intl.PluralRules('uk');

/** «N хвилину / хвилини / хвилин» — the accusative after «через». */
export function minutesPhrase(n: number): string {
  return `${n} ${MINUTE_FORMS[ukPlural.select(n)] ?? 'хвилин'}`;
}
