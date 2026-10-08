/** Validate the file before telling the browser to download it. */
export async function saveBlob(blob: Blob, filename: string): Promise<void> {
  if (!(blob instanceof Blob) || blob.size === 0) throw new Error('The server returned an empty report. Please retry.');
  if (blob.type.includes('json')) {
    throw new Error(await readBlobError(blob) || 'The server returned an error instead of a report.');
  }
  if (filename.toLowerCase().endsWith('.pdf') && await blob.slice(0, 5).text() !== '%PDF-') {
    throw new Error('The server did not return a valid PDF. Please retry.');
  }
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  const cleanup = () => {
    // Once click() succeeds, housekeeping must not report a generation failure.
    try { link.remove(); } catch { /* the browser may already have removed it */ }
    try { window.URL.revokeObjectURL(url); } catch { /* best-effort release */ }
  };
  try {
    document.body.appendChild(link);
    link.click();
  } catch {
    cleanup();
    throw new Error('The report was generated, but the browser could not start the download. Check download permissions and retry.');
  }
  // Do not revoke synchronously: the browser may not have consumed the URL yet.
  window.setTimeout(cleanup, 60_000);
}

export async function readBlobError(value: unknown): Promise<string | null> {
  try {
    const parsed: unknown = value instanceof Blob ? JSON.parse(await value.text()) : value;
    if (parsed && typeof parsed === 'object' && 'detail' in parsed && typeof parsed.detail === 'string') return parsed.detail;
  } catch { /* non-JSON response */ }
  return null;
}

export async function reportErrorMessage(error: unknown, fallback = 'Could not generate the report. Please retry.'): Promise<string> {
  const response = (error as { response?: { data?: unknown } } | null)?.response;
  const detail = await readBlobError(response?.data);
  if (detail) return detail;
  if (!response && error instanceof Error) {
    if (error.message === 'Network Error') return 'Report connection interrupted. Check that the backend is running, then retry.';
    return error.message;
  }
  return fallback;
}
