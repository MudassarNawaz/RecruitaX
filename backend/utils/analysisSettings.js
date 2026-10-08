import pool from '../db/pool.js';

export const DEFAULT_ANALYSIS_SETTINGS = Object.freeze({
    speech_model: 'base', transcription_language: 'en',
    semantic_weight: 70, min_transcript_words: 5,
    audio_diagnostics: true, video_diagnostics: true,
});
export const SPEECH_MODELS = ['base'];
export const validateAnalysisSettings = (value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return 'Analysis settings must be an object.';
    if (Object.keys(value).some(key => !Object.hasOwn(DEFAULT_ANALYSIS_SETTINGS, key))) return 'Unsupported analysis setting.';
    if (!SPEECH_MODELS.includes(value.speech_model)) return 'Select a supported Whisper model.';
    if (!['en', 'ur', 'auto'].includes(value.transcription_language)) return 'Select English, Urdu or automatic language detection.';
    if (!Number.isInteger(value.semantic_weight) || value.semantic_weight < 50 || value.semantic_weight > 100) return 'Semantic weight must be 50–100; the remainder measures reference-term coverage.';
    if (!Number.isInteger(value.min_transcript_words) || value.min_transcript_words < 1 || value.min_transcript_words > 50) return 'Minimum transcript length must be 1–50 words.';
    if (typeof value.audio_diagnostics !== 'boolean' || typeof value.video_diagnostics !== 'boolean') return 'Diagnostic settings must be true or false.';
    return null;
};
export const getAnalysisSettings = async () => {
    const { rows } = await pool.query('SELECT analysis_settings FROM ai_config WHERE job_id IS NULL LIMIT 1');
    const settings = { ...DEFAULT_ANALYSIS_SETTINGS, ...rows[0]?.analysis_settings, speech_model: 'base' };
    const error = validateAnalysisSettings(settings);
    if (error) throw new Error(`Invalid stored analysis configuration: ${error}`);
    return settings;
};
