/**
 * Template Metadata
 * Configuration for all available Excel templates
 */

const templates = [
  {
    name: 'Format CC1 Test',
    id: 'frcc1',
    description: 'A test template for CC1',
    version: '1.0.0',
    author: 'CA',
    
    // Sheets configuration
    initialHide: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FixedAssetSch',
    ],
    initialRemoveFormulas: ['FinalWorkings'],
    
    // After generation configuration
    afterGenerateRemoveFormulas: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FinalWorkings',
      'FixedAssetSch',
    ],
    afterGenerateHide: ['Assumptions.1', 'wc'],
    afterGenerateLock: ['Coverpage'],
    
    lastModified: '2024-10-01T12:00:00Z',
    createdAt: '2023-10-01T12:00:00Z',
    
    properties: {
      'No Of Years': 1,
      'Type of Report': 'CC',
    },
  },
  {
    name: 'Gold Loan',
    id: 'GOLD_LOAN',
    description: 'Gold loan CMA report (CC1 layout)',
    version: '1.0.0',
    author: 'CA',
    initialHide: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FixedAssetSch',
    ],
    initialRemoveFormulas: ['FinalWorkings'],
    afterGenerateRemoveFormulas: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FinalWorkings',
      'FixedAssetSch',
    ],
    afterGenerateHide: ['Assumptions.1', 'wc'],
    afterGenerateLock: ['Coverpage'],
    lastModified: '2024-10-01T12:00:00Z',
    createdAt: '2023-10-01T12:00:00Z',
    properties: {
      'No Of Years': 1,
      'Type of Report': 'GOLD_LOAN',
    },
  },
  {
    name: 'Format CC2',
    id: 'frcc2',
    description: 'Credit Card Application - Audited & Provisional Statements',
    version: '1.0.0',
    author: 'CA',
    
    // Sheets configuration
    initialHide: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FixedAssetSch',
    ],
    initialRemoveFormulas: ['FinalWorkings'],
    
    // After generation configuration
    afterGenerateRemoveFormulas: [
      'wc',
      'Assumptions.1',
      'plbs',
      'Coverpage',
      'RATIO',
      'MPBF ',
      'Nayak',
      'Depsch',
      'FinalWorkings',
      'FixedAssetSch',
    ],
    afterGenerateHide: ['Assumptions.1', 'wc'],
    afterGenerateLock: ['Coverpage'],
    
    lastModified: '2024-10-01T12:00:00Z',
    properties: {
      'No Of Years': 1,
      'Type of Report': 'CC',
    },
  },
  {
    name: 'JCB Vehicle',
    id: 'TERM_LOAN_JCB_VEHICLE',
    description: 'Term Loan Application for JCB Vehicles',
    version: '1.0.0',
    author: 'CA',
    properties: {
      'No Of Years': 7,
      'Type of Report': 'TERM_LOAN',
    },
  },
  {
    name: 'Tractor Vehicle',
    id: 'TERM_LOAN_TRACTOR_VEHICLE',
    description: 'Term Loan Application for Tractor Vehicles',
    version: '1.0.0',
    author: 'CA',
    properties: {
      'No Of Years': 7,
      'Type of Report': 'TERM_LOAN',
    },
  },
  {
    name: 'Tipper Vehicle',
    id: 'TERM_LOAN_TIPPER_VEHICLE',
    description: 'Term Loan Application for Tipper Vehicles',
    version: '1.0.0',
    author: 'CA',
    properties: {
      'No Of Years': 7,
      'Type of Report': 'TERM_LOAN',
    },
  },
  {
    name: 'Format CC3',
    id: 'frcc3',
    description: 'Credit assessment with audited and provisional statements',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 1, 'Type of Report': 'CC' },
  },
  {
    name: 'Format CC4',
    id: 'frcc4',
    description: 'Credit assessment with audited and provisional statements',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 1, 'Type of Report': 'CC' },
  },
  {
    name: 'Format CC5',
    id: 'frcc5',
    description: 'Credit assessment with audited and provisional statements',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 1, 'Type of Report': 'CC' },
  },
  {
    name: 'Format CC6',
    id: 'frcc6',
    description: 'Credit assessment with new asset and gross asset schedules',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 1, 'Type of Report': 'CC' },
  },
  {
    name: 'Format CC7',
    id: 'frcc7',
    description: 'Credit assessment with new asset and gross asset schedules',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 1, 'Type of Report': 'CC' },
  },
  {
    name: 'Term Loan (Service, Without Stock)',
    id: 'TERM_LOAN_SERVICE_WITHOUT_STOCK',
    description: 'Term loan for a service business without stock',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'Term Loan (Manufacturing / Service With Stock)',
    id: 'TERM_LOAN_MANUFACTURING_SERVICE_WITH_STOCK',
    description: 'Term loan for manufacturing or a service business with stock',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'Stock Form',
    id: 'STOCK_FORM',
    description: 'Stock Form term loan report',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 15, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'Term Loan + CC',
    id: 'TERM_LOAN_CC',
    description: 'Term loan combined with a cash-credit limit',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'EV Commercial Vehicle',
    id: 'TERM_LOAN_EV_VEHICLE',
    description: 'Term loan for an electric commercial vehicle',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'Other Than EV Commercial Vehicle',
    id: 'TERM_LOAN_OTHER_THAN_EV_VEHICLE',
    description: 'Term loan for a commercial vehicle other than EV',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
  {
    name: 'Drone Vehicle',
    id: 'TERM_LOAN_DRONE_VEHICLE',
    description: 'Term loan for a drone',
    version: '1.0.0',
    author: 'CA',
    properties: { 'No Of Years': 7, 'Type of Report': 'TERM_LOAN' },
  },
];

/**
 * Get all templates
 */
export const getTemplates = () => {
  return templates;
};

/**
 * Get template by ID
 */
export const getTemplateById = (templateId) => {
  return templates.find((template) => template.id === templateId);
};

/**
 * Get template metadata
 */
export const getTemplateMetadata = (templateId) => {
  const template = getTemplateById(templateId);
  if (!template) return null;

  return {
    name: template.name,
    id: template.id,
    description: template.description,
    version: template.version,
    author: template.author,
    properties: template.properties,
  };
};

/**
 * Get template sheet configuration
 */
export const getTemplateSheetConfig = (templateId) => {
  const template = getTemplateById(templateId);
  if (!template) return null;

  return {
    initialHide: template.initialHide || [],
    initialRemoveFormulas: template.initialRemoveFormulas || [],
    afterGenerateRemoveFormulas: template.afterGenerateRemoveFormulas || [],
    afterGenerateHide: template.afterGenerateHide || [],
    afterGenerateLock: template.afterGenerateLock || [],
  };
};

export default {
  getTemplates,
  getTemplateById,
  getTemplateMetadata,
  getTemplateSheetConfig,
};
