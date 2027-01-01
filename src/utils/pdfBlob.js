/** Turn a PDF blob response into a Blob, or throw the API error hidden in a JSON blob. */
export async function readPdfBlob(response) {
  const data = response?.data;
  const contentType = String(response?.headers?.['content-type'] || data?.type || '').toLowerCase();
  if (!data) throw new Error('PDF file not available');

  const asBlob = data instanceof Blob ? data : new Blob([data], { type: contentType || 'application/pdf' });
  if (contentType.includes('application/json') || asBlob.type.includes('json')) {
    throw new Error(await messageFromBlob(asBlob, 'Failed to load PDF'));
  }

  const header = await asBlob.slice(0, 4).text();
  if (header !== '%PDF') {
    throw new Error(await messageFromBlob(asBlob, 'PDF file not available'));
  }
  return new Blob([asBlob], { type: 'application/pdf' });
}

export async function pdfErrorMessage(error, fallback = 'Failed to load PDF') {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    return messageFromBlob(data, fallback);
  }
  if (typeof error === 'string' && error.trim()) return error;
  return error?.response?.data?.message || error?.response?.data?.error || error?.message || fallback;
}

async function messageFromBlob(blob, fallback) {
  try {
    const text = await blob.text();
    const parsed = JSON.parse(text);
    return parsed?.error || parsed?.message || fallback;
  } catch (_) {
    return fallback;
  }
}
