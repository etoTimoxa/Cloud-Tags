const STOP_WORDS = new Set([
  // Russian — 30+ entries
  'бля', 'блять', 'блядь', 'сука', 'суки', 'хуй', 'хуйня', 'хуев', 'хуёв',
  'пизда', 'пиздец', 'пизд', 'ебать', 'ебал', 'ебан', 'ёб', 'ебу', 'ебёт',
  'нахуй', 'нахер', 'похуй', 'похер', 'дерьмо', 'говно', 'залупа', 'мудак',
  'мудила', 'мразь', 'урод', 'тварь', 'шлюха', 'проститутка', 'пидор', 'пидар',
  'педик', 'гандон', 'ублюдок', 'сволочь', 'скотина', 'чмо', 'долбоёб', 'долбоеб',
  'дебил', 'идиот', 'кретин', 'мразота', 'срать', 'срал', 'жопа', 'задница',
  // English basics
  'fuck', 'fucking', 'fucker', 'shit', 'bitch', 'asshole', 'damn', 'cunt',
  'dick', 'pussy', 'bastard', 'whore', 'slut', 'nigger', 'nigga', 'fag', 'faggot',
]);

/**
 * Normalize word: trim + lowercase
 */
function normalizeWord(word) {
  if (typeof word !== 'string') return '';
  return word.trim().toLowerCase();
}

/**
 * Check if word contains profanity (exact match or substring for compound forms)
 */
function isProfane(word) {
  const normalized = normalizeWord(word);
  if (!normalized) return true;

  if (STOP_WORDS.has(normalized)) return true;

  for (const stop of STOP_WORDS) {
    if (stop.length >= 4 && normalized.includes(stop)) return true;
  }

  return false;
}

/**
 * Validate submitted word
 */
function validateWord(word) {
  const normalized = normalizeWord(word);
  if (!normalized) {
    return { valid: false, reason: 'empty' };
  }
  if (normalized.length > 25) {
    return { valid: false, reason: 'too_long' };
  }
  if (isProfane(normalized)) {
    return { valid: false, reason: 'profanity' };
  }
  return { valid: true, word: normalized };
}

module.exports = { STOP_WORDS, normalizeWord, isProfane, validateWord };
