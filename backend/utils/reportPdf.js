import PDFDocument from 'pdfkit';
import { existsSync } from 'node:fs';
import { isGradingInstruction } from './referenceAnswers.js';

const COLORS = { background: '#030B18', surface: '#0D1626', text: '#E8F0FF', muted: '#8BA3C7', accent: '#00D4FF', rule: '#23364D' };
export const statusLabel = (status) => ({ pending: 'Applied', under_review: 'Awaiting HR decision',
    interview_scheduled: 'Interview invited', shortlisted: 'Shortlisted by HR', selected: 'Selected by HR',
    rejected: 'Rejected by HR', completed: 'Completed', scheduled: 'Scheduled', in_progress: 'In progress',
    cancelled: 'Cancelled', queued: 'Queued', running: 'Processing', failed: 'Failed' }[status] || status || 'Not started');
export const numberText = (value, suffix = '') => value == null || value === '' || !Number.isFinite(Number(value))
    ? 'Not measured' : `${Number(Number(value).toFixed(1))}${suffix}`;
export const dateText = value => value && Number.isFinite(new Date(value).getTime())
    ? `${new Date(value).toISOString().slice(0, 16).replace('T', ' ')} UTC` : 'Not recorded';

// Every operation owns x/y/width. A score cell must never change the next
// paragraph's left margin (the cause of the old report's clipped transcripts).
export class ReportLayout {
    constructor(doc, title, audience) {
        this.doc = doc;
        this.title = title;
        this.audience = audience;
        this.margin = 44;
        this.width = doc.page.width - 2 * this.margin;
        this.pageNumber = 0;
        const regular = ['C:/Windows/Fonts/arial.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'].find(existsSync);
        const bold = ['C:/Windows/Fonts/arialbd.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'].find(existsSync);
        this.regular = regular || 'Helvetica';
        this.bold = bold || 'Helvetica-Bold';
        this.startPage(false);
    }
    startPage(add = true) {
        const doc = this.doc;
        if (add) doc.addPage();
        this.pageNumber += 1;
        this.bottom = doc.page.height - 68;
        doc.rect(0, 0, doc.page.width, doc.page.height).fill(COLORS.background);
        this.line('RecruitaX', this.margin, 27, this.width, 20, true, COLORS.accent);
        this.line(this.audience, this.margin, 55, this.width, 8, false, COLORS.muted);
        doc.moveTo(this.margin, 74).lineTo(doc.page.width - this.margin, 74).strokeColor(COLORS.rule).stroke();
        this.y = 92;
    }
    ensure(height) { if (this.y + height > this.bottom) this.startPage(); }
    line(text, x, y, width, size = 10, bold = false, color = COLORS.text) {
        this.doc.font(bold ? this.bold : this.regular).fontSize(size).fillColor(color)
            .text(String(text ?? ''), x, y, { width, lineBreak: false, ellipsis: true });
    }
    wrap(text, width, size, bold = false) {
        this.doc.font(bold ? this.bold : this.regular).fontSize(size);
        const lines = [];
        for (const paragraph of String(text ?? '').replace(/\r/g, '').split('\n')) {
            let current = '';
            for (const token of paragraph.split(/\s+/).filter(Boolean)) {
                const trial = current ? `${current} ${token}` : token;
                if (this.doc.widthOfString(trial) <= width) { current = trial; continue; }
                if (current) lines.push(current);
                current = '';
                for (const character of token) {
                    if (this.doc.widthOfString(current + character) > width && current) { lines.push(current); current = ''; }
                    current += character;
                }
            }
            lines.push(current);
        }
        return lines;
    }
    paragraph(text, { size = 9.5, bold = false, color = COLORS.text, gap = 9 } = {}) {
        const height = size * 1.5;
        for (const line of this.wrap(text, this.width, size, bold)) {
            this.ensure(height);
            this.line(line, this.margin, this.y, this.width, size, bold, color);
            this.y += height;
        }
        this.y += gap;
    }
    heading(title) {
        this.ensure(60);
        this.y += 6;
        this.paragraph(title, { size: 12, bold: true, color: COLORS.accent, gap: 8 });
    }
    field(label, value) { this.paragraph(`${label}: ${value ?? 'Not recorded'}`, { size: 9, gap: 4 }); }
    bar(label, value) {
        this.ensure(29);
        const y = this.y;
        const barX = this.margin + 157;
        const barWidth = this.width - 245;
        this.line(label, this.margin, y, 155, 9);
        this.doc.rect(barX, y + 3, barWidth, 7).fill(COLORS.rule);
        if (value != null && Number.isFinite(Number(value))) {
            this.doc.rect(barX, y + 3, barWidth * Math.min(100, Math.max(0, Number(value))) / 100, 7).fill(COLORS.accent);
        }
        this.line(numberText(value), barX + barWidth + 10, y, 78, 9, true);
        this.y = y + 27;
    }
    table(columns, rows) {
        const drawHeader = () => {
            this.ensure(48);
            this.doc.rect(this.margin, this.y, this.width, 27).fill(COLORS.surface);
            let x = this.margin + 5;
            columns.forEach(column => { this.line(column.label, x, this.y + 7, column.width - 10, 8, true, COLORS.accent); x += column.width; });
            this.y += 33;
        };
        drawHeader();
        for (const row of rows) {
            const cells = columns.map(column => this.wrap(row[column.key] ?? '-', column.width - 10, 8));
            const height = Math.max(...cells.map(lines => lines.length)) * 12 + 12;
            if (this.y + height > this.bottom) { this.startPage(); drawHeader(); }
            let x = this.margin + 5;
            cells.forEach((lines, index) => {
                lines.forEach((line, offset) => this.line(line, x, this.y + offset * 12, columns[index].width - 10, 8));
                x += columns[index].width;
            });
            this.y += height;
            this.doc.moveTo(this.margin, this.y - 5).lineTo(this.margin + this.width, this.y - 5).strokeColor(COLORS.rule).stroke();
        }
        this.y += 10;
    }
    finish() {
        const range = this.doc.bufferedPageRange();
        for (let index = range.start; index < range.start + range.count; index += 1) {
            this.doc.switchToPage(index);
            // Footer sits outside the normal content margin; PDFKit otherwise
            // creates an extra page while laying out this bottom-edge text.
            const bottomMargin = this.doc.page.margins.bottom;
            this.doc.page.margins.bottom = 0;
            this.line('RecruitaX | Confidential | HR makes the hiring decision', this.margin, this.doc.page.height - 38, this.width - 80, 7, false, COLORS.muted);
            this.line(`Page ${index + 1} / ${range.count}`, this.doc.page.width - this.margin - 75, this.doc.page.height - 38, 75, 7, false, COLORS.muted);
            this.doc.page.margins.bottom = bottomMargin;
        }
    }
}

const render = (title, audience, build) => new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 30, bufferPages: true,
        info: { Title: title, Author: 'RecruitaX', Subject: audience } });
    const buffers = [];
    doc.on('data', chunk => buffers.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(buffers)));
    doc.on('error', reject);
    try {
        const layout = new ReportLayout(doc, title, audience);
        layout.paragraph(title, { size: 17, bold: true });
        layout.field('Generated', dateText(new Date()));
        build(layout);
        layout.finish();
        doc.end();
    } catch (error) { doc.destroy(); reject(error); }
});

const measured = (row, name) => {
    const modality = row.explainability?.modalities?.find(item => item.modality === name);
    return modality?.available === false ? null : row[`${name}_score`];
};

export const renderInterviewPDF = (feedback, answers, role) => render(
    role === 'candidate' ? 'Your interview feedback' : 'Candidate interview review',
    role === 'candidate' ? 'Candidate copy - personal feedback' : `${role === 'admin' ? 'Administrator' : 'HR'} copy - recruitment review`,
    report => {
        report.heading('Interview details');
        report.field('Candidate', feedback.candidate_name);
        report.field('Job role', feedback.job_title);
        report.field('Company', feedback.company);
        report.field('Interview ID', feedback.interview_id);
        report.field('Completed', dateText(feedback.completed_at));
        report.field('Application status', statusLabel(feedback.application_status));
        if (feedback.reviewed_at) report.field('HR decision recorded', dateText(feedback.reviewed_at));
        if (feedback.decision_reason) report.field('HR feedback', feedback.decision_reason);
        if (role !== 'candidate') {
            report.field('Email', feedback.email);
            if (feedback.reviewer_name) report.field('Reviewed by', feedback.reviewer_name);
        }
        report.field('Analysis status', statusLabel(feedback.analysis_status || (feedback.final_score == null ? 'pending' : 'completed')));
        report.heading('Score overview');
        report.field('Assessment version', feedback.explainability?.scoringVersion || 'Legacy experimental assessment');
        report.paragraph('Scores are unvalidated advisory signals, not probabilities of job success. HR must review job-related evidence. New content-v2 assessments exclude facial and vocal confidence inference.', { size: 8, color: COLORS.muted });
        report.field('Overall AI score', numberText(feedback.final_score, ' / 100'));
        if (role !== 'candidate') report.field('Rank within this job', feedback.rank ? `#${feedback.rank}` : 'Not ranked');
        report.bar('Answer content', measured(feedback, 'nlp'));
        const modalities = feedback.explainability?.modalities;
        if (modalities?.length) {
            report.heading('Score contributions');
            report.table([{ key: 'name', label: 'Component', width: 190 }, { key: 'requested', label: 'Configured %', width: 100 },
                { key: 'applied', label: 'Applied %', width: 100 }, { key: 'contribution', label: 'Points / 100', width: report.width - 390 }],
            modalities.map(modality => ({ name: modality.label || modality.modality, requested: numberText(modality.weightRequested),
                applied: numberText(modality.weightApplied), contribution: modality.available ? numberText(modality.contribution) : 'Not measured' })));
        }
        report.heading('Measured details');
        [['Speaking pace', feedback.wpm, ' words/min'], ['Clarity', feedback.clarity_score, ' / 100'],
            ['Fluency', feedback.fluency_score, ' / 100'], ['Grammar', feedback.grammar_score, ' / 100'],
            ['Answer completeness', feedback.completeness_score, ' / 100'], ['Answer relevance', feedback.similarity_score, ' / 100']]
            .forEach(([label, value, suffix]) => report.field(label, numberText(value, suffix)));
        const coverage = feedback.explainability?.coverage;
        if (coverage) report.field('Analysis coverage', `${coverage.analysed} / ${coverage.expected} answers analysed; ${coverage.failed} failed`);
        if (feedback.ai_summary) { report.heading('AI summary'); report.paragraph(feedback.ai_summary); }
        if (feedback.analysis_error) report.field('Analysis note', feedback.analysis_error);
        report.heading('Question-by-question review');
        if (!answers.length) report.paragraph('No question responses are available.');
        for (const [index, answer] of answers.entries()) {
            report.ensure(95);
            report.paragraph(`Question ${index + 1}: ${answer.question_text}`, { bold: true });
            report.field('Answer score', answer.analysis_status === 'completed' ? numberText(answer.question_score, ' / 100') : statusLabel(answer.analysis_status));
            report.field('Answer content score', numberText(answer.nlp_score));
            report.field('Duration', numberText(answer.duration_secs, ' seconds'));
            report.ensure(55);
            report.paragraph('Recorded answer transcript', { bold: true, size: 9 });
            report.paragraph(answer.transcript?.trim() || 'No transcript is available for this answer.');
            if (answer.analysis_error) report.field('Analysis note', answer.analysis_error);
            if (isGradingInstruction(answer.model_answer)) report.field('Reference review needed', 'The reference contains grading instructions, not an example answer. Any existing similarity score needs HR review.');
            const diagnostics = answer.prosody?.diagnostics;
            if (diagnostics) {
                report.paragraph('Recording diagnostics - not used for scoring', { bold: true, size: 9 });
                if (diagnostics.audio?.available) {
                    report.field('Detected speaking rate', numberText(diagnostics.audio.words_per_minute, ' words/min of recording'));
                    report.field('Detected pauses (at least 0.5s)', `${numberText(diagnostics.audio.pause_count)}; ${numberText(diagnostics.audio.pause_seconds, ' seconds total')}`);
                    report.field('Audio level / clipped samples', `${numberText(diagnostics.audio.rms_dbfs, ' dBFS')} / ${numberText(diagnostics.audio.clipped_samples_pct, '%')}`);
                } else report.field('Audio diagnostics', diagnostics.audio?.reason || 'Not measured');
                if (diagnostics.video?.available) report.field('Video samples / brightness', `${numberText(diagnostics.video.sampled_frames)} / ${numberText(diagnostics.video.mean_brightness_pct, '%')}`);
                else report.field('Video diagnostics', diagnostics.video?.reason || 'Not measured');
                report.paragraph('Recording measurements are not evaluations of confidence, emotion or competence. Video checks sample at most three frames.', { size: 8, color: COLORS.muted });
            }
            if (role !== 'candidate' && answer.model_answer) {
                report.ensure(55);
                report.paragraph('Private reference / scoring rubric', { bold: true, size: 9, color: COLORS.accent });
                report.paragraph(answer.model_answer, { color: COLORS.muted });
            }
        }
        report.heading('How to interpret this report');
        report.paragraph('AI scores summarize the recorded interview and can contain transcription or scoring errors. Descriptive recording diagnostics are not evaluations of emotion, confidence or competence. Selection and rejection are recorded separately by HR.', { size: 8, color: COLORS.muted });
    },
);

export const reportAnalytics = rows => {
    const scored = rows.filter(row => row.final_score != null);
    const average = key => {
        const values = scored.map(row => row[key]).filter(value => value != null && Number.isFinite(Number(value))).map(Number);
        return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
    };
    return { applications: rows.length, interviewed: rows.filter(row => row.interview_status === 'completed').length,
        scored: scored.length, awaiting: rows.filter(row => row.application_status === 'under_review').length,
        selected: rows.filter(row => row.application_status === 'selected').length,
        rejected: rows.filter(row => row.application_status === 'rejected').length,
        shortlisted: rows.filter(row => row.application_status === 'shortlisted').length,
        final: average('final_score'), nlp: average('nlp_score') };
};

export const renderSummaryPDF = (rows, meta) => render(meta.title, `${meta.role === 'admin' ? 'Administrator' : 'HR'} recruitment report`, report => {
    report.field('Job scope', meta.jobTitle || 'All authorized jobs');
    report.field('Date range', `${meta.from || 'Any date'} to ${meta.to || 'Any date'} (inclusive, ${meta.timeZone || 'UTC'})`);
    report.field('Date filter uses', meta.type === 'interviews' ? 'Interview completion / scheduled date' : 'Application date');
    if (!rows.length) { report.heading('No matching records'); report.paragraph('No records match the selected job, candidates and date range.'); return; }
    const stats = reportAnalytics(rows);
    report.heading('Recruitment overview');
    report.paragraph(`${stats.applications} applications | ${stats.interviewed} completed interviews | ${stats.scored} scored`);
    report.paragraph(`${stats.awaiting} awaiting HR | ${stats.shortlisted} shortlisted | ${stats.selected} selected | ${stats.rejected} rejected`);
    if (['interviews', 'full'].includes(meta.type)) {
        report.heading('Interview analytics');
        report.field('Average AI score', numberText(stats.final, ' / 100'));
        report.bar('Average answer content', stats.nlp);
        const bands = [[90, 101, '90 - 100'], [70, 90, '70 - below 90'], [50, 70, '50 - below 70'], [0, 50, 'Below 50']];
        bands.forEach(([min, max, label]) => report.field(`Scores: ${label}`, rows.filter(row => row.final_score != null && Number(row.final_score) >= min && Number(row.final_score) < max).length));
        report.heading('Results by job role');
        const roles = [...new Set(rows.map(row => row.job_id))];
        report.table([{ key: 'role', label: 'Job role', width: 237 }, { key: 'scored', label: 'Scored', width: 70 },
            { key: 'average', label: 'Average', width: 90 }, { key: 'selected', label: 'Selected', width: report.width - 397 }],
        roles.map(id => { const group = rows.filter(row => row.job_id === id); const metrics = reportAnalytics(group);
            return { role: group[0].job_title, scored: metrics.scored, average: numberText(metrics.final), selected: metrics.selected }; }));
    }
    report.heading(meta.type === 'shortlisted' ? 'HR shortlist' : 'Applicant register');
    report.table([{ key: 'candidate', label: 'Candidate', width: 142 }, { key: 'role', label: 'Job role', width: 135 },
        { key: 'status', label: 'HR status', width: 110 }, { key: 'score', label: 'AI score', width: 65 }, { key: 'rank', label: 'Role rank', width: report.width - 452 }],
    rows.map(row => ({ candidate: row.candidate_name, role: row.job_title, status: statusLabel(row.application_status),
        score: row.final_score == null ? 'Pending' : numberText(row.final_score), rank: row.rank ? `#${row.rank}` : '-' })));
    if (meta.type === 'full') {
        report.heading('Applicant details');
        rows.forEach(row => {
            report.ensure(100);
            report.paragraph(`${row.candidate_name} | ${row.job_title}`, { bold: true });
            report.field('Email', row.email); report.field('Applied', dateText(row.applied_at));
            report.field('HR status', statusLabel(row.application_status));
            report.field('Interview', statusLabel(row.interview_status));
            report.field('Analysis', statusLabel(row.analysis_status));
            if (row.reviewed_at) report.field('Decision recorded', dateText(row.reviewed_at));
            if (row.reviewer_name) report.field('Reviewed by', row.reviewer_name);
            if (row.decision_reason) report.field('Decision notes', row.decision_reason);
            if (row.ai_summary) report.paragraph(row.ai_summary);
        });
    }
});
