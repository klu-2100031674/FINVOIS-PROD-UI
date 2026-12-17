import React from 'react';

/**
 * Optional note for people who cannot open the Excel table.
 * Left blank on purpose when they have nothing to add.
 */
const OptionalFillerMessage = ({ value, onChange }) => (
  <div className="mt-6 bg-white border border-gray-200 rounded-xl p-4">
    <label htmlFor="optional-filler-message" className="block text-sm font-medium text-gray-800 mb-1">
      Message <span className="text-gray-400 font-normal">(optional)</span>
    </label>
    <p className="text-xs text-gray-500 mb-2">
      Add a note for the team if something could not be entered in the form. Leave this blank if you have nothing to add.
    </p>
    <textarea
      id="optional-filler-message"
      rows={3}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-1 focus:ring-purple-500 resize-y"
      placeholder="Optional message"
    />
  </div>
);

export default OptionalFillerMessage;
