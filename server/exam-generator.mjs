function randomPick(items, usedIds = new Set(), predicate = () => true) {
  const candidates = items.filter((item) => !usedIds.has(item.id) && predicate(item));

  if (candidates.length === 0) {
    return null;
  }

  return candidates[Math.floor(Math.random() * candidates.length)];
}

function markReadiness(passage) {
  return Boolean(passage?.fulltext?.trim());
}

function splitSentences(text, count = 2) {
  return text
    .split(/(?<=[。！？])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .slice(0, count);
}

function allSentences(text) {
  return String(text || "")
    .replace(/\r\n/g, "\n")
    .split(/(?<=[。！？])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);
}

function countOccurrences(text, needle) {
  if (!text || !needle) {
    return 0;
  }

  return String(text).split(needle).length - 1;
}

function isFirstPersonPassage(passage) {
  return countOccurrences(passage?.fulltext, "我") >= 3;
}

function isAuthorNarratorPassage(passage) {
  const text = String(passage?.fulltext || "");
  return isFirstPersonPassage(passage)
    || /(予(?:尝|观|闻|曰|作文|独爱|欲)|吾(?:谁与归|尝|闻|将|爱)|余(?:闻|尝|独爱|既))/u.test(text);
}

function extractClauses(sentence) {
  return String(sentence || "")
    .split(/[，；：]/u)
    .map((part) => part.replace(/[。！？“”‘’（）()]/gu, "").trim())
    .filter(Boolean);
}

function normalizeHintKey(text) {
  return String(text || "").replace(/[，。！？；：、“”‘’（）()《》\s]/gu, "").trim();
}

function uniqueTexts(items) {
  const seen = new Set();
  const unique = [];

  for (const item of items) {
    const text = String(item || "").trim();
    const key = normalizeHintKey(text);

    if (!text || !key || seen.has(key)) {
      continue;
    }

    seen.add(key);
    unique.push(text);
  }

  return unique;
}

function isUsefulHint(text) {
  const value = String(text || "").trim();

  if (!value || value.length < 4 || value.length > 22) {
    return false;
  }

  return ![
    /^(\d+年|\d+月|\d+日)/u,
    /^大清早/u,
    /^后来/u,
    /^最后/u,
    /^于是/u,
    /^此后/u,
    /^结果/u,
    /^从此/u,
    /^因为/u,
    /^由于/u,
    /^据说/u,
    /^听说/u,
    /^如果/u,
    /那一天/u,
    /这一天/u,
    /那个时候/u,
    /这个时候/u
  ].some((pattern) => pattern.test(value));
}

function buildSentenceOrder(sentences) {
  const indexes = [];
  const pushIndex = (index) => {
    if (index >= 0 && index < sentences.length && !indexes.includes(index)) {
      indexes.push(index);
    }
  };

  pushIndex(0);
  pushIndex(Math.floor(sentences.length / 4));
  pushIndex(Math.floor(sentences.length / 2));
  pushIndex(Math.floor(sentences.length * 3 / 4));
  pushIndex(sentences.length - 1);

  for (let index = 0; index < sentences.length; index += 1) {
    pushIndex(index);
  }

  return indexes.map((index) => sentences[index]);
}

function extractHintPool(passage, options = {}) {
  const minLength = options.minLength ?? 4;
  const maxLength = options.maxLength ?? 20;
  const sentences = allSentences(passage?.fulltext);
  const orderedSentences = buildSentenceOrder(sentences);
  const candidates = [];

  for (const sentence of orderedSentences) {
    const cleanSentence = String(sentence || "").replace(/[。！？“”‘’]/gu, "").trim();

    if (
      cleanSentence.length >= Math.max(minLength + 2, 6)
      && cleanSentence.length <= Math.min(maxLength + 10, 28)
      && !cleanSentence.includes("，")
      && isUsefulHint(cleanSentence)
    ) {
      candidates.push(cleanSentence);
    }

    for (const clause of extractClauses(sentence)) {
      if (
        clause.length >= minLength
        && clause.length <= maxLength
        && isUsefulHint(clause)
      ) {
        candidates.push(clause);
      }
    }
  }

  return uniqueTexts(candidates);
}

function pickUnusedHint(candidates, usedKeys, fallback = "") {
  for (const candidate of candidates) {
    const key = normalizeHintKey(candidate);

    if (key && !usedKeys.has(key)) {
      usedKeys.add(key);
      return candidate;
    }
  }

  const fallbackKey = normalizeHintKey(fallback);

  if (fallbackKey && !usedKeys.has(fallbackKey)) {
    usedKeys.add(fallbackKey);
    return fallback;
  }

  return fallback;
}

function extractCompactSentenceHint(passage, options = {}) {
  const minLength = options.minLength ?? 6;
  const maxLength = options.maxLength ?? 24;
  const sentences = options.preferEnd ? [...allSentences(passage?.fulltext)].reverse() : allSentences(passage?.fulltext);

  for (const sentence of sentences) {
    const cleanSentence = String(sentence || "").replace(/[。！？“”‘’]/gu, "").trim();

    if (
      cleanSentence.length >= minLength
      && cleanSentence.length <= maxLength
      && isUsefulHint(cleanSentence)
    ) {
      return cleanSentence;
    }
  }

  return extractHintPool(passage, { minLength, maxLength })[0] || "";
}

function extractRepresentativeClause(passage, preferredIndex = 0) {
  const sentences = allSentences(passage?.fulltext);
  const ordered = preferredIndex > 0
    ? [...sentences.slice(preferredIndex), ...sentences.slice(0, preferredIndex)]
    : sentences;

  for (const sentence of ordered) {
    for (const clause of extractClauses(sentence)) {
      if (clause.length >= 4 && clause.length <= 18) {
        return clause;
      }
    }
  }

  return "";
}

function extractTitleHint(passage) {
  const title = String(passage?.title || "").trim();

  if (!title || title.length > 14) {
    return "";
  }

  return title;
}

function extractPersonHint(passage) {
  if (isAuthorNarratorPassage(passage)) {
    return "作者";
  }

  const text = String(passage?.fulltext || "");
  const invalidCandidates = ["用近年", "近年的", "由于", "因为", "所以", "这个", "那个", "一种", "一些"];
  const personPatterns = [
    /([一-龥]{2,4})(?=说|想到|认为|觉得|感到|决定|来到|回到|离开|发现|看见|听见|照顾|帮助|坚持|写道|问道|回答|任教|调任)/u,
    /(母亲|父亲|祖父|祖母|爷爷|奶奶|外婆|外公|老师|校长|同学|孩子|麻婶|马兰花|朱东润|孙傅|王选)/u
  ];

  for (const pattern of personPatterns) {
    const match = text.match(pattern);

    if (match?.[1] && !invalidCandidates.some((candidate) => match[1].includes(candidate))) {
      return match[1];
    }
  }

  return "文中的主要人物";
}

function extractEmotionHint(passage) {
  const emotions = ["感动", "难过", "后悔", "惭愧", "怀念", "敬佩", "忧愁", "担心", "惊讶", "悲伤", "喜悦"];
  const text = String(passage?.fulltext || "");

  return emotions.find((emotion) => text.includes(emotion)) || "";
}

function extractIssueHint(passage) {
  const titleHint = extractTitleHint(passage);

  if (titleHint) {
    return titleHint;
  }

  return extractRepresentativeClause(passage);
}

function makeQuote(text) {
  return text ? `“${text}”` : "";
}

function formatExperienceLabel(personHint) {
  return personHint === "作者" ? "自己的经历" : `${personHint}的经历`;
}

function formatExperienceQuestion(personHint) {
  return personHint === "作者" ? "文章主要讲述了作者的什么经历？" : `文章主要讲述了${personHint}的什么经历？`;
}

function formatQuestionSubject(personHint) {
  return personHint === "作者" ? "作者" : personHint;
}

function extractOutcomeHint(passage) {
  const text = String(passage?.fulltext || "").replace(/\r\n/g, "\n").trim();
  const markers = ["终于", "后来", "结果", "最后", "从此", "此后", "于是", "最终"];
  const outcomeVerbs = ["我", "成为", "决定", "离开", "回到", "发现", "明白", "知道", "得到", "失去", "调任", "任教", "完成", "坚持", "放弃", "接受", "拒绝", "改变", "相遇", "分开", "成功", "失败", "离世"];
  const preferFirstPerson = isFirstPersonPassage(passage);

  if (!text) {
    return "";
  }

  const sentences = text
    .split(/(?<=[。！？])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  for (const sentence of [...sentences].reverse()) {
    if (!markers.some((marker) => sentence.includes(marker))) {
      continue;
    }

    const clause = sentence
      .split(/[，；：]/u)
      .map((part) => part.replace(/[。！？]/gu, "").trim())
      .filter(Boolean)
      .pop();

    if (
      clause
      && clause.length >= 6
      && clause.length <= 24
      && (!preferFirstPerson || clause.includes("我"))
      && outcomeVerbs.some((verb) => clause.includes(verb))
    ) {
      return clause;
    }
  }

  return "";
}

function extractStartHint(passage) {
  const text = String(passage?.fulltext || "").replace(/\r\n/g, "\n").trim();
  const preferFirstPerson = isFirstPersonPassage(passage);

  if (!text) {
    return "";
  }

  const sentences = text
    .split(/(?<=[。！？])/u)
    .map((sentence) => sentence.trim())
    .filter(Boolean);

  for (const sentence of sentences) {
    const clause = sentence
      .split(/[，；：]/u)
      .map((part) => part.replace(/[。！？“”‘’]/gu, "").trim())
      .filter(Boolean)
      .find((part) => part.length >= 6 && part.length <= 24 && (!preferFirstPerson || part.includes("我")));

    if (clause) {
      return clause;
    }
  }

  return "";
}

function buildSummaryPrompt(passage) {
  const subject = isFirstPersonPassage(passage) ? "作者" : "文中人物";
  const startHint = extractStartHint(passage);
  const outcomeHint = extractOutcomeHint(passage);

  if (startHint && outcomeHint && startHint !== outcomeHint) {
    return `阅读下面的文章，概述${subject}从“${startHint}”到“${outcomeHint}”的经过与结果。答案以118至120字为宜，不可多于120字，并必须注明字数。`;
  }

  if (outcomeHint) {
    return `阅读下面的文章，概述${subject}最终“${outcomeHint}”的前因后果或事情始末。答案以118至120字为宜，不可多于120字，并必须注明字数。`;
  }

  if (startHint) {
    return `阅读下面的文章，概述${subject}围绕“${startHint}”所经历的事情始末及最后结果。答案以118至120字为宜，不可多于120字，并必须注明字数。`;
  }

  return `阅读下面的文章，概述${subject}在文中的经历过程及最终结果。答案以118至120字为宜，不可多于120字，并必须注明字数。`;
}

const QUESTION_LABELS = ["（一）", "（二）", "（三）", "（四）", "（五）", "（六）", "（七）"];
const CLASSICAL_EXPLAIN_TERMS = ["乃", "遂", "之", "其", "而", "既"];

function createQuestion({ label, marks, prompt, difficulty, answer = "" }) {
  return {
    label,
    marks,
    prompt,
    difficulty,
    answer
  };
}

function createQuestionList(specs) {
  return specs.map((spec, index) =>
    createQuestion({
      label: QUESTION_LABELS[index],
      ...spec
    })
  );
}

function sumQuestionMarks(questions) {
  return questions.reduce((sum, question) => sum + question.marks, 0);
}

function countDifficulty(questions) {
  return questions.reduce(
    (accumulator, question) => {
      const level = question.difficulty || "medium";
      accumulator[level] = (accumulator[level] || 0) + 1;
      return accumulator;
    },
    { low: 0, medium: 0, high: 0 }
  );
}

function pickClassicalExplainTerm(passage) {
  const text = String(passage?.fulltext || "");
  return CLASSICAL_EXPLAIN_TERMS.find((term) => text.includes(term)) || "";
}

function buildSummarySection(passage) {
  const ready = markReadiness(passage);
  const prompt = buildSummaryPrompt(passage);
  const questions = createQuestionList([
    {
      marks: 20,
      prompt,
      difficulty: "high"
    }
  ]);

  return {
    number: 1,
    category: "概述",
    group: "甲组",
    sectionLabel: "现代文",
    totalMarks: sumQuestionMarks(questions),
    ready,
    passage,
    prompt,
    questions
  };
}

function buildNarrativeSection(number, passage) {
  const personHint = formatQuestionSubject(extractPersonHint(passage));
  const hintPool = extractHintPool(passage, { minLength: 4, maxLength: 18 });
  const usedHints = new Set();
  const openingHint = pickUnusedHint(
    [extractCompactSentenceHint(passage, { minLength: 6, maxLength: 20 }), ...hintPool],
    usedHints
  );
  const reasonHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 1) || extractRepresentativeClause(passage));
  const causeHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 2) || reasonHint);
  const meaningHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 3) || causeHint);
  const qualityHint = pickUnusedHint([...hintPool].reverse(), usedHints, extractRepresentativeClause(passage, 4) || causeHint);
  const emotionHint = extractEmotionHint(passage);
  const questions = createQuestionList([
    {
      marks: 2,
      difficulty: "low",
      prompt: emotionHint
        ? `为什么${personHint}会感到${emotionHint}？`
        : `为什么${personHint}会经历${makeQuote(reasonHint) || "这件事"}？`
    },
    {
      marks: 3,
      difficulty: "low",
      prompt: `写出导致${personHint}经历${makeQuote(causeHint) || "这件事"}的两个原因。`
    },
    {
      marks: 3,
      difficulty: "low",
      prompt: personHint === "作者" ? "简述作者经历这件事的经过。" : `简述${personHint}经历这件事的经过。`
    },
    {
      marks: 4,
      difficulty: "medium",
      prompt: meaningHint ? `文中${makeQuote(meaningHint)}表达什么含义？` : "文中这句话表达什么含义？"
    },
    {
      marks: 4,
      difficulty: "medium",
      prompt: openingHint ? `文章开头写${makeQuote(openingHint)}，对表现${personHint}的经历有什么作用？` : "文章开头这样写有什么作用？"
    },
    {
      marks: 4,
      difficulty: "low",
      prompt: `从${makeQuote(qualityHint) || "这件事"}可以看出${personHint}具有什么品质？`
    },
    {
      marks: 5,
      difficulty: "high",
      prompt: `作者通过${formatExperienceLabel(personHint)}想说明什么道理？`
    }
  ]);

  return {
    number,
    category: "现代文理解",
    group: "甲组",
    sectionLabel: "现代文",
    totalMarks: sumQuestionMarks(questions),
    ready: markReadiness(passage),
    passage,
    prompt: "阅读下面的文章，然后回答问题。",
    questions
  };
}

function buildThinkingSection(number, passage) {
  const isArgumentative = ["论说文", "说明文"].includes(passage.genre);
  const issueHint = extractIssueHint(passage);
  const hintPool = extractHintPool(passage, { minLength: 4, maxLength: 22 });
  const usedHints = new Set();
  const aspectHint = pickUnusedHint(hintPool, usedHints, issueHint);
  const featureHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 1) || issueHint);
  const structureHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 2) || featureHint);
  const viewHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 3) || featureHint);
  const importanceHint = pickUnusedHint(hintPool, usedHints, extractRepresentativeClause(passage, 4) || viewHint);
  const personHint = formatQuestionSubject(extractPersonHint(passage));
  const emotionHint = extractEmotionHint(passage);
  const questions = isArgumentative
    ? createQuestionList([
        {
          marks: 2,
          difficulty: "low",
          prompt: `作者在文中怎样评价${makeQuote(aspectHint) || "这一现象"}？`
        },
        {
          marks: 3,
          difficulty: "low",
          prompt: `写出${makeQuote(featureHint) || makeQuote(issueHint) || "文中谈到的对象"}的两个特点。`
        },
        {
          marks: 3,
          difficulty: "low",
          prompt: `本文主要说明了什么内容？`
        },
        {
          marks: 4,
          difficulty: "medium",
          prompt: structureHint ? `文章写到${makeQuote(structureHint)}，这样写有什么作用？` : "这一段在文章中有什么作用？"
        },
        {
          marks: 4,
          difficulty: "medium",
          prompt: `作者借${makeQuote(viewHint) || makeQuote(issueHint) || "这一现象"}说明了什么看法？`
        },
        {
          marks: 4,
          difficulty: "high",
          prompt: `作者为什么重视${makeQuote(importanceHint) || makeQuote(issueHint) || "这件事"}？`
        },
        {
          marks: 5,
          difficulty: "high",
          prompt: "这篇文章带给读者什么启发？"
        }
      ])
    : createQuestionList([
        {
          marks: 2,
          difficulty: "low",
          prompt: emotionHint
            ? `为什么${personHint}会感到${emotionHint}？`
            : `为什么${personHint}会有这样的感受？`
        },
        {
          marks: 3,
          difficulty: "low",
          prompt: `从文中看，${personHint}有哪些特点？`
        },
        {
          marks: 3,
          difficulty: "low",
          prompt: `简述文章围绕${makeQuote(issueHint) || "这件事"}写了什么内容。`
        },
        {
          marks: 4,
          difficulty: "medium",
          prompt: quoteHint ? `文章写到${makeQuote(quoteHint)}，这样写有什么作用？` : "这一段在文章中有什么作用？"
        },
        {
          marks: 4,
          difficulty: "medium",
          prompt: `作者借${makeQuote(issueHint) || "文中的经历"}表达怎样的情感？`
        },
        {
          marks: 4,
          difficulty: "high",
          prompt: `作者为什么先写${makeQuote(extractRepresentativeClause(passage)) || "前面的内容"}，再写后面的内容？`
        },
        {
          marks: 5,
          difficulty: "high",
          prompt: `作者想借${makeQuote(issueHint) || "这篇文章"}告诉读者什么？`
        }
      ]);

  return {
    number,
    category: "现代文理解",
    group: "甲组",
    sectionLabel: "现代文",
    totalMarks: sumQuestionMarks(questions),
    ready: markReadiness(passage),
    passage,
    prompt: "阅读下面的文章，然后回答问题。",
    questions
  };
}

function buildClassicalSection(passage) {
  const ready = markReadiness(passage);
  const translationPrompts = ready ? splitSentences(passage.fulltext, 2) : [];
  const personHint = formatQuestionSubject(extractPersonHint(passage)) || "文中人物";
  const usesAuthorFocus = personHint === "作者";
  const meaningSentence = extractCompactSentenceHint(passage, { minLength: 6, maxLength: 22, preferEnd: true });
  const questions = createQuestionList([
    {
      marks: 3,
      difficulty: "low",
      prompt: meaningSentence ? `文中${makeQuote(meaningSentence)}一句是什么意思？` : "写出文中一句话的意思。"
    },
    {
      marks: 3,
      difficulty: "low",
      prompt: usesAuthorFocus ? "这段文字说明了作者怎样的思想境界？" : `这段文字借${personHint}的经历说明什么道理？`
    },
    {
      marks: 4,
      difficulty: "medium",
      prompt: usesAuthorFocus ? "从文中看，作者具有什么胸襟？" : `从文中看，${personHint}具有什么品质？`
    },
    {
      marks: 5,
      difficulty: "high",
      prompt:
        translationPrompts.length > 0
          ? `把下列句子翻译成现代汉语：${translationPrompts.join(" / ")}`
          : "把下列句子翻译成现代汉语。"
    }
  ]);

  return {
    number: 4,
    category: "文言文理解",
    group: "乙组",
    sectionLabel: "古代诗文",
    totalMarks: sumQuestionMarks(questions),
    ready,
    passage,
    prompt: "阅读下面的文言文，然后回答问题。",
    questions
  };
}

function buildPoetrySection(passage) {
  const ready = markReadiness(passage);
  const lines = ready ? passage.fulltext.split("\n").filter(Boolean) : [];
  const questions = createQuestionList([
    {
      marks: 3,
      difficulty: "low",
      prompt: lines.length > 0 ? `诗句“${lines[0]}”描写了怎样的景象？` : "诗中描写了怎样的景象？"
    },
    {
      marks: 3,
      difficulty: "low",
      prompt: lines.length > 1 ? `诗句“${lines[1]}”表达了诗人怎样的情感？` : "诗人表达了怎样的情感？"
    },
    {
      marks: 4,
      difficulty: "medium",
      prompt: lines.length > 0 ? `诗句“${lines[0]}”运用了什么表现手法？` : "诗句运用了什么表现手法？"
    },
    {
      marks: 5,
      difficulty: "medium",
      prompt: "这首诗寄托了诗人怎样的志趣或感慨？"
    }
  ]);

  return {
    number: 5,
    category: "古诗词理解",
    group: "乙组",
    sectionLabel: "古代诗文",
    totalMarks: sumQuestionMarks(questions),
    ready,
    passage,
    prompt: "阅读下面的诗歌，然后回答问题。",
    questions
  };
}

function createPlaceholderPassage(title, genre) {
  return {
    id: null,
    title,
    author: "待补充",
    source: "待补充",
    fulltext: "",
    genre
  };
}

function buildMeta(sections) {
  const modernMarks = sections
    .filter((section) => section.group === "甲组")
    .reduce((sum, section) => sum + section.totalMarks, 0);
  const classicalMarks = sections
    .filter((section) => section.group === "乙组")
    .reduce((sum, section) => sum + section.totalMarks, 0);
  const difficultyProfile = sections.reduce(
    (accumulator, section) => {
      const counts = countDifficulty(section.questions);
      accumulator.low += counts.low;
      accumulator.medium += counts.medium;
      accumulator.high += counts.high;
      return accumulator;
    },
    { low: 0, medium: 0, high: 0 }
  );
  const questionCount = sections.reduce((sum, section) => sum + section.questions.length, 0);

  return {
    titleZh: "SPM 华文试卷二",
    titleMs: "BAHASA CINA KERTAS 2",
    generatedAt: new Date().toISOString(),
    totalMarks: modernMarks + classicalMarks,
    modernMarks,
    classicalMarks,
    questionCount,
    difficultyProfile
  };
}

export function generateExam(passages) {
  const modern = passages.filter((passage) => ["记叙文", "说明文", "论说文"].includes(passage.genre));
  const modernReady = modern.filter(markReadiness);
  const classical = passages.filter((passage) => passage.genre === "古文" && markReadiness(passage));
  const poetry = passages.filter((passage) => passage.genre === "诗歌" && markReadiness(passage));

  const usedIds = new Set();
  const summary = randomPick(modernReady, usedIds, (item) => item.genre === "记叙文" && isFirstPersonPassage(item))
    || randomPick(modernReady, usedIds, (item) => item.genre === "记叙文")
    || randomPick(modern, usedIds, (item) => item.genre === "记叙文" && isFirstPersonPassage(item))
    || randomPick(modern, usedIds, (item) => item.genre === "记叙文");

  if (summary?.id) {
    usedIds.add(summary.id);
  }

  const narrative = randomPick(modernReady, usedIds, (item) => item.genre === "记叙文")
    || randomPick(modern, usedIds, (item) => item.genre === "记叙文")
    || randomPick(modern, usedIds);

  if (narrative?.id) {
    usedIds.add(narrative.id);
  }

  const reflective = randomPick(modernReady, usedIds, (item) => ["论说文", "说明文"].includes(item.genre))
    || randomPick(modernReady, usedIds)
    || randomPick(modern, usedIds, (item) => ["论说文", "说明文"].includes(item.genre))
    || randomPick(modern, usedIds);

  const sections = [
    buildSummarySection(summary ?? createPlaceholderPassage("待导入现代文全文", "记叙文")),
    buildNarrativeSection(2, narrative ?? createPlaceholderPassage("待导入现代文全文", "记叙文")),
    buildThinkingSection(3, reflective ?? createPlaceholderPassage("待导入现代文全文", "论说文")),
    buildClassicalSection(randomPick(classical, new Set()) ?? createPlaceholderPassage("待补古文题库", "古文")),
    buildPoetrySection(randomPick(poetry, new Set()) ?? createPlaceholderPassage("待补诗歌题库", "诗歌"))
  ];

  const missingSections = sections
    .filter((section) => !section.ready)
    .map((section) => ({
      number: section.number,
      category: section.category,
      title: section.passage.title
    }));

  return {
    meta: buildMeta(sections),
    readiness: {
      ready: missingSections.length === 0,
      missingSections
    },
    sections
  };
}
