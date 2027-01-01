import React from 'react';
import { X } from 'lucide-react';

const ACTION_LABELS = {
  create: { label: 'Will be created', className: 'bg-green-100 text-green-700' },
  update: { label: 'Missing settings will be filled in', className: 'bg-amber-100 text-amber-800' },
  unchanged: { label: 'Skipped, nothing is missing', className: 'bg-gray-100 text-gray-600' },
};

/** What "Import from meta.json" is going to do, before anything is changed. */
const ImportTemplatesModal = ({ templates, importing, onConfirm, onClose }) => {
  const changes = templates.filter((template) => template.action !== 'unchanged').length;

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div role="dialog" aria-label="Import from meta.json" className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] flex flex-col">
        <div className="border-b border-gray-200 p-6 flex justify-between items-start">
          <div>
            <h2 className="text-xl font-bold text-gray-800">Import from meta.json</h2>
            <p className="text-sm text-gray-500 mt-1">
              Creates missing templates and fills settings that were never saved. Saved settings and deleted sheets are not changed.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="text-gray-400 hover:text-gray-600">
            <X size={24} />
          </button>
        </div>

        <ul className="p-6 space-y-3 overflow-y-auto">
          {templates.map((template) => (
            <li key={template.template_id} className="text-sm border-b border-gray-100 pb-3">
              <div className="flex items-center justify-between gap-3">
                <span className="font-medium text-gray-800">{template.name}</span>
                <span className={`text-xs px-2 py-0.5 rounded-full ${ACTION_LABELS[template.action].className}`}>
                  {ACTION_LABELS[template.action].label}
                </span>
              </div>
              {template.action === 'update' && (
                <p className="text-xs text-gray-600 mt-1">Filled in: {template.filled.join(', ')}</p>
              )}
              {template.action !== 'create' && (
                <p className="text-xs text-gray-500 mt-1">{template.preserved.length} saved settings kept</p>
              )}
              {template.notes.map((note) => (
                <p key={note} className="text-xs text-gray-500">{note}</p>
              ))}
            </li>
          ))}
        </ul>

        <div className="border-t border-gray-200 p-6 flex justify-end gap-3">
          <button type="button" onClick={onClose} className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200">
            {changes ? 'Cancel' : 'Close'}
          </button>
          {changes > 0 && (
            <button
              type="button"
              onClick={onConfirm}
              disabled={importing}
              className="px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:opacity-50"
            >
              {importing ? 'Importing...' : `Import ${changes} template${changes === 1 ? '' : 's'}`}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default ImportTemplatesModal;
