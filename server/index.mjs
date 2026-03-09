import express from "express";
import multer from "multer";
import mammoth from "mammoth";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { existsSync } from "node:fs";
import {
  getOverview,
  getPassageById,
  listPassages,
  updatePassageFulltext
} from "./db.mjs";
import { generateExam } from "./exam-generator.mjs";
import { buildExamDocxBuffer, getDocxFilename } from "./docx-export.mjs";
import {
  generateAnswersWithAI,
  generateQuestionsWithAI,
  getAiStatus,
  regenerateQuestionWithAI
} from "./openai-generator.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, "..");
const DIST_DIR = resolve(ROOT, "dist");
const app = express();
const upload = multer();
const PORT = Number(process.env.PORT || 3001);

app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ limit: "10mb", extended: true }));

app.get("/api/overview", (_request, response) => {
  response.json({
    ...getOverview(),
    ai: getAiStatus()
  });
});

app.get("/api/passages", (request, response) => {
  const { q = "", genre = "", missingOnly = "false" } = request.query;

  response.json(
    listPassages({
      search: String(q),
      genre: String(genre),
      missingOnly: String(missingOnly) === "true"
    })
  );
});

app.get("/api/passages/:id", (request, response) => {
  const passage = getPassageById(Number(request.params.id));

  if (!passage) {
    response.status(404).json({ error: "Passage not found" });
    return;
  }

  response.json(passage);
});

app.post("/api/passages/:id/fulltext", (request, response) => {
  const passage = updatePassageFulltext(Number(request.params.id), request.body.fulltext ?? "");

  if (!passage) {
    response.status(404).json({ error: "Passage not found" });
    return;
  }

  response.json(passage);
});

app.post("/api/passages/:id/upload-docx", upload.single("file"), async (request, response) => {
  if (!request.file) {
    response.status(400).json({ error: "Missing file" });
    return;
  }

  const parsed = await mammoth.extractRawText({ buffer: request.file.buffer });
  const passage = updatePassageFulltext(Number(request.params.id), parsed.value);

  if (!passage) {
    response.status(404).json({ error: "Passage not found" });
    return;
  }

  response.json(passage);
});

app.post("/api/exams/generate", async (request, response) => {
  try {
    const passages = listPassages().map((item) => getPassageById(item.id)).filter(Boolean);
    const baseExam = generateExam(passages, request.body ?? {});
    const exam = await generateQuestionsWithAI(baseExam);
    response.json(exam);
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : "Failed to generate exam"
    });
  }
});

app.post("/api/exams/generate-answers", async (request, response) => {
  try {
    const exam = request.body?.exam;

    if (!exam) {
      response.status(400).json({ error: "Missing exam payload" });
      return;
    }

    response.json(await generateAnswersWithAI(exam));
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : "Failed to generate answers"
    });
  }
});

app.post("/api/exams/regenerate-question", async (request, response) => {
  try {
    const exam = request.body?.exam;
    const sectionNumber = Number(request.body?.sectionNumber);
    const questionIndex = Number(request.body?.questionIndex);

    if (!exam) {
      response.status(400).json({ error: "Missing exam payload" });
      return;
    }

    if (!Number.isInteger(sectionNumber) || !Number.isInteger(questionIndex)) {
      response.status(400).json({ error: "Invalid question target" });
      return;
    }

    response.json(await regenerateQuestionWithAI(exam, sectionNumber, questionIndex));
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : "Failed to regenerate question"
    });
  }
});

app.post("/api/exams/export-docx", async (request, response) => {
  try {
    const payload = typeof request.body?.payload === "string"
      ? JSON.parse(request.body.payload)
      : request.body;
    const exam = payload?.exam ?? payload;
    const mode = payload?.mode ?? "paper";
    const buffer = await buildExamDocxBuffer(exam, mode);

    response.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    );
    response.setHeader(
      "Content-Disposition",
      `attachment; filename="${getDocxFilename(mode)}"; filename*=UTF-8''${encodeURIComponent(getDocxFilename(mode))}`
    );
    response.send(buffer);
  } catch (error) {
    response.status(500).json({
      error: error instanceof Error ? error.message : "Failed to export Word document"
    });
  }
});

if (existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));

  app.get("/{*path}", (_request, response) => {
    response.sendFile(resolve(DIST_DIR, "index.html"));
  });
}

app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
  const aiStatus = getAiStatus();
  console.log(
    aiStatus.configured
      ? `AI generation enabled: ${aiStatus.provider} questions=${aiStatus.questionModel} answers=${aiStatus.answerModel}`
      : `AI generation disabled: set OPENAI_API_KEY to enable ${aiStatus.answerModel}`
  );
});
