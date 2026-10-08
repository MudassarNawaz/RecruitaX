# RecruitaX: models, proposal and validation

## Assessment update: 23 September 2026

Reference quality is part of the assessment contract: generic instructions such as "A strong answer should..." are not candidate example answers. The generator now requests concrete role-specific examples, known instruction-style references are rejected, and starter drafts without suitable examples require HR completion. This reduces one source of misleading similarity scores but does not validate accuracy or factual correctness.

Admin-selected transcription and matching settings are recorded with each newly analyzed response. Short transcripts, missing references and unsupported-language evidence require review rather than an invented zero. English is the supported automatic matching language; Urdu transcription is available for manual review. Audio/video diagnostics are objective recording measurements, not emotion/confidence assessments, and contribute no scoring weight. Historical scores are unchanged by saving settings.

Before comparing model choices or weights, use independently reviewed role-specific examples and held-out recordings. Evaluate transcription separately from content matching. Do not report higher generated scores as proof of greater accuracy. Live readiness and automated regression tests are engineering checks, not validation of hiring suitability.

Reviewed 21 September 2026. This is an engineering review, not a certification of hiring validity or legal compliance.

## Do I need to train a model now?

No training from scratch is required by your proposal. Its printed page 8 (PDF page 11), under “Pre-trained Models,” explicitly says that. Using pretrained models is consistent with that scope. What is missing is an independent evaluation of **RecruitaX on your intended roles, language, microphones and candidates**.

Do not download FER2013 or RAVDESS to score applicants. Emotion classification benchmarks do not establish competence or suitability for employment. The new recruitment pipeline does not infer candidate emotions or confidence from face/voice signals.

Pretrained models are enough to build the FYP prototype, but merely loading models is not enough to establish industry readiness. Training is a later option if evaluation identifies a specific problem that better rubrics, transcription review or configuration cannot solve.

## Proposal versus implementation

| Proposal | Current position / deliberate change |
| --- | --- |
| Pretrained models; no training from scratch | Retained. Whisper transcribes; Sentence-BERT supplies a reference-answer relevance signal. |
| Whisper Large and cited benchmark accuracy | Code defaults to Whisper **base**. Proposal percentages are not measured RecruitaX results and must not be reported as such. |
| Facial emotion and vocal confidence; 50/25/25 fusion | Disabled in recruitment. New assessments use `content-v2`, 100% answer content. Old weight settings cannot re-enable affect scoring. |
| LanguageTool, completeness and language checks | Existing prototype uses a CoLA grammar classifier and text heuristics. They are not equivalent to LanguageTool or measures of job knowledge. They no longer contribute to new final scores. |
| Questions appropriate to the role | Existing job-specific question/reference editor remains. HR must review generated drafts for correctness, relevance, accessibility and comparable difficulty before publishing. |
| Transparent reports and HR review | Reference answers remain private to authorized HR/admin. Reports identify the assessment version. HR still makes selection/rejection decisions. |
| User study and fairness evaluation | Not demonstrated by passing software tests. Requires consented data, qualified human raters and a documented evaluation. |

Discuss the deliberate content-only change with your supervisor and amend the methodology section. Do not claim to have fulfilled the original emotion-classification objective unchanged.

## What changed in scoring

- ASR no longer receives the reference answer as a prompt: expected content must not be inserted into the evidence being judged.
- Missing speech, missing reference answers or unavailable semantic models do not become zero scores. An incomplete interview analysis does not publish a new final aggregate.
- Facial/vocal confidence models are neither loaded nor called by the recruitment API; facial frames are no longer extracted.
- Content score remains an **unvalidated relevance heuristic**, not a probability of competence. Similarity and keyword overlap can reward a fluent but incorrect answer or miss a correct alternative.
- New aggregate records include `scoringVersion=content-v2`, `validationStatus=unvalidated` and `requiresHumanReview=true`.
- Historic scores/reports are preserved. They have a different methodology: do not compare legacy and content-v2 scores in a real hiring exercise. Do not silently overwrite historical hiring decisions.
- External narrative summaries are off by default (`ENABLE_EXTERNAL_SUMMARIES=false`). Job-template generation can still use its existing provider. Enabling summaries requires a deliberate privacy/vendor decision and candidate disclosure.

## First practical step: build an evaluation set, not a training set

1. Choose two or three narrowly defined roles and the actual interview language. The default speech configuration is English; do not assume mixed Urdu/English is validated.
2. Have role experts write questions and rubrics with key evidence, acceptable alternatives, factual errors and anchored scoring examples. Generic “good introduction” reference text is not a technical-answer rubric.
3. Obtain informed permission to record and use practice interviews for evaluation. Use pseudonymous identifiers and restricted storage. Do not scrape applicants or reuse real hiring recordings for training without appropriate permission.
4. Include correct concise answers, correct differently worded answers, partially correct answers, confident-sounding wrong answers, keyword stuffing, off-topic text, silence, poor audio and different microphones. Do not assign personality/emotion labels.
5. Have two qualified reviewers independently score **job-related answer content**, blind to AI results. Review large disagreements and refine the rubric before treating labels as ground truth.
6. Make an accurate human transcript of the same audio. Keep model-generated transcripts separate.
7. Separate development and held-out test participants **and job postings**. Never tune on the final test set. Evaluate model versions separately. A small pilot can expose faults, but no fixed small sample establishes production reliability.
8. Define acceptance criteria with the reviewers before testing: coverage, transcription errors, score error, disagreement cases, role-level results and accessibility accommodations. Document uncertainty and expand the sample where results are inconclusive.

Public semantic-similarity corpora may help debug embeddings; they are not a substitute for role-specific interview evaluation.

## Run the evaluation tool

Create a private JSONL file, one answer per line, with these fields. This row illustrates the schema only; **it is not measured RecruitaX data**:

```json
{"candidate_id":"anonymous-001","job_id":"heldout-job-001","role":"Backend Engineer","question_id":"q1","rubric_version":"r1","scoring_version":"content-v2","split":"test","human_score_1":70,"human_score_2":76,"ai_score":72,"reference_transcript":"Human checked transcript here","asr_transcript":"Actual model transcript here"}
```

Use `ai_score: null` for failed analysis, never zero. `split` is `development` or `test`. Do not include names, emails, CVs or API keys. Keep files under ignored private storage such as `.artifacts/` and restrict access.

From `ai-service`:

```powershell
.\.venv\Scripts\python.exe evaluate.py "..\.artifacts\evaluation.jsonl"
.\.venv\Scripts\python.exe -m unittest test_safety test_evaluate -v
```

Outputs: score MAE/RMSE against the mean of two raters, signed error, rater disagreement, coverage and word error rate, overall and by role. WER uses lowercase whitespace tokens without punctuation stripping. It rejects duplicate answers, non-finite scores, mixed test-set model versions and participant/job overlap between development/test. It does not establish statistical significance, calibration, fairness or production approval.

## When fine-tuning makes sense

- If human transcripts are good but AI scores disagree: improve reference rubrics and examine semantic-matching failure cases first. Fine-tune an answer assessor only when you have sufficient independently labelled, permitted role-specific data and a held-out evaluation showing a reproducible benefit.
- If the transcript is wrong: evaluate a more suitable speech model/configuration on the same held-out recordings first. Score errors caused by ASR will not be fixed by training an emotion model.
- If raters disagree substantially: improve the rubric and reviewer agreement first. Training on inconsistent labels will not make the assessment more defensible.
- Never approve autonomous candidate rejection from a benchmark score. Keep review, correction and appeal mechanisms.

## Primary references

- [Sentence-BERT model card](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2): intended for sentence/short-paragraph similarity, not validated hiring judgments; default truncation beyond 256 word pieces is a limitation to test on long answers.
- [Whisper base model card](https://huggingface.co/openai/whisper-base): model scope, evaluation and limitations; upstream benchmarks are not application-specific results.
- [NIST AI Risk Management Framework](https://www.nist.gov/itl/ai-risk-management-framework): lifecycle risk management and evaluation context, not a certification awarded by this repository.
