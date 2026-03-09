import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";
import OpenAI from "openai";
import { z } from "zod";
import { zodTextFormat } from "openai/helpers/zod";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DEFAULT_QUESTION_MODEL = "gpt-5.1";
const DEFAULT_ANSWER_MODEL = "gpt-5.1";
const MAX_PASSAGE_CHARS = 8200;
const SUMMARY_FORBIDDEN_PHRASES = ["某个结果", "某种结果", "某件事", "某个事件", "某段经历"];
const SUMMARY_MARKERS = ["118至120字", "120字", "注明字数"];
const MODERN_CORE_FRAGMENTS = ["根据文章", "根据第", "根据文章内容", "文中", "概括", "文章开头", "文章结尾", "这一段", "作者", "这篇文章"];
const CLASSICAL_CORE_FRAGMENTS = ["文中", "一句", "句子", "含义", "意思", "翻译", "把下列句子翻译成现代汉语", "这段文字说明什么道理", "文中人物", "作者通过这个故事"];
const POETRY_CORE_FRAGMENTS = ["诗中", "诗句", "诗人", "这首诗"];
const GENERIC_KEYWORDS = new Set([
  "根据文章", "根据文章内容", "根据段落", "文章", "作者", "文中", "这篇文章", "这段文字",
  "什么", "怎样", "为什么", "如何", "指出", "写出", "简述", "概括", "说明", "表达",
  "作用", "含义", "意思", "看法", "情感", "品质", "特点", "原因", "中心思想", "启发",
  "景象", "气氛", "修辞手法", "表现手法", "表达效果", "现代汉语", "翻译", "句子",
  "诗句", "诗人", "经历", "事情", "问题", "对象", "内容", "道理"
]);
const MODERN_STYLE_GUIDE = [
  "根据文章，作者为什么……？",
  "根据第X段，……的原因是什么？",
  "根据文章内容，指出……的两个原因。",
  "文中“XXX”指什么？",
  "文中“XXX”有什么含义？",
  "文章开头有什么作用？",
  "文章结尾有什么作用？",
  "作者对……有什么看法？",
  "作者表达怎样的情感？",
  "概括第X段的主要内容。",
  "文章主要讲述什么事情？",
  "作者通过这个故事说明什么道理？"
];
const CLASSICAL_STYLE_GUIDE = [
  "文中“X”一句是什么意思？",
  "写出文中某一句话的意思。",
  "翻译下列句子。",
  "把下列句子翻译成现代汉语。",
  "这段文字说明什么道理？",
  "文中人物为什么这样做？",
  "文中人物有什么品质？"
];
const POETRY_STYLE_GUIDE = [
  "诗中描写怎样的景象？",
  "诗句营造怎样的气氛？",
  "诗人表达什么情感？",
  "诗人借景抒发什么情感？",
  "诗句运用了什么修辞手法？",
  "诗句运用了什么表现手法？",
  "诗句有什么表达效果？",
  "这首诗的中心思想是什么？"
];

for (const filename of [".env.local", ".env"]) {
  const envPath = resolve(ROOT, filename);

  if (existsSync(envPath)) {
    dotenv.config({ path: envPath, override: false });
  }
}

const aiPromptSchema = z.object({
  prompt: z.string().min(1),
  evidence: z.array(z.string().min(2)).min(1)
});

const aiAnswerSchema = z.object({
  answer: z.string().min(1),
  evidence: z.array(z.string().min(2)).min(1)
});

const aiPromptExamSchema = z.object({
  sections: z.array(
    z.object({
      number: z.number().int().positive(),
      questions: z.array(aiPromptSchema).min(1)
    })
  ).min(1)
});

const aiAnswerExamSchema = z.object({
  sections: z.array(
    z.object({
      number: z.number().int().positive(),
      questions: z.array(aiAnswerSchema).min(1)
    })
  ).min(1)
});

const aiSingleQuestionSchema = z.object({
  prompt: z.string().min(1),
  evidence: z.array(z.string().min(2)).min(1)
});

let client;
let cachedApiKey = "";

function getApiKey() {
  return process.env.OPENAI_API_KEY?.trim() || "";
}

function getModelName() {
  return process.env.OPENAI_MODEL?.trim() || DEFAULT_QUESTION_MODEL;
}

function getQuestionModelName() {
  return process.env.OPENAI_MODEL_QUESTIONS?.trim()
    || process.env.OPENAI_MODEL_QUESTION?.trim()
    || getModelName();
}

function getAnswerModelName() {
  return process.env.OPENAI_MODEL_ANSWERS?.trim()
    || process.env.OPENAI_MODEL_ANSWER?.trim()
    || process.env.OPENAI_MODEL?.trim()
    || DEFAULT_ANSWER_MODEL;
}

function getRegenerateModelName() {
  return process.env.OPENAI_MODEL_REGENERATE?.trim()
    || process.env.OPENAI_MODEL_QUESTIONS?.trim()
    || process.env.OPENAI_MODEL_QUESTION?.trim()
    || getModelName();
}

function getClient() {
  const apiKey = getApiKey();

  if (!apiKey) {
    return null;
  }

  if (!client || cachedApiKey !== apiKey) {
    client = new OpenAI({ apiKey });
    cachedApiKey = apiKey;
  }

  return client;
}

function normalizeText(text) {
  return String(text || "").replace(/\r\n/g, "\n").trim();
}

function normalizeForMatch(text) {
  return String(text || "").replace(/\s+/g, "").trim();
}

function clipPassage(fulltext) {
  const normalized = normalizeText(fulltext);

  if (normalized.length <= MAX_PASSAGE_CHARS) {
    return normalized;
  }

  const head = normalized.slice(0, 5600).trim();
  const tail = normalized.slice(-1600).trim();
  return `${head}\n\n[原文过长，已节选首尾部分供命题]\n\n${tail}`;
}

function isEvidenceSupported(passageText, evidence) {
  const base = normalizeForMatch(passageText);

  if (!base) {
    return false;
  }

  const snippets = (evidence ?? [])
    .map((item) => normalizeForMatch(item))
    .filter((item) => item.length >= 2);

  if (snippets.length === 0) {
    return false;
  }

  return snippets.every((snippet) => base.includes(snippet));
}

function promptReferencesEvidence(prompt, evidence) {
  const normalizedPrompt = normalizeForMatch(prompt);

  if (!normalizedPrompt) {
    return false;
  }

  const fragments = (evidence ?? [])
    .flatMap((item) =>
      String(item || "")
        .split(/[，。！？；：、“”‘’（）()《》\s]/u)
        .map((part) => normalizeForMatch(part))
        .filter((part) => part.length >= 2)
    );

  return fragments.some((fragment) => normalizedPrompt.includes(fragment));
}

function isSummaryAnswerValid(answer) {
  const raw = String(answer || "");
  const plain = raw
    .replace(/\[\d+\]/g, "")
    .replace(/（共\d+字）/g, "")
    .replace(/字数[:：]?\d+/g, "")
    .replace(/\s+/g, "");

  return plain.length > 0 && plain.length <= 120 && raw.includes("字");
}

function isSpecificSummaryPrompt(prompt) {
  const text = normalizeText(prompt).replace(/\s+/g, "");

  if (text.length < 24) {
    return false;
  }

  return !SUMMARY_FORBIDDEN_PHRASES.some((phrase) => text.includes(phrase));
}

function includesSummaryMarker(prompt) {
  const text = normalizeText(prompt).replace(/\s+/g, "");
  return SUMMARY_MARKERS.some((marker) => text.includes(marker));
}

function canonicalizePrompt(prompt) {
  return normalizeText(prompt)
    .replace(/根据文章内容/gu, "根据文章")
    .replace(/根据第[一二三四五六七八九十百千万\d]+[段节]/gu, "根据段落")
    .replace(/作者在文中/gu, "作者")
    .replace(/这篇文章/gu, "文章")
    .replace(/“[^”]{1,20}”/gu, "“引文”")
    .replace(/[，。！？；：、“”‘’（）()《》\s]/gu, "");
}

function extractPromptOpener(prompt) {
  const raw = normalizeText(prompt)
    .replace(/“[^”]{1,20}”/gu, "“引文”")
    .split(/[，。！？；：]/u)[0]
    .trim();

  return raw
    .replace(/根据文章内容/gu, "根据文章")
    .replace(/根据第[一二三四五六七八九十百千万\d]+[段节]/gu, "根据段落")
    .replace(/作者在文中/gu, "作者")
    .slice(0, 8);
}

function extractPromptType(prompt) {
  const text = normalizeText(prompt);

  if (/翻译|现代汉语/u.test(text)) return "translation";
  if (/什么含义|指什么|意思/u.test(text)) return "meaning";
  if (/作用|表达效果/u.test(text)) return "role";
  if (/为什么|原因/u.test(text)) return "reason";
  if (/情感|感受|心情/u.test(text)) return "emotion";
  if (/品质/u.test(text)) return "quality";
  if (/特点/u.test(text)) return "trait";
  if (/看法|评价|看待/u.test(text)) return "opinion";
  if (/中心思想|主旨|启发|道理/u.test(text)) return "theme";
  if (/景象|气氛/u.test(text)) return "imagery";
  if (/修辞手法|表现手法|手法/u.test(text)) return "technique";
  if (/概括|简述|经过|主要讲述/u.test(text)) return "summary";

  return "";
}

function extractQuotedTerms(prompt) {
  return [...new Set(
    Array.from(String(prompt || "").matchAll(/“([^”]{2,20})”/gu))
      .map((match) => normalizeForMatch(match[1]))
      .filter(Boolean)
  )];
}

function extractPromptKeywords(prompt) {
  const quoted = extractQuotedTerms(prompt);
  const rawWords = String(prompt || "")
    .replace(/“[^”]{1,20}”/gu, " ")
    .match(/[\u4e00-\u9fff]{2,8}/gu) || [];
  const words = rawWords
    .map((word) => word.trim())
    .filter((word) => word && !GENERIC_KEYWORDS.has(word));

  return [...new Set([...quoted, ...words])];
}

function countSharedKeywords(leftPrompt, rightPrompt) {
  const rightKeywords = new Set(extractPromptKeywords(rightPrompt));
  return extractPromptKeywords(leftPrompt).filter((keyword) => rightKeywords.has(keyword)).length;
}

function arePromptsTooSimilar(leftPrompt, rightPrompt) {
  if (canonicalizePrompt(leftPrompt) === canonicalizePrompt(rightPrompt)) {
    return true;
  }

  const leftQuoted = extractQuotedTerms(leftPrompt);
  const rightQuoted = new Set(extractQuotedTerms(rightPrompt));

  if (leftQuoted.some((keyword) => rightQuoted.has(keyword))) {
    return true;
  }

  const sharedKeywords = countSharedKeywords(leftPrompt, rightPrompt);
  const sameType = extractPromptType(leftPrompt) && extractPromptType(leftPrompt) === extractPromptType(rightPrompt);
  const sameOpener = extractPromptOpener(leftPrompt) && extractPromptOpener(leftPrompt) === extractPromptOpener(rightPrompt);

  if (sameType && sharedKeywords > 0) {
    return true;
  }

  if (sameOpener && sharedKeywords > 0) {
    return true;
  }

  return sharedKeywords >= 2;
}

function hasDuplicateQuestionPatterns(prompts) {
  const openerCounts = new Map();
  const keywordCounts = new Map();
  const quotedTermCounts = new Map();

  for (const prompt of prompts) {
    const opener = extractPromptOpener(prompt);

    if (opener) {
      openerCounts.set(opener, (openerCounts.get(opener) || 0) + 1);

      if ((openerCounts.get(opener) || 0) > 2) {
        return true;
      }
    }

    for (const keyword of extractPromptKeywords(prompt).filter((item) => item.length >= 4)) {
      keywordCounts.set(keyword, (keywordCounts.get(keyword) || 0) + 1);

      if ((keywordCounts.get(keyword) || 0) > 2) {
        return true;
      }
    }

    for (const term of extractQuotedTerms(prompt)) {
      quotedTermCounts.set(term, (quotedTermCounts.get(term) || 0) + 1);

      if ((quotedTermCounts.get(term) || 0) > 1) {
        return true;
      }
    }
  }

  for (let index = 0; index < prompts.length; index += 1) {
    for (let cursor = index + 1; cursor < prompts.length; cursor += 1) {
      if (arePromptsTooSimilar(prompts[index], prompts[cursor])) {
        return true;
      }
    }
  }

  return false;
}

function isPromptValidForSection(section, prompt) {
  const text = normalizeText(prompt);

  if (!text) {
    return false;
  }

  if (section.number === 1) {
    return isSpecificSummaryPrompt(text) && includesSummaryMarker(text);
  }

  if (includesSummaryMarker(text)) {
    return false;
  }

  const fragments = section.passage.genre === "古文"
    ? CLASSICAL_CORE_FRAGMENTS
    : section.passage.genre === "诗歌"
      ? POETRY_CORE_FRAGMENTS
      : MODERN_CORE_FRAGMENTS;

  return fragments.some((fragment) => text.includes(fragment));
}

function buildStyleGuide(section) {
  if (section.number === 1) {
    return [
      "概述题格式：阅读下面的文章，概述作者或文中人物经历某件事后最终面对某个具体结果的前因后果或事情始末。答案以118至120字为宜，不可多于120字，并必须注明字数。",
      "概述题必须围绕原文里的具体事件和结果，不得泛泛谈主旨，不得写成普通理解题。"
    ].join("\n");
  }

  if (section.passage.genre === "古文") {
    return `文言文题型请优先采用这些 SPM 问法：${CLASSICAL_STYLE_GUIDE.join("；")}`;
  }

  if (section.passage.genre === "诗歌") {
    return `古诗词题型请优先采用这些 SPM 问法：${POETRY_STYLE_GUIDE.join("；")}`;
  }

  return `现代文题型请优先采用这些 SPM 问法：${MODERN_STYLE_GUIDE.join("；")}`;
}

function isQuestionPromptValid(section, questionIndex, prompt) {
  if (!isPromptValidForSection(section, prompt)) {
    return false;
  }

  const text = normalizeText(prompt);
  const isClassicalFirstQuestion = section.number === 4 && questionIndex === 0;
  const isClassicalLastQuestion = section.number === 4 && questionIndex === section.questions.length - 1;

  if (isClassicalFirstQuestion) {
    const asksSentenceMeaning = /一句|句子|含义|什么意思|意思/u.test(text);
    const asksWordMeaning = /词语|字词|解释文中/u.test(text) && !asksSentenceMeaning;

    if (!asksSentenceMeaning || asksWordMeaning) {
      return false;
    }
  }

  if (isClassicalLastQuestion) {
    return text.includes("翻译") || text.includes("现代汉语");
  }

  if (section.number === 4 && text.includes("翻译")) {
    return false;
  }

  return true;
}

function recalculateExam(exam) {
  const sections = exam.sections.map((section) => ({
    ...section,
    totalMarks: section.questions.reduce((sum, question) => sum + question.marks, 0)
  }));
  const modernMarks = sections
    .filter((section) => section.group === "甲组")
    .reduce((sum, section) => sum + section.totalMarks, 0);
  const classicalMarks = sections
    .filter((section) => section.group === "乙组")
    .reduce((sum, section) => sum + section.totalMarks, 0);
  const difficultyProfile = sections.reduce(
    (accumulator, section) => {
      for (const question of section.questions) {
        const difficulty = question.difficulty || "medium";
        accumulator[difficulty] = (accumulator[difficulty] || 0) + 1;
      }

      return accumulator;
    },
    { low: 0, medium: 0, high: 0 }
  );
  const questionCount = sections.reduce((sum, section) => sum + section.questions.length, 0);

  return {
    ...exam,
    meta: {
      ...exam.meta,
      totalMarks: modernMarks + classicalMarks,
      modernMarks,
      classicalMarks,
      questionCount,
      difficultyProfile
    },
    sections
  };
}

function createGenerationState(stage, model) {
  return {
    provider: "OpenAI",
    model,
    configured: Boolean(getApiKey()),
    stage,
    usedAi: false,
    generatedSectionNumbers: [],
    fallbackReason: null
  };
}

function buildSectionPayload(section, options = {}) {
  return {
    number: section.number,
    category: section.category,
    group: section.group,
    genre: section.passage.genre,
    title: section.passage.title,
    author: section.passage.author,
    sectionInstruction: section.prompt,
    questions: section.questions.map((question) => ({
      label: question.label,
      marks: question.marks,
      difficulty: question.difficulty,
      prompt: question.prompt,
      answer: options.includeAnswers ? question.answer : undefined
    })),
    fulltext: clipPassage(section.passage.fulltext)
  };
}

function buildQuestionPayload(exam) {
  return {
    paper: "SPM 华文试卷二",
    curriculum: "马来西亚 KSSM 华文中四与中五",
    language: "简体中文",
    totalMarks: exam.meta.totalMarks,
    difficultyTarget: "低、中、高难度比例约为5:3:2",
    difficultyProfile: exam.meta.difficultyProfile,
    sections: exam.sections
      .filter((section) => section.ready)
      .map((section) => buildSectionPayload(section))
  };
}

function buildAnswerPayload(exam) {
  return {
    paper: "SPM 华文试卷二",
    curriculum: "马来西亚 KSSM 华文中四与中五",
    language: "简体中文",
    totalMarks: exam.meta.totalMarks,
    difficultyTarget: "低、中、高难度比例约为5:3:2",
    difficultyProfile: exam.meta.difficultyProfile,
    sections: exam.sections
      .filter((section) => section.ready)
      .map((section) => buildSectionPayload(section))
  };
}

function buildSingleQuestionPayload(exam, sectionNumber, questionIndex) {
  const section = exam.sections.find((item) => item.number === sectionNumber);
  const question = section?.questions?.[questionIndex];

  if (!section || !question) {
    return null;
  }

  return {
    paper: "SPM 华文试卷二",
    curriculum: "马来西亚 KSSM 华文中四与中五",
    language: "简体中文",
    target: {
      sectionNumber,
      sectionCategory: section.category,
      group: section.group,
      genre: section.passage.genre,
      marks: question.marks,
      difficulty: question.difficulty,
      label: question.label,
      currentPrompt: question.prompt
    },
    sectionInstruction: section.prompt,
    siblingQuestions: section.questions
      .map((item, index) => ({
        index,
        label: item.label,
        marks: item.marks,
        prompt: item.prompt
      }))
      .filter((item) => item.index !== questionIndex),
    title: section.passage.title,
    author: section.passage.author,
    fulltext: clipPassage(section.passage.fulltext)
  };
}

function buildQuestionMessages(exam) {
  const payload = JSON.stringify(buildQuestionPayload(exam), null, 2);

  return [
    {
      role: "system",
      content: [
        "你是马来西亚 SPM 华文试卷二命题助理。",
        "请根据提供的文章全文，只生成题目，不要生成答案。",
        "要求如下：",
        "1. 严格保留每一题现有的小题数量、顺序和分数，不得增删题目，也不得改动分数。",
        "2. 只输出各小题的题干，并为每一题返回命题依据 evidence；不要输出答案、评分说明、注释或 Markdown。",
        "3. 各题的核心问法必须依据输入中现有的题目模板具体化，不可另造完全不同的题型。",
        "4. 每一题还要符合输入中给定的 difficulty；整份试卷难度维持低中高约5:3:2。",
        "5. 第1题概述题必须保持20分，题干必须放在文章前方，并可直接作为卷面题目使用。",
        "6. 第1题必须先读懂全文，找出人物经历某件事后最终面对的具体结果或处境，再要求考生概述该结果的前因后果或事情始末。",
        "7. 第1题不得使用“某个结果”“某件事”“某个事件”等空泛字眼，不得照抄泛化模板。",
        "8. 第1题题干必须保留“阅读下面的文章”开头，并包含“答案以118至120字为宜，不可多于120字，并必须注明字数”。",
        "9. 概述题优先按照第一人称记叙文来理解，如原文有“我”，应优先围绕“我”的经历与结果命题。",
        "10. 除第1题外，其余题目绝对不得出现“答案以118至120字为宜”“不可多于120字”“必须注明字数”等概述题字眼。",
        "11. 第4题文言文理解的第一小题必须针对文中的一句话询问意思或含义，不得出单字、词语解释题。",
        "12. 第4题文言文理解的最后一题必须是翻译题，题干应出现“翻译”或“把下列句子翻译成现代汉语”。",
        "13. 现代文理解题型必须贴近 SPM 华文试卷二标准，例如："
          + MODERN_STYLE_GUIDE.join("；"),
        "14. 文言文理解题型必须贴近 SPM 标准，例如："
          + CLASSICAL_STYLE_GUIDE.join("；"),
        "15. 古诗词理解题型必须贴近 SPM 标准，例如："
          + POETRY_STYLE_GUIDE.join("；"),
        "16. 所有非概述题都必须直接点明具体内容：问句中要写出具体的人、事、物、句子或题目，不得写成“文中人物”“文中对象”“这件事”“这个问题”“某句话”之类空泛问法。",
        "17. 如果题目询问句子含义或作用，必须直接引用原文中的具体句子或关键短语。",
        "18. evidence 必须是原文中支撑该题设问的短句片段，不得改写。",
        "19. 其他题目必须紧扣原文内容、题材与体裁，语言正式自然，符合学校考试卷面。",
        "20. 不得重复式提问；同一篇文章的小题要覆盖内容理解、结构、写法、思想感情等不同角度。",
        "21. 同一篇文章的小题不得重复使用相同引文、相同核心关键词或过于接近的开头句式，应尽量从不同段落抽取不同锚点。"
      ].join("\n")
    },
    {
      role: "user",
      content: payload
    }
  ];
}

function buildAnswerMessages(exam) {
  const payload = JSON.stringify(buildAnswerPayload(exam), null, 2);

  return [
    {
      role: "system",
      content: [
        "你是马来西亚 SPM 华文试卷二参考答案助理。",
        "请根据提供的文章全文和现有题目，只生成参考答案。",
        "要求如下：",
        "1. 严格保留每一题现有的小题数量、顺序和分数，不得增删题目，也不得改动题干。",
        "2. 每道小题只输出参考答案。",
        "3. 参考答案必须把给分小分直接写进答案内容里，格式如 [2]、[1]、[3]。",
        "4. 不要另外输出关键词给分、评分说明、注释或 Markdown。",
        "5. 每一题都必须同时返回 evidence，evidence 只能是原文中能够直接支持答案的短句片段，不得改写。",
        "6. 如果无法从原文直接得出可靠答案，就保留该题，答案写成“【待校对】请依据原文补写答案。”并返回最接近的原文证据。",
        "7. 第1题概述参考答案必须严格控制在120字内，并在结尾注明字数。",
        "8. 语言使用简体中文，语气正式、自然、符合学校考试卷面。"
      ].join("\n")
    },
    {
      role: "user",
      content: payload
    }
  ];
}

function buildRegenerateQuestionMessages(exam, sectionNumber, questionIndex) {
  const section = exam.sections.find((item) => item.number === sectionNumber);
  const payload = JSON.stringify(buildSingleQuestionPayload(exam, sectionNumber, questionIndex), null, 2);
  const styleGuide = section ? buildStyleGuide(section) : "";
  const summaryRules = sectionNumber === 1
    ? [
        "4. 这是概述题，必须根据原文中的具体事件和最终结果命题，不得使用“某个结果”“某件事”等空泛字眼。",
        "5. 概述题必须保留“阅读下面的文章”开头，并包含“答案以118至120字为宜，不可多于120字，并必须注明字数”。"
      ]
    : [
        "4. 这不是概述题，绝对不得出现“答案以118至120字为宜”“不可多于120字”“必须注明字数”等概述题字眼。",
        "5. 题型必须贴近所给的 SPM 华文试卷二提问标准，不可写成泛泛而谈的大题。"
      ];

  return [
    {
      role: "system",
      content: [
        "你是马来西亚 SPM 华文试卷二命题助理。",
        "请只改写一个指定小题的题干，不要输出答案。",
        "要求如下：",
        "1. 只能输出新的题干文本，不要输出任何解释、编号、答案或 Markdown。",
        "2. 题干必须严格符合该题现有分数与该部分文章体裁，并同时返回命题依据 evidence。",
        "3. 必须避免与同一篇文章的其他小题重复，并保持与当前题目模板相同的核心问法。",
        ...summaryRules,
        "6. 这道题必须遵守输入中的 difficulty，整卷难度比例维持低中高约5:3:2。",
        "7. 如果是第4题文言文理解的第一小题，必须改成针对文中一句话询问意思或含义，不得改成字词解释题。",
        "8. 如果是第4题文言文理解的最后一题，必须保持为翻译题。",
        "9. 非概述题必须直接写出具体的人、事、物、句子或题目，不得写成“文中人物”“文中对象”“这件事”“这个问题”“某句话”等空泛问法。",
        "10. 如果题目询问句子含义或作用，必须直接引用原文中的具体句子或关键短语。",
        "11. evidence 必须是原文中支撑该题设问的短句片段，不得改写。",
        "12. 题型参考：",
        styleGuide,
        "13. 题干要像正式考卷用语，简洁、自然、可直接上卷。",
        "14. 新题不得与同一篇文章的其他小题重复相同引文、相同关键词或过于接近的开头句式。"
      ].join("\n")
    },
    {
      role: "user",
      content: payload
    }
  ];
}

function mergePromptSections(exam, generatedSections) {
  const generatedMap = new Map(generatedSections.map((section) => [section.number, section]));
  const generatedSectionNumbers = [];
  const sections = exam.sections.map((section) => {
    const generated = generatedMap.get(section.number);

    if (!section.ready || !generated || generated.questions.length !== section.questions.length) {
      return section;
    }

    let changed = false;
    const questions = section.questions.map((baseQuestion, index) => {
      const generatedQuestion = generated.questions[index];
      const nextPrompt = normalizeText(generatedQuestion?.prompt);
      const evidence = generatedQuestion?.evidence ?? [];
      const canUsePrompt = isQuestionPromptValid(section, index, nextPrompt)
        && isEvidenceSupported(section.passage.fulltext, evidence)
        && promptReferencesEvidence(nextPrompt, evidence);

      if (!canUsePrompt) {
        return baseQuestion;
      }

      changed = changed || nextPrompt !== baseQuestion.prompt;

      return {
        ...baseQuestion,
        prompt: nextPrompt
      };
    });

    if (hasDuplicateQuestionPatterns(questions.map((question) => question.prompt))) {
      return section;
    }

    if (changed) {
      generatedSectionNumbers.push(section.number);
    }

    return {
      ...section,
      prompt: section.number === 1 ? questions[0]?.prompt || section.prompt : section.prompt,
      questions
    };
  });

  return {
    sections,
    generatedSectionNumbers
  };
}

function mergeAnswerSections(exam, generatedSections) {
  const generatedMap = new Map(generatedSections.map((section) => [section.number, section]));
  const generatedSectionNumbers = [];
  const sections = exam.sections.map((section) => {
    const generated = generatedMap.get(section.number);

    if (!section.ready || !generated || generated.questions.length !== section.questions.length) {
      return section;
    }

    let changed = false;
    const questions = section.questions.map((baseQuestion, index) => {
      const generatedQuestion = generated.questions[index];
      const nextAnswer = normalizeText(generatedQuestion?.answer) || baseQuestion.answer;
      const evidence = generatedQuestion?.evidence ?? [];
      const evidenceSupported = isEvidenceSupported(section.passage.fulltext, evidence);
      const summaryOk = section.number !== 1 || isSummaryAnswerValid(nextAnswer);
      const answer = evidenceSupported && summaryOk ? nextAnswer : baseQuestion.answer;

      changed = changed || answer !== baseQuestion.answer;

      return {
        ...baseQuestion,
        answer
      };
    });

    if (changed) {
      generatedSectionNumbers.push(section.number);
    }

    return {
      ...section,
      questions
    };
  });

  return {
    sections,
    generatedSectionNumbers
  };
}

async function parseWithOpenAI({ schema, name, messages, maxOutputTokens, model }) {
  const openai = getClient();

  if (!openai) {
    throw new Error("OPENAI_API_KEY is missing.");
  }

  const response = await openai.responses.parse({
    model,
    input: messages,
    max_output_tokens: maxOutputTokens,
    text: {
      format: zodTextFormat(schema, name)
    }
  });

  return response.output_parsed;
}

function finalizeExam(exam, generation) {
  return recalculateExam({
    ...exam,
    generation
  });
}

export function getAiStatus() {
  return {
    provider: "OpenAI",
    model: getAnswerModelName(),
    questionModel: getQuestionModelName(),
    answerModel: getAnswerModelName(),
    regenerateModel: getRegenerateModelName(),
    configured: Boolean(getApiKey())
  };
}

export async function generateQuestionsWithAI(exam) {
  const generation = createGenerationState("questions", getQuestionModelName());
  const readySections = exam.sections.filter((section) => section.ready);

  if (!generation.configured) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "missing_api_key"
    });
  }

  if (readySections.length === 0) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "no_ready_sections"
    });
  }

  try {
    const parsed = await parseWithOpenAI({
      schema: aiPromptExamSchema,
      name: "spm_chinese_paper_two_questions",
      messages: buildQuestionMessages(exam),
      maxOutputTokens: 2800,
      model: generation.model
    });

    if (!parsed?.sections?.length) {
      throw new Error("Structured output missing sections.");
    }

    const { sections, generatedSectionNumbers } = mergePromptSections(exam, parsed.sections);
    const usedAi = generatedSectionNumbers.length > 0;

    return finalizeExam({
      ...exam,
      sections
    }, {
      ...generation,
      usedAi,
      generatedSectionNumbers,
      fallbackReason: usedAi
        ? generatedSectionNumbers.length === readySections.length
          ? null
          : "partial_ai_output"
        : "invalid_ai_output"
    });
  } catch (error) {
    console.error("OpenAI question generation failed:", error);

    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "ai_error",
      errorMessage: error instanceof Error ? error.message : "Unknown OpenAI error"
    });
  }
}

export async function generateAnswersWithAI(exam) {
  const generation = createGenerationState("answers", getAnswerModelName());
  const readySections = exam.sections.filter((section) => section.ready);

  if (!generation.configured) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "missing_api_key"
    });
  }

  if (readySections.length === 0) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "no_ready_sections"
    });
  }

  try {
    const parsed = await parseWithOpenAI({
      schema: aiAnswerExamSchema,
      name: "spm_chinese_paper_two_answers",
      messages: buildAnswerMessages(exam),
      maxOutputTokens: 5200,
      model: generation.model
    });

    if (!parsed?.sections?.length) {
      throw new Error("Structured output missing sections.");
    }

    const { sections, generatedSectionNumbers } = mergeAnswerSections(exam, parsed.sections);
    const usedAi = generatedSectionNumbers.length > 0;

    return finalizeExam({
      ...exam,
      sections
    }, {
      ...generation,
      usedAi,
      generatedSectionNumbers,
      fallbackReason: usedAi
        ? generatedSectionNumbers.length === readySections.length
          ? null
          : "partial_ai_output"
        : "invalid_ai_output"
    });
  } catch (error) {
    console.error("OpenAI answer generation failed:", error);

    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "ai_error",
      errorMessage: error instanceof Error ? error.message : "Unknown OpenAI error"
    });
  }
}

export async function regenerateQuestionWithAI(exam, sectionNumber, questionIndex) {
  const generation = createGenerationState("question_regeneration", getRegenerateModelName());
  const section = exam.sections.find((item) => item.number === sectionNumber);
  const question = section?.questions?.[questionIndex];

  if (!generation.configured) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "missing_api_key"
    });
  }

  if (!section?.ready || !question) {
    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "invalid_target"
    });
  }

  try {
    const parsed = await parseWithOpenAI({
      schema: aiSingleQuestionSchema,
      name: "spm_chinese_single_question",
      messages: buildRegenerateQuestionMessages(exam, sectionNumber, questionIndex),
      maxOutputTokens: 420,
      model: generation.model
    });
    const nextPrompt = normalizeText(parsed?.prompt);
    const evidence = parsed?.evidence ?? [];
    const canUsePrompt = isQuestionPromptValid(section, questionIndex, nextPrompt)
      && isEvidenceSupported(section.passage.fulltext, evidence)
      && promptReferencesEvidence(nextPrompt, evidence);

    if (!canUsePrompt) {
      return finalizeExam(exam, {
        ...generation,
        fallbackReason: "invalid_ai_output"
      });
    }

    const sections = exam.sections.map((item) => {
      if (item.number !== sectionNumber) {
        return item;
      }

      const questions = item.questions.map((candidate, index) =>
        index === questionIndex
          ? {
              ...candidate,
              prompt: nextPrompt
            }
          : candidate
      );

      return {
        ...item,
        prompt: sectionNumber === 1 ? questions[0]?.prompt || item.prompt : item.prompt,
        questions
      };
    });

    const updatedSection = sections.find((item) => item.number === sectionNumber);

    if (updatedSection && hasDuplicateQuestionPatterns(updatedSection.questions.map((item) => item.prompt))) {
      return finalizeExam(exam, {
        ...generation,
        fallbackReason: "invalid_ai_output"
      });
    }

    return finalizeExam({
      ...exam,
      sections
    }, {
      ...generation,
      usedAi: true,
      generatedSectionNumbers: [sectionNumber]
    });
  } catch (error) {
    console.error("OpenAI single-question regeneration failed:", error);

    return finalizeExam(exam, {
      ...generation,
      fallbackReason: "ai_error",
      errorMessage: error instanceof Error ? error.message : "Unknown OpenAI error"
    });
  }
}
