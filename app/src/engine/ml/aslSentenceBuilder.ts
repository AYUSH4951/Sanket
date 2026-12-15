const DEFAULT_GLOSS_MAP: Record<string, string> = {
  minemy: 'my',
  yourself: 'you',
  weus: 'we',
  hesheit: 'he/she',
  callonphone: 'phone',
  haveto: 'have to',
};

const GREETINGS = new Set([
  'hello',
  'goodmorning',
  'goodafternoon',
  'goodevening',
  'goodnight',
  'thankyou',
  'howareyou',
  'pleased',
  'bye',
]);

const PAST_TIME = new Set(['yesterday', 'before']);
const FUTURE_TIME = new Set(['tomorrow', 'later']);
const TIME_WORDS = new Set([
  'today', 'tomorrow', 'yesterday', 'morning', 'afternoon', 'evening', 'night',
  'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday',
  'week', 'month', 'year', 'hour', 'minute', 'second', 'time',
  'now', 'later', 'before', 'after', 'first',
]);

const PEOPLE_AND_JOBS = new Set([
  'adult', 'baby', 'boy', 'brother', 'child', 'crowd', 'daughter', 'family',
  'father', 'friend', 'girl', 'mother', 'sister',
  'actor', 'artist', 'author', 'doctor', 'lawyer', 'manager', 'patient',
  'police', 'priest', 'reporter', 'secretary', 'soldier', 'student',
  'teacher', 'waiter',
  'mom', 'dad', 'grandma', 'grandpa', 'man', 'person', 'fireman', 'aunt', 'uncle',
]);

const PLACES = new Set([
  'bank', 'hospital', 'house', 'market', 'office', 'restaurant',
  'school', 'trainstation', 'bathroom', 'bedroom', 'kitchen',
  'home', 'store', 'room', 'backyard', 'farm', 'pool', 'closet', 'outside',
]);

const ADJECTIVES = new Set([
  'alive', 'alright', 'bad', 'beautiful', 'biglarge', 'blind', 'cheap', 'clean', 'cold',
  'cool', 'curved', 'dead', 'deaf', 'deep', 'dirty', 'dry', 'expensive',
  'famous', 'fast', 'female', 'flat', 'good', 'happy', 'hard', 'healthy',
  'heavy', 'high', 'hot', 'light', 'long', 'loose', 'loud', 'low', 'male',
  'mean', 'narrow', 'new', 'nice', 'old', 'poor', 'quiet', 'rich', 'sad',
  'shallow', 'short', 'sick', 'slow', 'smalllittle', 'soft', 'strong',
  'tall', 'thick', 'thin', 'tight', 'ugly', 'warm', 'weak', 'wet', 'wide',
  'young',
  'awake', 'better', 'cute', 'empty', 'fine', 'hungry', 'mad', 'noisy',
  'pretty', 'sleepy', 'sticky', 'stuck', 'thirsty', 'yucky',
  'black', 'blue', 'brown', 'colour', 'green', 'grey',
  'orange', 'pink', 'red', 'white', 'yellow',
]);

const UNCOUNTABLE_OR_PLURAL_NOUNS = new Set([
  'medicine', 'money', 'clothing', 'shoes', 'transportation', 'fish',
  'water', 'milk', 'food', 'rain', 'snow', 'cereal', 'chocolate', 'icecream', 'nuts', 'frenchfries',
]);

const ASL_VERBS = new Set([
  'go', 'haveto', 'have', 'like', 'hate', 'see', 'look', 'hear', 'listen',
  'read', 'sleep', 'drink', 'talk', 'say', 'think', 'wait', 'finish',
  'find', 'give', 'make', 'stay', 'touch', 'wake', 'cry', 'smile',
  'open', 'close', 'cut', 'drop', 'fall', 'hide', 'ride', 'callonphone',
  'wash', 'clean', 'can', 'will', 'blow', 'jump', 'kiss', 'pretend', 'taste',
]);

const ASL_PROGRESSIVE: Record<string, string> = {
  go: 'going',
  sleep: 'sleeping',
  drink: 'drinking',
  read: 'reading',
  talk: 'talking',
  wait: 'waiting',
  cry: 'crying',
  smile: 'smiling',
  listen: 'listening',
  look: 'looking',
  think: 'thinking',
  make: 'making',
  stay: 'staying',
  ride: 'riding',
};

const ASL_PAST_VERB: Record<string, string> = {
  go: 'went',
  have: 'had',
  see: 'saw',
  say: 'said',
  make: 'made',
  sleep: 'slept',
  drink: 'drank',
  find: 'found',
  give: 'gave',
  think: 'thought',
  read: 'read',
};

const ASL_QUESTIONS = new Set(['who', 'where', 'why', 'what']);
const ASL_BARE_PLACES = new Set(['home', 'outside']);

function articleFor(phrase: string): string {
  const first = phrase.slice(0, 1).toLowerCase();
  return first === 'a' || first === 'e' || first === 'i' || first === 'o' || first === 'u'
    ? 'an'
    : 'a';
}

function collapseRepeats(words: ReadonlyArray<string>): string[] {
  const cleaned: string[] = [];
  for (const w of words) {
    const trimmed = w.trim();
    const key = trimmed.toLowerCase();
    if (trimmed && (cleaned.length === 0 || cleaned[cleaned.length - 1].toLowerCase() !== key)) {
      cleaned.push(trimmed);
    }
  }
  return cleaned;
}

function formatTimePhrase(timeTokens: string[]): string {
  if (timeTokens.length === 0) return '';
  if (
    timeTokens.length === 2 &&
    (timeTokens[0] === 'yesterday' || timeTokens[0] === 'today' || timeTokens[0] === 'tomorrow')
  ) {
    return `${timeTokens[0]} ${timeTokens[1]}`;
  }
  return timeTokens.join(' ');
}

function formatAslSubject(subj: string): string {
  if (subj === 'i') return 'I';
  if (subj === 'hesheit') return 'he/she';
  return subj;
}

function aslBe(subj: string, tense: string): string {
  if (tense === 'past') {
    return subj === 'you' || subj === 'we' || subj === 'they' ? 'were' : 'was';
  }
  if (tense === 'future') return 'will be';
  if (subj === 'i') return 'am';
  if (subj === 'you' || subj === 'we' || subj === 'they') return 'are';
  return 'is';
}

function aslVerbPhrase(
  subj: string,
  verb: string,
  tense: string,
  negated: boolean,
  modal: string | null,
): string {
  const pluralOrI = subj === 'i' || subj === 'you' || subj === 'we' || subj === 'they';
  const base = verb === 'callonphone' ? 'call' : verb === 'haveto' ? 'have to' : verb;

  if (negated) {
    if (tense === 'past') return `did not ${base}`;
    if (tense === 'future') return `will not ${base}`;
    return `${pluralOrI ? 'do not' : 'does not'} ${base}`;
  }
  if (modal) return `${modal} ${base}`;
  if (tense === 'future') return `will ${base}`;

  if (tense === 'past') {
    if (verb === 'haveto') return 'had to';
    if (verb === 'callonphone') return 'called on the phone';
    if (ASL_PAST_VERB[verb]) return ASL_PAST_VERB[verb];
    return base.endsWith('e') ? `${base}d` : `${base}ed`;
  }

  if (ASL_PROGRESSIVE[verb]) {
    return `${aslBe(subj, 'present')} ${ASL_PROGRESSIVE[verb]}`;
  }
  if (verb === 'callonphone') return pluralOrI ? 'call' : 'calls';
  if (verb === 'haveto') return pluralOrI ? 'have to' : 'has to';
  if (!pluralOrI) {
    if (verb === 'have') return 'has';
    return base.endsWith('s') ||
      base.endsWith('sh') ||
      base.endsWith('ch') ||
      base.endsWith('x') ||
      base.endsWith('o')
      ? `${base}es`
      : `${base}s`;
  }
  return base;
}

export function buildAslSentence(
  words: ReadonlyArray<string>,
  glossMap: Record<string, string> = DEFAULT_GLOSS_MAP,
): string {
  const tokensRaw = collapseRepeats(words);
  if (tokensRaw.length === 0) return '';

  const tokensL = tokensRaw.map((t) => t.toLowerCase());
  const mapped: string[] = [];
  for (let i = 0; i < tokensL.length; i++) {
    const tok = tokensL[i];
    if (tok === 'minemy') {
      const nxt = tokensL[i + 1] ?? '';
      mapped.push(ASL_VERBS.has(nxt) || ADJECTIVES.has(nxt) ? 'i' : 'my');
    } else if (tok === 'yourself') {
      mapped.push('you');
    } else if (tok === 'weus') {
      mapped.push('we');
    } else {
      mapped.push(tok);
    }
  }

  const openGreetings: string[] = [];
  const closeGreetings: string[] = [];
  const timeTokens: string[] = [];
  const questions: string[] = [];
  let hasPlease = false;
  let leadingPlease = false;
  let pleaseConsumed = false;
  let negated = false;
  let hasWill = false;
  let modal: string | null = null;
  const core: string[] = [];

  for (const tok of mapped) {
    if (GREETINGS.has(tok)) {
      const textG = tok === 'thankyou' ? 'thank you' : tok;
      if (tok === 'thankyou' || tok === 'bye') {
        closeGreetings.push(textG);
      } else {
        openGreetings.push(textG);
      }
    } else if (tok === 'please') {
      if (
        !hasPlease &&
        core.length === 0 &&
        timeTokens.length === 0 &&
        questions.length === 0
      ) {
        leadingPlease = true;
      }
      hasPlease = true;
    } else if (ASL_QUESTIONS.has(tok)) {
      questions.push(tok);
    } else if (TIME_WORDS.has(tok)) {
      timeTokens.push(tok);
    } else if (tok === 'not') {
      negated = true;
    } else if (tok === 'will') {
      hasWill = true;
    } else if (tok === 'can' && modal === null) {
      modal = 'can';
    } else {
      core.push(tok);
    }
  }

  let tense = 'present';
  if (timeTokens.some((t) => PAST_TIME.has(t))) {
    tense = 'past';
  } else if (hasWill || timeTokens.some((t) => FUTURE_TIME.has(t))) {
    tense = 'future';
  }

  let subject: string | null = null;
  let possessive: string | null = null;
  let verb: string | null = null;
  let secondVerb: string | null = null;
  const adjs: string[] = [];
  let place: string | null = null;
  const nouns: string[] = [];

  for (const tok of core) {
    if (tok === 'my' && possessive === null) {
      possessive = 'my';
    } else if (
      (tok === 'i' || tok === 'you' || tok === 'we' || tok === 'hesheit' || tok === 'they') &&
      subject === null
    ) {
      subject = tok;
    } else if (ASL_VERBS.has(tok) && verb === null) {
      verb = tok;
    } else if (ASL_VERBS.has(tok) && verb === 'finish' && secondVerb === null) {
      secondVerb = tok;
    } else if (ADJECTIVES.has(tok)) {
      adjs.push(tok);
    } else if (PEOPLE_AND_JOBS.has(tok) && subject === null && verb === null && tok !== 'doctor') {
      subject = tok;
    } else if (PLACES.has(tok) && place === null) {
      place = tok;
    } else {
      nouns.push(tok);
    }
  }

  const hasOnlyNounPlease =
    hasPlease && subject === null && verb === null && adjs.length === 0 && questions.length === 0;
  const isCallImperative =
    subject === null &&
    questions.length === 0 &&
    verb === 'callonphone' &&
    (nouns.length > 0 || hasPlease);

  const nounText = (n: string, withArticle = true): string => {
    const disp = glossMap[n] ?? n;
    if (disp === 'TV') return withArticle ? 'the TV' : 'TV';
    if (UNCOUNTABLE_OR_PLURAL_NOUNS.has(n) || ASL_BARE_PLACES.has(n)) return disp;
    if (PLACES.has(n)) return withArticle ? `the ${disp}` : disp;
    if (withArticle) {
      return n === 'doctor' || n === 'police' || n === 'teacher'
        ? `the ${disp}`
        : `${articleFor(disp)} ${disp}`;
    }
    return disp;
  };

  let clause = '';
  if (questions.length > 0 && questions[0] === 'who' && subject === null && verb !== null) {
    clause = `who ${aslVerbPhrase('hesheit', verb, tense, negated, modal)}`;
    if (place) {
      clause += ` ${verb === 'go' && !ASL_BARE_PLACES.has(place) ? 'to ' : ''}${nounText(place)}`;
    }
    if (nouns.length > 0) {
      clause += ` ${nouns.map((n) => nounText(n)).join(' ')}`;
    }
  } else if (isCallImperative) {
    const target = nouns.map((n) => glossMap[n] ?? n).join(' ');
    const callPhrase = target ? `call ${target}` : 'call';
    if (hasPlease && leadingPlease) {
      clause = `please ${callPhrase}`;
      pleaseConsumed = true;
    } else {
      clause = callPhrase;
    }
  } else if (
    subject === null &&
    !hasOnlyNounPlease &&
    (verb !== null || adjs.length > 0 || place !== null || questions.length > 0)
  ) {
    if (nouns.length > 0 && PEOPLE_AND_JOBS.has(nouns[0]) && adjs.length === 0 && verb === null) {
      subject = nouns.shift() ?? null;
    } else if (questions.length > 0 && questions[0] === 'where' && verb === 'go') {
      subject = 'you';
    } else if (possessive !== 'my') {
      subject = 'i';
    }
  }

  if (clause) {
    // Already constructed above
  } else if (questions.length > 0) {
    const qWord = questions[0];
    if (subject && verb) {
      const vp = aslVerbPhrase(subject, verb, tense, negated, modal);
      const subjT = formatAslSubject(subject);
      if (
        /^(am|is|are|was|were|will|can|do|does|did)\s/.test(vp)
      ) {
        const spaceIdx = vp.indexOf(' ');
        const headAux = vp.slice(0, spaceIdx);
        const restV = vp.slice(spaceIdx + 1);
        clause = `${qWord} ${headAux} ${subjT} ${restV}`;
      } else {
        const aux =
          tense === 'past'
            ? 'did'
            : subject === 'i' || subject === 'you' || subject === 'we' || subject === 'they'
              ? 'do'
              : 'does';
        clause = `${qWord} ${aux} ${subjT} ${vp}`;
      }
      if (place) {
        clause += ` ${verb === 'go' && !ASL_BARE_PLACES.has(place) ? 'to ' : ''}${nounText(place)}`;
      }
    } else if (subject && adjs.length > 0) {
      clause = `${qWord} ${aslBe(subject, tense)} ${formatAslSubject(subject)} ${negated ? 'not ' : ''}${adjs.join(' and ')}`;
    } else if (place) {
      clause = `${qWord} is ${nounText(place)}`;
    } else if (nouns.length > 0) {
      clause = `${qWord} is ${nounText(nouns[0])}`;
    } else if (subject) {
      clause = `${qWord} is ${formatAslSubject(subject)}`;
    } else {
      clause = qWord;
    }
  } else if (subject !== null) {
    let subjT = formatAslSubject(subject);
    if (possessive && PEOPLE_AND_JOBS.has(subject)) {
      subjT = `${possessive} ${subjT}`;
    }
    if (verb !== null) {
      let vp: string;
      if (verb === 'finish' && secondVerb !== null) {
        const secIng = ASL_PROGRESSIVE[secondVerb] ?? `${secondVerb}ing`;
        vp = tense !== 'future' ? `finished ${secIng}` : `will finish ${secIng}`;
      } else if (verb === 'finish' && tense === 'present' && !negated && !modal) {
        vp =
          nouns.length === 0 && place === null && adjs.length === 0
            ? `${aslBe(subject, 'present')} finished`
            : 'finished';
      } else {
        vp = aslVerbPhrase(subject, verb, tense, negated, modal);
      }

      const parts = [subjT, vp];
      if (place) {
        if (verb === 'go' && !ASL_BARE_PLACES.has(place)) {
          parts.push(`to ${nounText(place)}`);
        } else {
          parts.push(nounText(place));
        }
      }
      if (nouns.length > 0) {
        if (verb === 'go' && !place) {
          parts.push(`to ${nounText(nouns[0])}`);
          if (nouns.length > 1) {
            parts.push(nouns.slice(1).map((n) => nounText(n)).join(' '));
          }
        } else if (verb === 'callonphone') {
          parts.push(nouns.map((n) => glossMap[n] ?? n).join(' '));
        } else {
          parts.push(nouns.map((n) => nounText(n)).join(' and '));
        }
      }
      if (adjs.length > 0) {
        parts.push(adjs.join(' and '));
      }
      clause = parts.join(' ');
    } else if (adjs.length > 0) {
      const be = aslBe(subject, tense);
      const negT = negated ? 'not ' : '';
      clause = `${subjT} ${be} ${negT}${adjs.join(' and ')}`;
      if (place) {
        clause += ` ${ASL_BARE_PLACES.has(place) ? place : `at ${nounText(place)}`}`;
      }
      if (nouns.length > 0) {
        if (hasPlease) {
          const reqText = nouns.map((n) => glossMap[n] ?? n).join(' and ');
          const reqCap = reqText[0].toUpperCase() + reqText.slice(1);
          clause += `. ${reqCap}, please`;
          pleaseConsumed = true;
        } else {
          clause += `, ${nouns.map((n) => glossMap[n] ?? n).join(' and ')}`;
        }
      }
    } else if (place) {
      const be = aslBe(subject, tense);
      const negT = negated ? 'not ' : '';
      const prep = ASL_BARE_PLACES.has(place) ? '' : 'at ';
      clause = `${subjT} ${be} ${negT}${prep}${nounText(place)}`;
      if (nouns.length > 0) {
        clause += ` ${nouns.map((n) => nounText(n)).join(' ')}`;
      }
    } else if (nouns.length > 0) {
      const be = aslBe(subject, tense);
      const negT = negated ? 'not ' : '';
      const target = nouns[0];
      if (target === 'doctor' || target === 'police' || target === 'teacher') {
        clause = `${subjT} ${be} ${negT}with ${nounText(target)}`;
      } else {
        clause = `${subjT} ${be} ${negT}${nouns.map((n) => nounText(n)).join(' and ')}`;
      }
    } else {
      clause = subjT;
    }
  } else {
    const pieces: string[] = [];
    if (possessive) pieces.push(possessive);
    pieces.push(...adjs);
    pieces.push(...nouns.map((n) => glossMap[n] ?? n));
    if (place) pieces.push(glossMap[place] ?? place);
    clause = pieces.join(' ');
  }

  const timeStr = formatTimePhrase(timeTokens);
  let body = timeStr && clause ? `${timeStr} ${clause}` : timeStr || clause;

  if (hasPlease && !pleaseConsumed) {
    body = body ? `${body}, please` : 'please';
  }

  const partsAll: string[] = [];
  if (openGreetings.length > 0) partsAll.push(openGreetings.join(', '));
  if (body) partsAll.push(body);
  if (closeGreetings.length > 0) partsAll.push(closeGreetings.join(', '));

  let full = partsAll.join(', ');
  if (!full) return '';

  full = full[0].toUpperCase() + full.slice(1);
  const endPunct = questions.length > 0 ? '?' : '.';
  return full.endsWith('.') || full.endsWith('?') || full.endsWith('!')
    ? full
    : `${full}${endPunct}`;
}
