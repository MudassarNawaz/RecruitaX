#!/usr/bin/env node
// Compatibility entry point for the former system-test command.
// The old implementation registered fixed test accounts and created jobs in
// the developer's real database. This suite uses a temporary schema instead.
console.log('Running the isolated RecruitaX integration regression suite...');
await import('./test-reports-decisions.js');
