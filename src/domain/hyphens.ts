/** Suglasnik; lj, nj i dž su jedan. */
const CONSONANT = '(?:lj|nj|dž|(?!lj|nj|dž)[bcčćdđfghjklmnprsštvzž])'
const SYLLABLE = new RegExp(`[aeiou]${CONSONANT}*(?=${CONSONANT}[aeiou])`, 'gi')

/**
 * Meka mjesta za prijelom između slogova, jer preglednici ne znaju rastavljati
 * hrvatske riječi. Na početku ne ostaje jedno slovo, a na kraju ni dva.
 */
export const softHyphens = (text: string) =>
  text.replace(/\p{L}{5,}/gu, (word) =>
    word.replace(SYLLABLE, (part, at: number) => {
      const end = at + part.length
      return end < 2 || word.length - end < 3 ? part : `${part}\u00ad`
    }))
