import { useCallback, useEffect, useState } from 'react';
import { templateAPI } from '../api/endpoints';

/** 'frcc1', 'Format CC1' and 'CC1' are the same template (same rule as the API). */
export const templateIdKey = (templateId) =>
  String(templateId || '').trim().toUpperCase().replace(/^(FRCC|FORMAT CC)(?=\d+$)/, 'CC');

/**
 * Which templates can be chosen for a new report, from Template Configuration.
 * Everything counts as active until the list is loaded, or if it cannot be loaded: the API
 * refuses deactivated templates in any case.
 */
export default function useActiveTemplates() {
  const [activeKeys, setActiveKeys] = useState(null);

  useEffect(() => {
    let cancelled = false;
    templateAPI.getTemplates({ limit: 200 })
      .then((response) => {
        const templates = response?.data?.templates || response?.data;
        if (!cancelled && Array.isArray(templates)) {
          setActiveKeys(new Set(templates.map((template) => templateIdKey(template.id || template.template_id))));
        }
      })
      .catch((error) => console.error('Failed to load the active templates:', error));
    return () => {
      cancelled = true;
    };
  }, []);

  return useCallback(
    (templateId) => !activeKeys || activeKeys.has(templateIdKey(templateId)),
    [activeKeys]
  );
}
