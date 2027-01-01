import React, { useEffect, useState } from 'react';
import { 
  Plus, 
  Edit2, 
  Trash2, 
  DollarSign, 
  Save, 
  X, 
  FileSpreadsheet,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  Settings,
  Upload,
  Download,
  RefreshCw,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import { AdminLayout } from '../../components/layouts';
import api, { apiErrorMessage } from '../../api/apiClient';
import ImportTemplatesModal from '../../components/admin/ImportTemplatesModal';
import { downloadTemplateConfigExport } from '../../utils/templateConfigExport';
import toast from 'react-hot-toast';

const REPORT_TYPES = [
  { value: 'CC', label: 'Cash Credit (CC)' },
  { value: 'TERM_LOAN', label: 'Term Loan' },
  { value: 'HOUSING_LOAN', label: 'Housing Loan' },
  { value: 'BUSINESS_LOAN', label: 'Business Loan' },
  { value: 'PERSONAL_LOAN', label: 'Personal Loan' },
  { value: 'VEHICLE_LOAN', label: 'Vehicle Loan' },
  { value: 'GOLD_LOAN', label: 'Gold Loan' },
  { value: 'OTHER', label: 'Other' }
];

const parseSheetNames = (text) => text.split(',').map((name) => name.trim()).filter(Boolean);

/** Comma-separated sheet names. Keeps the typed text, so commas and spaces can be entered. */
const SheetNamesInput = ({ label, value, onChange, placeholder }) => {
  const [text, setText] = useState(value.join(', '));
  return (
    <label className="block">
      <span className="block text-sm font-medium text-gray-700 mb-1">{label}</span>
      <input
        type="text"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(parseSheetNames(e.target.value));
        }}
        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
        placeholder={placeholder}
      />
    </label>
  );
};

/** Rows in the given order of sheet names; names that are not listed stay at the end. */
const sortSheetRows = (rows, order = []) => {
  const rank = (row) => {
    const position = order.indexOf(row.sheet_name);
    return position === -1 ? order.length : position;
  };
  return [...rows].sort((a, b) => rank(a) - rank(b));
};

const WORKBOOK_NAMES = { default: 'up to 7 years', above_7_years: 'above 7 years' };

/** Where a sheet cannot be offered or printed, e.g. "Hidden in workbook (above 7 years)". */
const getAvailabilityNotes = (availability = {}) => {
  const workbooks = Object.entries(availability);
  return workbooks
    .filter(([, state]) => state !== 'available')
    .map(([workbook, state]) => {
      const problem = state === 'hidden' ? 'Hidden in workbook' : 'Not in workbook';
      return workbooks.length > 1 ? `${problem} (${WORKBOOK_NAMES[workbook]})` : problem;
    });
};

// Analysis sheets and workbook of an existing template are sent only when changed
const EMPTY_REPORT_SETTINGS = {
  analysisChanged: false,
  analysisReordered: false,
  path: '',
  pathAbove7: '',
  savedPath: '',
  savedPathAbove7: '',
  effective: null, // what report generation uses now (from the API)
};

const AdminTemplateConfigPage = () => {
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPricingModal, setShowPricingModal] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState(null);
  const [expandedTemplate, setExpandedTemplate] = useState(null);
  const [migrating, setMigrating] = useState(false);
  const [importPreview, setImportPreview] = useState(null);
  const [exporting, setExporting] = useState(false);
  
  const [formData, setFormData] = useState({
    template_id: '',
    name: '',
    description: '',
    version: '1.0.0',
    author: 'CA',
    report_type: 'CC',
    properties: {
      no_of_years: 1,
      type_of_report: 'CC'
    },
    initial_hide: [],
    initial_remove_formulas: [],
    after_generate_remove_formulas: [],
    after_generate_hide: [],
    after_generate_lock: [],
    analysis_sheets: [],
    is_active: true,
    is_featured: false,
    display_order: 0
  });

  const [reportSettings, setReportSettings] = useState(EMPTY_REPORT_SETTINGS);

  const [pricingData, setPricingData] = useState({
    base_price: 0,
    credits_required: 1,
    currency: 'INR',
    sheet_pricing: []
  });

  useEffect(() => {
    fetchTemplates();
  }, []);

  const fetchTemplates = async () => {
    try {
      setLoading(true);
      const response = await api.get('/template-config/admin/all', { params: { limit: 100 } });
      setTemplates(response.data?.data?.templates || []);
    } catch (error) {
      console.error('Error fetching templates:', error);
      toast.error(apiErrorMessage(error, 'Failed to fetch templates'));
    } finally {
      setLoading(false);
    }
  };

  const handlePreviewImport = async () => {
    try {
      setMigrating(true);
      const response = await api.post('/template-config/migrate-from-meta');
      setImportPreview(response.data.data.templates);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'The import could not be prepared'));
    } finally {
      setMigrating(false);
    }
  };

  const handleConfirmImport = async () => {
    try {
      setMigrating(true);
      const response = await api.post('/template-config/migrate-from-meta', { confirm: true });
      const { created, updated, unchanged, errors = [] } = response.data.data;
      toast.success(`Import complete. Created: ${created}, filled in: ${updated}, skipped: ${unchanged}`);
      if (errors.length) {
        toast.error(`Not imported: ${errors.map((item) => `${item.id} (${item.error})`).join(', ')}`);
      }
      setImportPreview(null);
      fetchTemplates();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Import failed'));
    } finally {
      setMigrating(false);
    }
  };

  const handleExport = async (event) => {
    if (event.detail > 1) return; // the second click of a double click
    try {
      setExporting(true);
      const response = await api.get('/template-config/admin/export', { responseType: 'blob' });
      const { count, fileName } = await downloadTemplateConfigExport(response.data);
      toast.success(`Downloaded ${count} template records: ${fileName}`);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'The template configuration could not be downloaded'));
    } finally {
      setExporting(false);
    }
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    
    if (name.startsWith('properties.')) {
      const propName = name.split('.')[1];
      setFormData(prev => ({
        ...prev,
        properties: {
          ...prev.properties,
          [propName]: type === 'number' ? parseInt(value) : value
        }
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: type === 'checkbox' ? checked : (type === 'number' ? parseInt(value) : value)
      }));
    }
  };

  const setSheetList = (field) => (sheets) => {
    setFormData(prev => ({ ...prev, [field]: sheets }));
  };

  const updateReportSettings = (changes) => {
    setReportSettings(prev => ({ ...prev, ...changes }));
  };

  const loadReportSettings = async (template) => {
    const path = template.excel_file?.path || '';
    const pathAbove7 = template.excel_file?.path_above_7_years || '';
    const templateId = template.template_id;
    setReportSettings({
      ...EMPTY_REPORT_SETTINGS, templateId, path, pathAbove7, savedPath: path, savedPathAbove7: pathAbove7
    });
    try {
      const response = await api.get(`/template-config/admin/${encodeURIComponent(templateId)}/report-config`);
      const effective = response.data.data;
      setReportSettings(prev => {
        // Another template may have been opened while this one was loading
        if (prev.templateId !== templateId) return prev;
        return { ...prev, effective };
      });
      // Show the analysis sheets in the order they are printed
      setFormData(prev => (prev.template_id === templateId
        ? { ...prev, analysis_sheets: sortSheetRows(prev.analysis_sheets, effective.analysis_sheet_order) }
        : prev));
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to load the report sheets of this template'));
    }
  };

  /** Workbook paths and the order flag, only when changed, so other edits never freeze the default order. */
  const getReportSettingChanges = () => {
    const { analysisReordered, path, pathAbove7, savedPath, savedPathAbove7 } = reportSettings;
    const excelFile = {
      ...(path.trim() !== savedPath && { path: path.trim() }),
      ...(pathAbove7.trim() !== savedPathAbove7 && { path_above_7_years: pathAbove7.trim() })
    };
    return {
      ...(analysisReordered && { analysis_order_configured: true }),
      ...(Object.keys(excelFile).length > 0 && { excel_file: excelFile })
    };
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const payload = { ...formData, ...getReportSettingChanges() };
    if (editMode && !reportSettings.analysisChanged) delete payload.analysis_sheets;
    
    try {
      if (editMode && selectedTemplate) {
        await api.put(`/template-config/${encodeURIComponent(selectedTemplate.template_id)}`, payload);
        toast.success('Template updated successfully');
      } else {
        await api.post('/template-config', payload);
        toast.success('Template created successfully');
      }
      
      fetchTemplates();
      resetForm();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to save template'));
    }
  };

  const handleEdit = (template) => {
    setSelectedTemplate(template);
    setFormData({
      template_id: template.template_id,
      name: template.name,
      description: template.description || '',
      version: template.version || '1.0.0',
      author: template.author || 'CA',
      report_type: template.report_type,
      properties: template.properties || { no_of_years: 1, type_of_report: 'CC' },
      initial_hide: template.initial_hide || [],
      initial_remove_formulas: template.initial_remove_formulas || [],
      after_generate_remove_formulas: template.after_generate_remove_formulas || [],
      after_generate_hide: template.after_generate_hide || [],
      after_generate_lock: template.after_generate_lock || [],
      analysis_sheets: template.analysis_sheets || [],
      is_active: template.is_active,
      is_featured: template.is_featured || false,
      display_order: template.display_order || 0
    });
    setEditMode(true);
    setShowModal(true);
    loadReportSettings(template);
  };

  const handleEditPricing = (template) => {
    setSelectedTemplate(template);
    setPricingData({
      base_price: template.pricing?.base_price || 0,
      credits_required: template.pricing?.credits_required || 1,
      currency: template.pricing?.currency || 'INR',
      sheet_pricing: template.pricing?.sheet_pricing || []
    });
    setShowPricingModal(true);
  };

  const handleSavePricing = async () => {
    try {
      await api.patch(`/template-config/${selectedTemplate.template_id}/pricing`, pricingData);
      toast.success('Pricing updated successfully');
      fetchTemplates();
      setShowPricingModal(false);
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update pricing'));
    }
  };

  const handleAddSheetPricing = () => {
    setPricingData(prev => ({
      ...prev,
      sheet_pricing: [
        ...prev.sheet_pricing,
        { sheet_name: '', display_name: '', price: 0, is_included: true, is_optional: false, is_visible: true }
      ]
    }));
  };

  const handleSheetPricingChange = (index, field, value) => {
    setPricingData(prev => ({
      ...prev,
      sheet_pricing: prev.sheet_pricing.map((sp, i) => 
        i === index ? { ...sp, [field]: value } : sp
      )
    }));
  };

  const handleRemoveSheetPricing = (index) => {
    setPricingData(prev => ({
      ...prev,
      sheet_pricing: prev.sheet_pricing.filter((_, i) => i !== index)
    }));
  };

  const updateAnalysisSheets = (update) => {
    setFormData(prev => ({ ...prev, analysis_sheets: update(prev.analysis_sheets) }));
    updateReportSettings({ analysisChanged: true });
  };

  const handleAddAnalysisSheet = () => {
    updateAnalysisSheets(sheets => [
      ...sheets,
      { sheet_name: '', display_name: '', required: false, is_visible: true, amount_display: '' }
    ]);
  };

  const handleAnalysisSheetChange = (index, field, value) => {
    updateAnalysisSheets(sheets => sheets.map((sheet, i) =>
      i === index ? { ...sheet, [field]: value } : sheet
    ));
  };

  const handleRemoveAnalysisSheet = (index) => {
    updateAnalysisSheets(sheets => sheets.filter((_, i) => i !== index));
  };

  const handleMoveAnalysisSheet = (index, offset) => {
    updateAnalysisSheets(sheets => {
      const next = [...sheets];
      [next[index], next[index + offset]] = [next[index + offset], next[index]];
      return next;
    });
    updateReportSettings({ analysisReordered: true });
  };

  // The rows of an existing template are in print order once its settings are loaded
  const canMoveAnalysisSheets = !editMode || Boolean(reportSettings.effective);

  const handleDelete = async (templateId) => {
    if (window.confirm('Are you sure you want to delete this template?')) {
      try {
        await api.delete(`/template-config/${templateId}`);
        toast.success('Template deleted successfully');
        fetchTemplates();
      } catch (error) {
        toast.error(apiErrorMessage(error, 'Failed to delete template'));
      }
    }
  };

  const handleToggleStatus = async (template) => {
    try {
      await api.patch(`/template-config/${template.template_id}/status`, {
        is_active: !template.is_active
      });
      toast.success(`Template ${template.is_active ? 'deactivated' : 'activated'}`);
      fetchTemplates();
    } catch (error) {
      toast.error(apiErrorMessage(error, 'Failed to update status'));
    }
  };

  const resetForm = () => {
    setFormData({
      template_id: '',
      name: '',
      description: '',
      version: '1.0.0',
      author: 'CA',
      report_type: 'CC',
      properties: { no_of_years: 1, type_of_report: 'CC' },
      initial_hide: [],
      initial_remove_formulas: [],
      after_generate_remove_formulas: [],
      after_generate_hide: [],
      after_generate_lock: [],
      analysis_sheets: [],
      is_active: true,
      is_featured: false,
      display_order: 0
    });
    setReportSettings(EMPTY_REPORT_SETTINGS);
    setSelectedTemplate(null);
    setEditMode(false);
    setShowModal(false);
  };

  const handleAddTemplate = () => {
    resetForm();
    setShowModal(true);
  };

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-600"></div>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      {/* Header */}
      <div className="mb-6 flex flex-col md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-gray-800 font-['Manrope']">Template Configuration</h1>
          <p className="text-gray-500 mt-1">Manage Excel templates and pricing</p>
        </div>
        <div className="flex gap-3 mt-4 md:mt-0">
          <button
            onClick={handlePreviewImport}
            disabled={migrating}
            className="flex items-center px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            <RefreshCw size={18} className={`mr-2 ${migrating ? 'animate-spin' : ''}`} />
            {migrating ? 'Checking...' : 'Import from meta.json'}
          </button>
          <button
            onClick={handleExport}
            disabled={exporting}
            className="flex items-center px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors disabled:opacity-50"
          >
            <Download size={18} className={`mr-2 ${exporting ? 'animate-pulse' : ''}`} />
            {/* The label keeps its space, so that the buttons beside it do not move under the pointer */}
            <span className="grid">
              <span className={`col-start-1 row-start-1 ${exporting ? 'invisible' : ''}`}>
                Download Complete Template Config (JSON)
              </span>
              {exporting && <span className="col-start-1 row-start-1 self-center">Downloading...</span>}
            </span>
          </button>
          <button
            onClick={handleAddTemplate}
            className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
          >
            <Plus size={18} className="mr-2" />
            Add Template
          </button>
        </div>
      </div>

      {/* Template List */}
      <div className="space-y-4">
        {templates.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl shadow-md">
            <FileSpreadsheet className="mx-auto text-gray-300" size={48} />
            <p className="text-gray-500 mt-4">No templates configured yet</p>
            <p className="text-sm text-gray-400 mt-2">
              Click "Import from meta.json" to create the standard templates
            </p>
          </div>
        ) : (
          templates.map((template) => (
            <div
              key={template._id}
              className={`bg-white rounded-xl shadow-md border-l-4 ${
                template.is_active ? 'border-green-500' : 'border-gray-300'
              }`}
            >
              {/* Template Header */}
              <div className="p-6">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`p-3 rounded-lg ${template.is_active ? 'bg-purple-100' : 'bg-gray-100'}`}>
                      <FileSpreadsheet className={template.is_active ? 'text-purple-600' : 'text-gray-400'} size={24} />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-gray-800">{template.name}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <span className="text-xs px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full">
                          {template.template_id}
                        </span>
                        <span className="text-xs px-2 py-0.5 bg-gray-100 text-gray-600 rounded-full">
                          {template.report_type}
                        </span>
                        <span className={`text-xs px-2 py-0.5 rounded-full ${
                          template.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'
                        }`}>
                          {template.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex items-center gap-2">
                    {/* Pricing Badge */}
                    <div className="text-right mr-4">
                      <p className="text-xl font-bold text-gray-800">
                        ₹{template.effective_price ?? template.pricing?.base_price ?? 0}
                      </p>
                      <p className="text-xs text-gray-500">
                        {template.pricing?.credits_required || 1} credit(s)
                      </p>
                    </div>
                    
                    {/* Action Buttons */}
                    <button
                      onClick={() => handleEditPricing(template)}
                      className="p-2 text-green-600 hover:bg-green-50 rounded-lg transition-colors"
                      title="Edit Pricing"
                    >
                      <DollarSign size={18} />
                    </button>
                    <button
                      onClick={() => handleEdit(template)}
                      className="p-2 text-[#7e22ce] hover:bg-purple-50 rounded-lg transition-colors"
                      title="Edit Template"
                    >
                      <Edit2 size={18} />
                    </button>
                    <button
                      onClick={() => handleToggleStatus(template)}
                      className={`p-2 rounded-lg transition-colors ${
                        template.is_active 
                          ? 'text-yellow-600 hover:bg-yellow-50' 
                          : 'text-green-600 hover:bg-green-50'
                      }`}
                      title={template.is_active ? 'Deactivate' : 'Activate'}
                    >
                      {template.is_active ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                    <button
                      onClick={() => handleDelete(template.template_id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={18} />
                    </button>
                    <button
                      onClick={() => setExpandedTemplate(
                        expandedTemplate === template._id ? null : template._id
                      )}
                      className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg transition-colors"
                    >
                      {expandedTemplate === template._id ? (
                        <ChevronUp size={18} />
                      ) : (
                        <ChevronDown size={18} />
                      )}
                    </button>
                  </div>
                </div>
                
                {template.description && (
                  <p className="text-sm text-gray-500 mt-3 ml-16">{template.description}</p>
                )}
              </div>
              
              {/* Expanded Details */}
              {expandedTemplate === template._id && (
                <div className="border-t border-gray-100 p-6 bg-gray-50">
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Initial Hide Sheets</h4>
                      <div className="flex flex-wrap gap-1">
                        {(template.initial_hide || []).map((sheet, i) => (
                          <span key={i} className="text-xs px-2 py-1 bg-white rounded border">
                            {sheet}
                          </span>
                        ))}
                        {(!template.initial_hide || template.initial_hide.length === 0) && (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Remove Formulas From</h4>
                      <div className="flex flex-wrap gap-1">
                        {(template.initial_remove_formulas || []).map((sheet, i) => (
                          <span key={i} className="text-xs px-2 py-1 bg-white rounded border">
                            {sheet}
                          </span>
                        ))}
                        {(!template.initial_remove_formulas || template.initial_remove_formulas.length === 0) && (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </div>
                    </div>
                    
                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Lock After Generate</h4>
                      <div className="flex flex-wrap gap-1">
                        {(template.after_generate_lock || []).map((sheet, i) => (
                          <span key={i} className="text-xs px-2 py-1 bg-white rounded border">
                            {sheet}
                          </span>
                        ))}
                        {(!template.after_generate_lock || template.after_generate_lock.length === 0) && (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </div>
                    </div>

                    <div>
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Analysis Sheets (Term Loan)</h4>
                      <div className="flex flex-wrap gap-1">
                        {(template.analysis_sheets || []).map((sheet, i) => (
                          <span key={i} className="text-xs px-2 py-1 bg-white rounded border flex items-center gap-1">
                            {sheet.sheet_name}
                            {sheet.required && <span className="text-[10px] text-red-500 font-bold">*</span>}
                          </span>
                        ))}
                        {(!template.analysis_sheets || template.analysis_sheets.length === 0) && (
                          <span className="text-xs text-gray-400">None</span>
                        )}
                      </div>
                    </div>
                  </div>
                  
                  {/* Sheet Pricing */}
                  {template.pricing?.sheet_pricing?.length > 0 && (
                    <div className="mt-4">
                      <h4 className="text-sm font-medium text-gray-700 mb-2">Sheet Pricing</h4>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                        {template.pricing.sheet_pricing.map((sp, i) => (
                          <div key={i} className="text-xs p-2 bg-white rounded border">
                            <span className="font-medium">{sp.sheet_name}</span>
                            <span className="text-gray-500 ml-2">₹{sp.price}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add/Edit Template Modal */}
      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-3xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex justify-between items-center">
              <h2 className="text-xl font-bold text-gray-800">
                {editMode ? 'Edit Template' : 'Add New Template'}
              </h2>
              <button onClick={resetForm} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-6">
              {/* Basic Info */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Template ID *
                  </label>
                  <input
                    type="text"
                    name="template_id"
                    value={formData.template_id}
                    onChange={handleInputChange}
                    required
                    disabled={editMode}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent disabled:bg-gray-100"
                    placeholder="e.g., Format CC1"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Name *
                  </label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="Template Display Name"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Description
                </label>
                <textarea
                  name="description"
                  value={formData.description}
                  onChange={handleInputChange}
                  rows={2}
                  className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  placeholder="Template description..."
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Report Type *
                  </label>
                  <select
                    name="report_type"
                    value={formData.report_type}
                    onChange={handleInputChange}
                    required
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  >
                    {REPORT_TYPES.map(type => (
                      <option key={type.value} value={type.value}>{type.label}</option>
                    ))}
                  </select>
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    No. of Years
                  </label>
                  <input
                    type="number"
                    name="properties.no_of_years"
                    value={formData.properties.no_of_years}
                    onChange={handleInputChange}
                    min="1"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Display Order
                  </label>
                  <input
                    type="number"
                    name="display_order"
                    value={formData.display_order}
                    onChange={handleInputChange}
                    min="0"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                  />
                </div>
              </div>

              {/* Sheet Configurations */}
              <div className="border-t border-gray-200 pt-4">
                <h3 className="text-lg font-medium text-gray-800 mb-4">Sheet Configuration</h3>
                
                <div className="space-y-4">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <label className="block">
                      <span className="block text-sm font-medium text-gray-700 mb-1">Workbook (in templates/excel)</span>
                      <input
                        type="text"
                        value={reportSettings.path}
                        onChange={(e) => updateReportSettings({ path: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="CC Loans/format CC1.xlsx"
                      />
                      {reportSettings.effective?.workbook && (
                        <span className="text-xs text-gray-500">In use: {reportSettings.effective.workbook}</span>
                      )}
                    </label>
                    <label className="block">
                      <span className="block text-sm font-medium text-gray-700 mb-1">Workbook above 7 years (optional)</span>
                      <input
                        type="text"
                        value={reportSettings.pathAbove7}
                        onChange={(e) => updateReportSettings({ pathAbove7: e.target.value })}
                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        placeholder="More than 7 years/..."
                      />
                      {reportSettings.effective?.workbook_above_7_years && (
                        <span className="text-xs text-gray-500">In use: {reportSettings.effective.workbook_above_7_years}</span>
                      )}
                    </label>
                  </div>

                  {reportSettings.effective?.warnings?.length > 0 && (
                    <ul className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 space-y-1">
                      {reportSettings.effective.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  )}

                  <SheetNamesInput
                    label="Initial Hide (comma-separated sheet names)"
                    value={formData.initial_hide}
                    onChange={setSheetList('initial_hide')}
                    placeholder="Sheet1, Sheet2, Sheet3"
                  />

                  <SheetNamesInput
                    label="Initial Remove Formulas (comma-separated)"
                    value={formData.initial_remove_formulas}
                    onChange={setSheetList('initial_remove_formulas')}
                    placeholder="FinalWorkings"
                  />

                  <SheetNamesInput
                    label="After Generate - Lock Sheets (comma-separated)"
                    value={formData.after_generate_lock}
                    onChange={setSheetList('after_generate_lock')}
                    placeholder="Coverpage"
                  />

                  {/* Analysis Sheets Configuration */}
                  <div className="border-t border-gray-100 pt-4">
                    <div className="flex justify-between items-center mb-3">
                      <div>
                        <h4 className="text-sm font-medium text-gray-700">Analysis Sheets (Term Loan Only)</h4>
                        <p className="text-xs text-gray-500">Printed in this order. The cover page is always first.</p>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddAnalysisSheet}
                        className="text-xs flex items-center text-purple-600 hover:text-purple-700"
                      >
                        <Plus size={14} className="mr-1" />
                        Add Sheet
                      </button>
                    </div>
                    
                    {/* Column Headers */}
                    <div className="grid grid-cols-12 gap-2 items-center mb-2 px-2">
                      <div className="col-span-2">
                        <span className="text-xs font-semibold text-gray-700">Sheet Name (Key)</span>
                      </div>
                      <div className="col-span-3">
                        <span className="text-xs font-semibold text-gray-700">Display Name</span>
                      </div>
                      <div className="col-span-2">
                        <span className="text-xs font-semibold text-gray-700">Amount Display</span>
                      </div>
                      <div className="col-span-3">
                        <span className="text-xs font-semibold text-gray-700">Include / Visible</span>
                      </div>
                      <div className="col-span-2 text-right">
                        <span className="text-xs font-semibold text-gray-700">Order</span>
                      </div>
                    </div>

                    <datalist id="template-workbook-tabs">
                      {(reportSettings.effective?.workbook_tabs || []).map((tab) => <option key={tab} value={tab} />)}
                    </datalist>

                    <div className="space-y-3">
                      {formData.analysis_sheets.map((sheet, index) => (
                        <div key={index} className="grid grid-cols-12 gap-2 items-center bg-gray-50 p-2 rounded-lg">
                          <div className="col-span-2">
                            <input
                              type="text"
                              list="template-workbook-tabs"
                              value={sheet.sheet_name}
                              onChange={(e) => handleAnalysisSheetChange(index, 'sheet_name', e.target.value)}
                              placeholder="Sheet Name"
                              className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                            />
                            {getAvailabilityNotes(reportSettings.effective?.sheet_availability?.[sheet.sheet_name]).map((note) => (
                              <span key={note} className="block mt-1 text-[10px] text-amber-700">{note}</span>
                            ))}
                          </div>
                          <div className="col-span-3">
                            <input
                              type="text"
                              value={sheet.display_name}
                              onChange={(e) => handleAnalysisSheetChange(index, 'display_name', e.target.value)}
                              placeholder="Display Name"
                              className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                            />
                          </div>
                          <div className="col-span-2">
                            <input
                              type="text"
                              value={sheet.amount_display || ''}
                              onChange={(e) => handleAnalysisSheetChange(index, 'amount_display', e.target.value)}
                              placeholder="Amt Display (e.g. ₹500)"
                              className="w-full px-2 py-1 text-xs border border-gray-300 rounded"
                            />
                          </div>
                          <div className="col-span-3 flex items-center justify-around">
                            <label className="flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={sheet.required}
                                onChange={(e) => handleAnalysisSheetChange(index, 'required', e.target.checked)}
                                className="h-3 w-3 text-purple-600 rounded"
                              />
                              <span className="ml-1 text-[10px] text-gray-600">Req</span>
                            </label>
                            <label className="flex items-center cursor-pointer">
                              <input
                                type="checkbox"
                                checked={sheet.is_visible !== false}
                                onChange={(e) => handleAnalysisSheetChange(index, 'is_visible', e.target.checked)}
                                className="h-3 w-3 text-purple-600 rounded"
                              />
                              <span className="ml-1 text-[10px] text-gray-600">Visible</span>
                            </label>
                          </div>
                          <div className="col-span-2 flex justify-end items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleMoveAnalysisSheet(index, -1)}
                              disabled={!canMoveAnalysisSheets || index === 0}
                              aria-label={`Move ${sheet.sheet_name.trim() || 'sheet'} up`}
                              className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                            >
                              <ArrowUp size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMoveAnalysisSheet(index, 1)}
                              disabled={!canMoveAnalysisSheets || index === formData.analysis_sheets.length - 1}
                              aria-label={`Move ${sheet.sheet_name.trim() || 'sheet'} down`}
                              className="p-1 text-gray-500 hover:text-gray-800 disabled:opacity-30"
                            >
                              <ArrowDown size={14} />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRemoveAnalysisSheet(index)}
                              aria-label={`Remove ${sheet.sheet_name.trim() || 'sheet'}`}
                              className="p-1 text-red-500 hover:text-red-700"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                      {formData.analysis_sheets.length === 0 && (
                        <p className="text-xs text-gray-400 text-center py-2 italic">
                          No analysis sheets configured.
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Status */}
              <div className="flex items-center gap-6 border-t border-gray-200 pt-4">
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    name="is_active"
                    checked={formData.is_active}
                    onChange={handleInputChange}
                    className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
                  />
                  <span className="ml-2 text-sm text-gray-700">Active</span>
                </label>
                
                <label className="flex items-center">
                  <input
                    type="checkbox"
                    name="is_featured"
                    checked={formData.is_featured}
                    onChange={handleInputChange}
                    className="h-4 w-4 text-purple-600 focus:ring-purple-500 border-gray-300 rounded"
                  />
                  <span className="ml-2 text-sm text-gray-700">Featured</span>
                </label>
              </div>

              {/* Submit */}
              <div className="flex justify-end gap-3 border-t border-gray-200 pt-4">
                <button
                  type="button"
                  onClick={resetForm}
                  className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex items-center px-6 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 transition-colors"
                >
                  <Save size={18} className="mr-2" />
                  {editMode ? 'Update' : 'Create'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {importPreview && (
        <ImportTemplatesModal
          templates={importPreview}
          importing={migrating}
          onConfirm={handleConfirmImport}
          onClose={() => setImportPreview(null)}
        />
      )}

      {/* Pricing Modal */}
      {showPricingModal && selectedTemplate && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl shadow-xl max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="sticky top-0 bg-white border-b border-gray-200 p-6 flex justify-between items-center">
              <div>
                <h2 className="text-xl font-bold text-gray-800">Configure Pricing</h2>
                <p className="text-sm text-gray-500">{selectedTemplate.name}</p>
              </div>
              <button onClick={() => setShowPricingModal(false)} className="text-gray-400 hover:text-gray-600">
                <X size={24} />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Base Pricing */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Base Price (₹)
                  </label>
                  <input
                    type="number"
                    value={pricingData.base_price}
                    onChange={(e) => setPricingData(prev => ({ ...prev, base_price: parseInt(e.target.value) || 0 }))}
                    min="0"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Credits Required
                  </label>
                  <input
                    type="number"
                    value={pricingData.credits_required}
                    onChange={(e) => setPricingData(prev => ({ ...prev, credits_required: parseInt(e.target.value) || 1 }))}
                    min="1"
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                  />
                </div>
              </div>

              {/* Per-Sheet Pricing */}
              <div className="border-t border-gray-200 pt-4">
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-medium text-gray-800">Per-Sheet Pricing</h3>
                  <button
                    type="button"
                    onClick={handleAddSheetPricing}
                    className="flex items-center text-sm text-purple-600 hover:text-purple-700"
                  >
                    <Plus size={16} className="mr-1" />
                    Add Sheet
                  </button>
                </div>

                {pricingData.sheet_pricing.length === 0 ? (
                  <p className="text-sm text-gray-400 text-center py-4">
                    No per-sheet pricing configured. All sheets included in base price.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {pricingData.sheet_pricing.map((sp, index) => (
                      <div key={index} className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg">
                        <input
                          type="text"
                          value={sp.sheet_name}
                          onChange={(e) => handleSheetPricingChange(index, 'sheet_name', e.target.value)}
                          placeholder="Sheet Name"
                          className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-green-500"
                        />
                        <input
                          type="text"
                          value={sp.display_name || ''}
                          onChange={(e) => handleSheetPricingChange(index, 'display_name', e.target.value)}
                          placeholder="Display Name"
                          className="flex-1 px-3 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-green-500"
                        />
                        <input
                          type="number"
                          value={sp.price}
                          onChange={(e) => handleSheetPricingChange(index, 'price', parseInt(e.target.value) || 0)}
                          placeholder="Price"
                          min="0"
                          className="w-24 px-3 py-1.5 text-sm border border-gray-300 rounded focus:ring-2 focus:ring-green-500"
                        />
                        <label className="flex items-center text-sm">
                          <input
                            type="checkbox"
                            checked={sp.is_included !== false}
                            onChange={(e) => handleSheetPricingChange(index, 'is_included', e.target.checked)}
                            className="mr-1"
                          />
                          Included
                        </label>
                        <label className="flex items-center text-sm">
                          <input
                            type="checkbox"
                            checked={sp.is_optional}
                            onChange={(e) => handleSheetPricingChange(index, 'is_optional', e.target.checked)}
                            className="mr-1"
                          />
                          Optional
                        </label>
                        <label className="flex items-center text-sm">
                          <input
                            type="checkbox"
                            checked={sp.is_visible !== false}
                            onChange={(e) => handleSheetPricingChange(index, 'is_visible', e.target.checked)}
                            className="mr-1"
                          />
                          Visible
                        </label>
                        <button
                          type="button"
                          onClick={() => handleRemoveSheetPricing(index)}
                          className="p-1 text-red-500 hover:text-red-700"
                        >
                          <X size={16} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Price Summary */}
              <div className="border-t border-gray-200 pt-4 bg-gray-50 -mx-6 px-6 py-4 -mb-6 rounded-b-xl">
                <h3 className="text-sm font-medium text-gray-600 mb-3">Price Summary</h3>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Base Price:</span>
                    <span className="font-medium">₹{pricingData.base_price}</span>
                  </div>
                  {pricingData.sheet_pricing.filter(s => s.is_included !== false && !s.is_optional).length > 0 && (
                    <div className="flex justify-between">
                      <span className="text-gray-600">+ Included Sheets:</span>
                      <span className="font-medium text-green-600">
                        ₹{pricingData.sheet_pricing
                          .filter(s => s.is_included !== false && !s.is_optional)
                          .reduce((sum, s) => sum + (s.price || 0), 0)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-gray-300 pt-2 mt-2">
                    <span className="font-semibold text-gray-800">Total Price:</span>
                    <span className="font-bold text-lg text-purple-700">
                      ₹{pricingData.base_price + pricingData.sheet_pricing
                        .filter(s => s.is_included !== false && !s.is_optional)
                        .reduce((sum, s) => sum + (s.price || 0), 0)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Submit */}
              <div className="flex justify-end gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowPricingModal(false)}
                  className="px-6 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 transition-colors"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSavePricing}
                  className="flex items-center px-6 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors"
                >
                  <Save size={18} className="mr-2" />
                  Save Pricing
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
};

export default AdminTemplateConfigPage;
