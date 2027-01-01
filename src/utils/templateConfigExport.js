/**
 * Save the Template Config export of the API as a JSON file, exactly as it was received.
 * Throws when the response is not a complete export.
 */
export async function downloadTemplateConfigExport(blob) {
  const text = await blob.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    // reported below
  }
  if (!Array.isArray(data?.records) || data.records.length !== data.record_count) {
    throw new Error('The server did not return a complete template configuration export');
  }

  const source = String(data.database || 'database').replace(/[^\w-]/g, '_');
  const fileName = `template-config-${source}-${String(data.exported_at).slice(0, 10)}.json`;
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  return { count: data.record_count, fileName };
}
