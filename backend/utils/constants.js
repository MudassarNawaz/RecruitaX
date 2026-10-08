// backend/utils/constants.js — values that must agree across routes.
//
// `QUESTIONS_PER_INTERVIEW` used to be a bare `LIMIT 5` written out in three
// separate places (jobs apply, practice interview, and implicitly in the UI),
// which meant the number of questions a job page advertised could disagree with
// the number actually attached to the interview.
export const QUESTIONS_PER_INTERVIEW = 5;

export default { QUESTIONS_PER_INTERVIEW };
