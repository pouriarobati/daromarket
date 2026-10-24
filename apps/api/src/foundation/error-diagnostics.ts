// Keep diagnostics actionable without logging untrusted SQL, request data or error messages.
export function safeDiagnosticCode(error: unknown): string {
  if (error instanceof Error && error.message === 'Response contract failure')
    return 'ResponseContractFailure';

  const state =
    error && typeof error === 'object' && 'code' in error ? error.code : undefined;
  if (typeof state === 'string' && /^[0-9A-Z]{5}$/.test(state)) return 'SQLSTATE_' + state;

  return 'UnhandledException';
}
