import { useState } from "react";

const exportModes = [
  { mode: "paper", label: "导出考卷Word档" },
  { mode: "answer", label: "导出答案Word档" },
  { mode: "paper_with_answers", label: "导出考卷+答案Word档" }
];

async function fetchJson(url, options) {
  const response = await fetch(url, options);

  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Request failed: ${response.status}`);
  }

  return response.json();
}

function clampQuestionMarks(value) {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return 1;
  }

  return Math.max(1, Math.min(20, Math.round(numeric)));
}

function recalculateExamDraft(exam) {
  const sections = (exam.sections ?? []).map((section) => ({
    ...section,
    totalMarks: section.questions.reduce((sum, question) => sum + Number(question.marks || 0), 0)
  }));
  const modernMarks = sections
    .filter((section) => section.group === "甲组")
    .reduce((sum, section) => sum + section.totalMarks, 0);
  const classicalMarks = sections
    .filter((section) => section.group === "乙组")
    .reduce((sum, section) => sum + section.totalMarks, 0);

  return {
    ...exam,
    meta: {
      ...exam.meta,
      totalMarks: modernMarks + classicalMarks,
      modernMarks,
      classicalMarks
    },
    sections
  };
}

function splitPassageForPreview(section, passageText) {
  if (!passageText.trim()) {
    return ["（待补正文）"];
  }

  if (section.passage.genre === "诗歌") {
    return passageText
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  }

  return passageText
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.replace(/\n+/g, "").trim())
    .filter(Boolean);
}

function triggerNativeDocxDownload(payload) {
  const frameId = "docx-download-frame";
  let frame = document.getElementById(frameId);

  if (!frame) {
    frame = document.createElement("iframe");
    frame.id = frameId;
    frame.name = frameId;
    frame.style.display = "none";
    document.body.appendChild(frame);
  }

  const form = document.createElement("form");
  form.method = "POST";
  form.action = "/api/exams/export-docx";
  form.target = frameId;
  form.style.display = "none";

  const input = document.createElement("input");
  input.type = "hidden";
  input.name = "payload";
  input.value = JSON.stringify(payload);
  form.appendChild(input);
  document.body.appendChild(form);
  form.submit();
  form.remove();
}

function QuestionEditor({
  question,
  hidePromptEditor = false,
  regenerating = false,
  onPromptChange,
  onMarksChange,
  onAnswerChange,
  onRegenerate
}) {
  return (
    <article className="question-card">
      <div className={`question-edit-row ${hidePromptEditor ? "question-edit-row-compact" : ""}`}>
        <strong className="question-label">{question.label}</strong>
        {hidePromptEditor ? null : (
          <div className="prompt-edit-bar">
            <textarea
              className="question-inline-editor"
              value={question.prompt}
              onChange={(event) => onPromptChange(event.target.value)}
            />
            <button
              type="button"
              className="tiny-button prompt-refresh-button"
              onClick={onRegenerate}
              disabled={regenerating}
            >
              {regenerating ? "换题中..." : "换题目"}
            </button>
          </div>
        )}
        <label className="score-field">
          <span>分数</span>
          <input
            type="number"
            min="1"
            max="20"
            value={question.marks}
            onChange={(event) => onMarksChange(event.target.value)}
          />
        </label>
      </div>

      <label className="field stack-field">
        <span>参考答案</span>
        <textarea
          className="compact-editor answer-editor"
          value={question.answer}
          onChange={(event) => onAnswerChange(event.target.value)}
        />
      </label>
    </article>
  );
}

function SectionPreview({
  section,
  sectionIndex,
  regeneratingKey,
  onSectionPromptChange,
  onQuestionUpdate,
  onRegenerateQuestion
}) {
  const passageText = section.passage.fulltext?.trim() ? section.passage.fulltext : "（待补正文）";
  const passageParagraphs = splitPassageForPreview(section, passageText);
  const isSummarySection = section.number === 1 && section.questions.length === 1;

  return (
    <section className="paper-section">
      <div className="paper-question-title">
        <div>
          第{section.number}题 <span className="muted">{section.category}</span>
        </div>
        <div>[{section.totalMarks}分]</div>
      </div>

      {isSummarySection ? (
        <>
          <label className="field stack-field summary-prompt-field">
            <span>题目</span>
            <div className="prompt-edit-bar">
              <textarea
                className="summary-prompt-editor"
                value={section.prompt}
                onChange={(event) => onSectionPromptChange(event.target.value)}
              />
              <button
                type="button"
                className="tiny-button prompt-refresh-button"
                onClick={() => onRegenerateQuestion(section.number, 0)}
                disabled={regeneratingKey === `${section.number}-0`}
              >
                {regeneratingKey === `${section.number}-0` ? "换题中..." : "换题目"}
              </button>
            </div>
          </label>
          <div className="summary-passage-gap" />
        </>
      ) : (
        <p className="paper-prompt">{section.prompt}</p>
      )}

      <div className={`passage-text ${section.ready ? "" : "passage-text-missing"}`}>
        {passageParagraphs.map((paragraph, index) => (
          <p key={`${section.number}-${index}`}>{paragraph}</p>
        ))}
      </div>

      <div className="paper-source">{`${section.passage.author}《${section.passage.title}》`}</div>

      <div className="question-list">
        {section.questions.map((question, index) => (
          <QuestionEditor
            key={`${section.number}-${question.label}`}
            question={question}
            hidePromptEditor={isSummarySection}
            regenerating={regeneratingKey === `${section.number}-${index}`}
            onPromptChange={(value) => onQuestionUpdate(sectionIndex, index, "prompt", value)}
            onMarksChange={(value) => onQuestionUpdate(sectionIndex, index, "marks", value)}
            onAnswerChange={(value) => onQuestionUpdate(sectionIndex, index, "answer", value)}
            onRegenerate={() => onRegenerateQuestion(section.number, index)}
          />
        ))}
      </div>
    </section>
  );
}

export default function App() {
  const [exam, setExam] = useState(null);
  const [loading, setLoading] = useState({ generate: false, answers: false, regenerateKey: "" });
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  function mutateExam(mutator) {
    setExam((current) => {
      if (!current) {
        return current;
      }

      const next = structuredClone(current);
      mutator(next);
      return recalculateExamDraft(next);
    });
  }

  async function handleGenerateExam() {
    setLoading((current) => ({ ...current, generate: true }));
    setError("");
    setMessage("");

    try {
      const data = await fetchJson("/api/exams/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({})
      });

      setExam(recalculateExamDraft(data));
      setMessage("试卷题目已生成，可先修改题目，再按“生成答案”。");
    } catch (generateError) {
      setError(generateError.message);
    } finally {
      setLoading((current) => ({ ...current, generate: false }));
    }
  }

  async function handleGenerateAnswers() {
    if (!exam) {
      return;
    }

    setLoading((current) => ({ ...current, answers: true }));
    setError("");
    setMessage("");

    try {
      const data = await fetchJson("/api/exams/generate-answers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exam })
      });

      setExam(recalculateExamDraft(data));
      setMessage("参考答案已生成，可继续修改后导出。");
    } catch (answerError) {
      setError(answerError.message);
    } finally {
      setLoading((current) => ({ ...current, answers: false }));
    }
  }

  async function handleRegenerateQuestion(sectionNumber, questionIndex) {
    if (!exam) {
      return;
    }

    const regenerateKey = `${sectionNumber}-${questionIndex}`;
    setLoading((current) => ({ ...current, regenerateKey }));
    setError("");
    setMessage("");

    try {
      const data = await fetchJson("/api/exams/regenerate-question", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ exam, sectionNumber, questionIndex })
      });

      setExam(recalculateExamDraft(data));
      setMessage("题目已更新，可继续编辑。");
    } catch (questionError) {
      setError(questionError.message);
    } finally {
      setLoading((current) => ({ ...current, regenerateKey: "" }));
    }
  }

  function handleExportDocx(mode) {
    if (!exam) {
      return;
    }

    setError("");
    setMessage(`${exportModes.find((item) => item.mode === mode)?.label || "Word"} 已开始下载。`);
    triggerNativeDocxDownload({ exam, mode });
  }

  function updateSectionPrompt(sectionIndex, value) {
    mutateExam((next) => {
      next.sections[sectionIndex].prompt = value;

      if (next.sections[sectionIndex].number === 1 && next.sections[sectionIndex].questions[0]) {
        next.sections[sectionIndex].questions[0].prompt = value;
      }
    });
  }

  function updateQuestion(sectionIndex, questionIndex, action, payload) {
    mutateExam((next) => {
      const question = next.sections[sectionIndex]?.questions?.[questionIndex];

      if (!question) {
        return;
      }

      if (action === "prompt") {
        question.prompt = payload ?? "";
        return;
      }

      if (action === "answer") {
        question.answer = payload ?? "";
        return;
      }

      if (action === "marks") {
        question.marks = clampQuestionMarks(payload);
      }
    });
  }

  const busy = loading.generate || loading.answers || Boolean(loading.regenerateKey);
  const modernSections = (exam?.sections ?? [])
    .map((section, index) => ({ section, index }))
    .filter((item) => item.section.group === "甲组");
  const classicalSections = (exam?.sections ?? [])
    .map((section, index) => ({ section, index }))
    .filter((item) => item.section.group === "乙组");

  return (
    <div className="app-shell simple-shell">
      <header className="hero simple-hero">
        <div className="hero-copy">
          <p className="eyebrow">SPM 华文试卷二</p>
          <h1>一键生成试卷</h1>
        </div>

        <div className="hero-actions simple-actions">
          <button type="button" className="primary-button" onClick={handleGenerateExam} disabled={loading.generate || busy}>
            {loading.generate ? "生成中..." : "生成试卷"}
          </button>
          <button
            type="button"
            className="secondary-button"
            onClick={handleGenerateAnswers}
            disabled={!exam || loading.answers || busy}
          >
            {loading.answers ? "生成中..." : "生成答案"}
          </button>
          {exportModes.map((item) => (
            <button
              key={item.mode}
              type="button"
              className="secondary-button"
              onClick={() => handleExportDocx(item.mode)}
              disabled={!exam || busy}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      {(message || error) && (
        <section className={`message-strip ${error ? "message-error" : "message-ok"}`}>
          {error || message}
        </section>
      )}

      <main className="simple-main">
        <section className="panel preview-panel">
          <div className="panel-header">
            <h2>Preview</h2>
          </div>

          {!exam ? (
            <div className="empty-state compact-empty-state">
              <strong>还没有试卷。</strong>
              <span>点击上方“生成试卷”即可。</span>
            </div>
          ) : (
            <div className="paper-sheet">
              <div className="paper-header">
                <div className="paper-title">{exam.meta.titleZh}</div>
                <div className="paper-subtitle">{exam.meta.titleMs}</div>
                <div className="paper-meta">
                  <span>总分：{exam.meta.totalMarks} 分</span>
                  <span>甲组：{exam.meta.modernMarks} 分</span>
                  <span>乙组：{exam.meta.classicalMarks} 分</span>
                </div>
              </div>

              <div className="group-marker">甲组 · 现代文 [{exam.meta.modernMarks}分]</div>
              {modernSections.map(({ section, index }) => (
                <SectionPreview
                  key={section.number}
                  section={section}
                  sectionIndex={index}
                  regeneratingKey={loading.regenerateKey}
                  onSectionPromptChange={(value) => updateSectionPrompt(index, value)}
                  onQuestionUpdate={updateQuestion}
                  onRegenerateQuestion={handleRegenerateQuestion}
                />
              ))}

              <div className="group-marker">乙组 · 古代诗文 [{exam.meta.classicalMarks}分]</div>
              {classicalSections.map(({ section, index }) => (
                <SectionPreview
                  key={section.number}
                  section={section}
                  sectionIndex={index}
                  regeneratingKey={loading.regenerateKey}
                  onSectionPromptChange={(value) => updateSectionPrompt(index, value)}
                  onQuestionUpdate={updateQuestion}
                  onRegenerateQuestion={handleRegenerateQuestion}
                />
              ))}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
