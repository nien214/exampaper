import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const OUTPUT_PATH = resolve(ROOT, "data", "imported_exam_passages.json");

const FILES = {
  national2015: "/Users/tankuannien/Library/Mobile Documents/com~apple~TextEdit/Documents/2015_1.txt",
  beijing2015: "/Users/tankuannien/Downloads/2015_2.txt"
};

const PASSAGES = [
  {
    file: "national2015",
    title: "宋代信用的特点与影响",
    author: "王芳",
    source: "《宋代信用的特点与影响》",
    genre: "说明文",
    start: 7,
    end: 13,
    type: "prose"
  },
  {
    file: "national2015",
    title: "孙傅传（节选）",
    author: "脱脱等",
    source: "《宋史·孙傅传》",
    genre: "古文",
    start: 51,
    end: 51,
    type: "prose"
  },
  {
    file: "national2015",
    title: "发临洮将赴北庭留别",
    author: "岑参",
    source: "2015全国卷I",
    genre: "诗歌",
    start: 95,
    end: 101,
    type: "poem"
  },
  {
    file: "national2015",
    title: "马兰花",
    author: "李德霞",
    source: "《马兰花》",
    genre: "记叙文",
    start: 131,
    end: 185,
    type: "prose"
  },
  {
    file: "national2015",
    title: "朱东润自传",
    author: "朱东润",
    source: "《朱东润自传》",
    genre: "记叙文",
    start: 211,
    end: 231,
    type: "prose"
  },
  {
    file: "beijing2015",
    title: "材料一：汉字信息处理",
    author: "佚名",
    source: "《汉字信息处理》",
    genre: "说明文",
    start: 15,
    end: 25,
    type: "prose"
  },
  {
    file: "beijing2015",
    title: "材料二：汉字激光照排系统",
    author: "徐炎章、王素宝等",
    source: "徐炎章、王素宝等相关文章",
    genre: "说明文",
    start: 47,
    end: 55,
    type: "prose"
  },
  {
    file: "beijing2015",
    title: "王选与中国文化",
    author: "徐立",
    source: "《王选与中国文化》",
    genre: "论说文",
    start: 83,
    end: 91,
    type: "prose"
  },
  {
    title: "去私（节选）",
    author: "吕不韦等",
    source: "《吕氏春秋·去私》",
    genre: "古文",
    fulltext: `天无私覆也，地无私载也，日月无私烛也，四时无私行也。行其德而万物得遂长焉。

尧有子十人，不与其子而授舜；舜有子九人，不与其子而授禹：至公也。

晋平公问于祁黄羊曰：“南阳无令，其谁可而为之？”祁黄羊对曰：“解狐可。”平公曰：“解狐非子之仇邪？”对曰：“君问可，非问臣之仇也。”平公曰：“善。”遂用之。国人称善焉。居有间，平公又问祁黄羊曰：“国无尉，其谁可而为之？”对曰：“午可。”平公曰：“午非子之子邪？”对曰：“君问可，非问臣之子也。”平公曰：“善。”又遂用之。国人称善焉。孔子闻之曰：“善哉！祁黄羊之论也，外举不避仇，内举不避子。”祁黄羊可谓公矣。

墨者有钜子腹，居秦。其子杀人，秦惠王曰：“先生之年长矣，非有他子也，寡人已令吏弗诛矣，先生之以此听寡人也。”腹对曰：“墨者有法曰：‘杀人者死，伤人者刑。’此所以禁杀伤人也。夫禁杀伤人者，天下之大义也。王虽为之赐，而令吏弗诛，腹不可不行墨者之法。”不许。惠王遂杀之。子，人之所私也；忍所私以行大义，巨子可谓公矣。`
  },
  {
    title: "醉翁操",
    author: "苏轼",
    source: "2015北京卷",
    genre: "诗歌",
    fulltext: `琅然，清圆，谁弹？响空山。
无言，惟翁醉中知其天。
月明风露娟娟，人未眠。
荷蒉过山前，曰有心也哉此贤。
醉翁啸咏，声和流泉。
醉翁去后，空有朝吟夜怨。
山有时而童巅，水有时而回川，思翁无岁年。
翁今为飞仙，此意在人间，试听徽外三两弦。`
  },
  {
    file: "beijing2015",
    title: "说起梅花",
    author: "苏菲",
    source: "《说起梅花》",
    genre: "记叙文",
    start: 255,
    end: 277,
    type: "prose"
  }
];

const fileCache = new Map();

function loadLines(fileKey) {
  if (!fileCache.has(fileKey)) {
    const lines = readFileSync(FILES[fileKey], "utf8").replace(/\r\n/g, "\n").split("\n");
    fileCache.set(fileKey, lines);
  }

  return fileCache.get(fileKey);
}

function normalizeInlineSpaces(text) {
  return text
    .replace(/([\u4e00-\u9fff])\s+([\u4e00-\u9fff])/gu, "$1$2")
    .replace(/([\u4e00-\u9fff])\s+([，。！？；：、“”‘’《》（）])/gu, "$1$2")
    .replace(/([，。！？；：、“”‘’《》（）])\s+([\u4e00-\u9fff])/gu, "$1$2")
    .replace(/[①②③④⑤⑥⑦⑧⑨⑩]/gu, "")
    .replace(/【\d+】/gu, "")
    .replace(/．/gu, "")
    .replace(/，，/gu, "，")
    .replace(/[（(](?:摘编自|取材于|节选自)[^）)]*[）)]/gu, "")
    .replace(/[（(]有删改[）)]/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
}

function stripTrailingEditorialNote(text) {
  return text
    .replace(/\s*[（(](?:摘编自|取材于|节选自)[\s\S]*$/u, "")
    .replace(/\s*[（(]有删改[\s\S]*$/u, "")
    .trim();
}

function shouldSkipLine(line) {
  const value = line.trim();

  return value === ""
    || /^（?(摘编自|取材于|节选自|有删改)/u.test(value)
    || /^语文试题第\d+页/u.test(value);
}

function shouldFlushParagraph(current) {
  return /[。！？；……】》）”’]$/u.test(current);
}

function normalizeProse(lines) {
  const paragraphs = [];
  let current = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();

    if (shouldSkipLine(line)) {
      if (current.length > 0 && shouldFlushParagraph(normalizeInlineSpaces(current.join("")))) {
        paragraphs.push(normalizeInlineSpaces(current.join("")));
        current = [];
      }
      continue;
    }

    current.push(line);
  }

  if (current.length > 0) {
    paragraphs.push(normalizeInlineSpaces(current.join("")));
  }

  return stripTrailingEditorialNote(paragraphs.filter(Boolean).join("\n\n"));
}

function normalizePoem(lines) {
  return stripTrailingEditorialNote(lines
    .map((line) => normalizeInlineSpaces(line))
    .filter(Boolean)
    .join("\n"));
}

function extractPassage(entry) {
  if (entry.fulltext) {
    return {
      title: entry.title,
      author: entry.author,
      source: entry.source,
      genre: entry.genre,
      fulltext: entry.fulltext.trim()
    };
  }

  const lines = loadLines(entry.file).slice(entry.start - 1, entry.end);
  const fulltext = entry.type === "poem" ? normalizePoem(lines) : normalizeProse(lines);

  return {
    title: entry.title,
    author: entry.author,
    source: entry.source,
    genre: entry.genre,
    fulltext
  };
}

const extracted = PASSAGES.map(extractPassage);

mkdirSync(resolve(ROOT, "data"), { recursive: true });
writeFileSync(OUTPUT_PATH, JSON.stringify(extracted, null, 2));

console.log(`Wrote ${extracted.length} passages to ${OUTPUT_PATH}`);
