import {
  AlignmentType,
  Document,
  Footer,
  LineRuleType,
  Packer,
  PageNumber,
  Paragraph,
  TextRun
} from "docx";

const KAITI_FONT = {
  name: "KaiTi",
  ascii: "KaiTi",
  eastAsia: "KaiTi",
  hAnsi: "KaiTi",
  cs: "KaiTi"
};

const BODY_SIZE = 28;
const TITLE_SIZE = 34;
const SUBTITLE_SIZE = 30;
const FIRST_LINE_INDENT = 567;
const LINE_SPACING = 276;
const MODE_LABELS = {
  paper: "考卷",
  answer: "参考答案",
  paper_with_answers: "考卷与答案"
};
const GROUP_TITLES = {
  甲组: "现代文",
  乙组: "古代诗文"
};
const DOCX_FILENAMES = {
  paper: "spm-chinese-paper.docx",
  answer: "spm-chinese-answer.docx",
  paper_with_answers: "spm-chinese-paper-answer.docx"
};

function sanitizeMode(mode) {
  return MODE_LABELS[mode] ? mode : "paper";
}

function makeRun(text, options = {}) {
  return new TextRun({
    text,
    bold: options.bold ?? false,
    italics: options.italics ?? false,
    size: options.size ?? BODY_SIZE,
    color: "000000",
    font: KAITI_FONT
  });
}

function makeParagraph(children, options = {}) {
  const paragraphChildren = Array.isArray(children)
    ? children
    : [makeRun(children, { bold: options.bold, size: options.size })];

  return new Paragraph({
    alignment: options.alignment ?? AlignmentType.LEFT,
    contextualSpacing: true,
    keepNext: options.keepNext ?? false,
    keepLines: options.keepLines ?? false,
    pageBreakBefore: options.pageBreakBefore ?? false,
    spacing: {
      before: options.before ?? 0,
      after: options.after ?? 0,
      line: options.line ?? LINE_SPACING,
      lineRule: options.lineRule ?? LineRuleType.AUTO
    },
    indent: options.indent,
    children: paragraphChildren
  });
}

function blankParagraph(options = {}) {
  return makeParagraph("　", options);
}

function buildTitleParagraphs(exam, mode) {
  const titleZh = exam.meta?.titleZh || "SPM 华文试卷二";
  const titleMs = exam.meta?.titleMs || "";
  const modeLabel = MODE_LABELS[mode];

  const paragraphs = [
    makeParagraph(titleZh, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: TITLE_SIZE
    })
  ];

  if (titleMs) {
    paragraphs.push(
      makeParagraph(titleMs, {
        alignment: AlignmentType.CENTER,
        size: SUBTITLE_SIZE
      })
    );
  }

  paragraphs.push(
    makeParagraph(modeLabel, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: SUBTITLE_SIZE
    }),
    blankParagraph()
  );

  if (mode !== "answer") {
    paragraphs.push(
      makeParagraph("注意：1. 本试卷分为甲、乙两组，必须全部作答。"),
      makeParagraph("      2. 不必抄题，惟须注明题目号数。"),
      blankParagraph()
    );
  }

  return paragraphs;
}

function buildGroupHeader(group, marks) {
  return [
    makeParagraph(group, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: SUBTITLE_SIZE,
      before: 120,
      keepNext: true,
      keepLines: true
    }),
    makeParagraph(GROUP_TITLES[group] ?? "", {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: SUBTITLE_SIZE,
      keepNext: true,
      keepLines: true
    }),
    makeParagraph(`[${marks}分]`, {
      alignment: AlignmentType.CENTER,
      bold: true,
      size: SUBTITLE_SIZE,
      after: 80,
      keepNext: true,
      keepLines: true
    }),
    blankParagraph({ keepNext: true })
  ];
}

function buildPassageBlocks(section, options = {}) {
  const text = section.passage.fulltext?.trim()
    ? section.passage.fulltext.trim()
    : "（待补正文）";
  const keepLeadingParagraphs = options.keepLeadingParagraphs ?? 0;
  const blankBetweenParagraphs = options.blankBetweenParagraphs ?? false;

  if (section.passage.genre === "诗歌") {
    return text
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line, index) =>
        makeParagraph(line, {
          keepNext: index < keepLeadingParagraphs
        })
      );
  }

  const paragraphs = text
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n+/g, "").trim())
    .filter(Boolean);
  const blocks = [];

  paragraphs.forEach((paragraph, index) => {
    const shouldKeepNext = index < keepLeadingParagraphs;
    blocks.push(
      makeParagraph(paragraph, {
        indent: { firstLine: FIRST_LINE_INDENT }
      })
    );

    if (blankBetweenParagraphs && index < paragraphs.length - 1) {
      blocks[blocks.length - 1] = makeParagraph(paragraph, {
        indent: { firstLine: FIRST_LINE_INDENT },
        keepNext: shouldKeepNext
      });
      blocks.push(blankParagraph({ keepNext: shouldKeepNext }));
    }
  });

  return blocks;
}

function buildQuestionLine(question) {
  return makeParagraph([
    makeRun(`${question.label} `, { bold: true }),
    makeRun(question.prompt || "待补题目"),
    makeRun(` [${question.marks}分]`, { bold: true })
  ], {
    keepNext: true
  });
}

function buildSectionHeading(section) {
  const label = section.number === 1 ? "第一题" : `第${section.number}题`;

  return makeParagraph(label, {
    bold: true,
    before: 80,
    keepNext: true,
    keepLines: true
  });
}

function buildSectionInstruction(section, mode) {
  const instruction = section.prompt || "阅读下面的文章，然后回答问题。";
  const isSummarySection = section.number === 1 && section.questions?.length === 1;

  return makeParagraph(instruction, {
    bold: !isSummarySection,
    keepNext: true,
    keepLines: true
  });
}

function buildAnswerParagraphs(question) {
  const answerLines = String(question.answer || "")
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
  const paragraphs = [];

  if (answerLines.length === 0) {
    paragraphs.push(
      makeParagraph([makeRun("参考答案：", { bold: true }), makeRun("待补参考答案")], {
        before: 80
      })
    );
  } else {
    paragraphs.push(
      makeParagraph([makeRun("参考答案：", { bold: true }), makeRun(answerLines[0])], {
        before: 80
      })
    );

    for (const line of answerLines.slice(1)) {
      paragraphs.push(makeParagraph(`　　　　${line}`));
    }
  }

  return paragraphs;
}

function buildPaperQuestionParagraphs(section, mode) {
  const paragraphs = [];

  for (const question of section.questions) {
    paragraphs.push(buildQuestionLine(question));

    if (mode === "paper") {
      paragraphs.push(blankParagraph());
      continue;
    }

    paragraphs.push(...buildAnswerParagraphs(question), blankParagraph());
  }

  return paragraphs;
}

function buildAnswerOnlyParagraphs(section) {
  const paragraphs = [];

  for (const question of section.questions) {
    paragraphs.push(buildQuestionLine(question), ...buildAnswerParagraphs(question), blankParagraph());
  }

  return paragraphs;
}

function buildSectionParagraphs(section, mode) {
  const isSummarySection = section.number === 1 && section.questions?.length === 1;
  const passageBlocks = buildPassageBlocks(section, {
    keepLeadingParagraphs: isSummarySection ? 0 : 1,
    blankBetweenParagraphs: section.passage.genre !== "诗歌"
  });
  const children = [
    buildSectionHeading(section),
    buildSectionInstruction(section, mode)
  ];

  if (mode !== "answer") {
    if (isSummarySection) {
      children.push(blankParagraph({ keepNext: true }));
    }

    children.push(
      ...passageBlocks,
      makeParagraph(`${section.passage.author}《${section.passage.title}》`, {
        alignment: AlignmentType.RIGHT
      }),
      blankParagraph()
    );
  }

  if (mode === "answer") {
    if (isSummarySection) {
      children.push(...buildAnswerParagraphs(section.questions[0]), blankParagraph());
      return children;
    }

    children.push(...buildAnswerOnlyParagraphs(section));
  } else {
    if (isSummarySection) {
      if (mode === "paper") {
        children.push(blankParagraph(), blankParagraph(), blankParagraph());
      } else {
        children.push(...buildAnswerParagraphs(section.questions[0]), blankParagraph());
      }

      children.push(blankParagraph());
      return children;
    }

    children.push(...buildPaperQuestionParagraphs(section, mode));
  }

  children.push(blankParagraph());
  return children;
}

function buildFooter() {
  return new Footer({
    children: [
      makeParagraph([makeRun("PAGE "), PageNumber.CURRENT], {
        alignment: AlignmentType.CENTER
      })
    ]
  });
}

export function getDocxFilename(mode) {
  return DOCX_FILENAMES[sanitizeMode(mode)];
}

export async function buildExamDocxBuffer(exam, mode = "paper") {
  const safeMode = sanitizeMode(mode);
  const children = [...buildTitleParagraphs(exam, safeMode)];
  let activeGroup = "";

  for (const section of exam.sections ?? []) {
    if (section.group !== activeGroup) {
      activeGroup = section.group;
      const groupMarks = activeGroup === "甲组"
        ? exam.meta?.modernMarks ?? 0
        : exam.meta?.classicalMarks ?? 0;
      children.push(...buildGroupHeader(activeGroup, groupMarks));
    }

    children.push(...buildSectionParagraphs(section, safeMode));
  }

  const doc = new Document({
    creator: "Codex",
    description: "SPM 华文试卷二自动生成卷",
    compatabilityModeVersion: 15,
    styles: {
      default: {
        document: {
          paragraph: {
            spacing: {
              after: 0,
              line: LINE_SPACING,
              lineRule: LineRuleType.AUTO
            }
          },
          run: {
            font: KAITI_FONT,
            size: BODY_SIZE,
            color: "000000",
            language: {
              value: "en-MY",
              eastAsia: "zh-CN"
            }
          }
        }
      }
    },
    sections: [
      {
        footers: {
          default: buildFooter()
        },
        properties: {
          page: {
            size: {
              width: 11906,
              height: 16838
            },
            margin: {
              top: 1134,
              right: 1134,
              bottom: 1134,
              left: 1134,
              header: 567,
              footer: 567,
              gutter: 0
            },
            pageNumbers: {
              start: 1
            }
          },
          grid: {
            linePitch: 276
          }
        },
        children
      }
    ]
  });

  return Packer.toBuffer(doc);
}
