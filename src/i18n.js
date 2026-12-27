// Both editions use one player. The document selects its language before boot.
export const english = document.documentElement.lang === 'en'
export const say = (zh, en) => (english ? en : zh)
