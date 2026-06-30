const { validateWord } = require('./moderation');

class WordStore {
  constructor() {
    /** @type {Map<string, number>} */
    this.words = new Map();
    this.question = 'Как настроение?';
    this.slamActive = false;
    this.slamTop = [];
    this.slamStartedAt = 0;
  }

  addWord(rawWord) {
    const result = validateWord(rawWord);
    if (!result.valid) {
      return { success: false, reason: result.reason };
    }

    const word = result.word;
    const count = (this.words.get(word) || 0) + 1;
    this.words.set(word, count);

    return { success: true, word, count };
  }

  getCloud() {
    const entries = Array.from(this.words.entries())
      .map(([word, count]) => ({ word, count }))
      .sort((a, b) => b.count - a.count);

    return entries;
  }

  getTop(n = 10) {
    return this.getCloud().slice(0, n);
  }

  reset() {
    this.words.clear();
    this.slamActive = false;
    this.slamTop = [];
    this.slamStartedAt = 0;
  }

  setQuestion(question) {
    if (typeof question === 'string' && question.trim()) {
      this.question = question.trim().slice(0, 200);
      return true;
    }
    return false;
  }

  getQuestion() {
    return this.question;
  }

  startSlam() {
    this.slamTop = this.getTop(5);
    this.slamActive = true;
    this.slamStartedAt = Date.now();
    return this.slamTop;
  }

  endSlam() {
    this.slamActive = false;
  }

  getSlamState() {
    return {
      active: this.slamActive,
      top: this.slamTop,
      startedAt: this.slamStartedAt,
    };
  }
}

module.exports = WordStore;
