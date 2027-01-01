import React, { useState, useCallback, useEffect, useMemo, useRef } from 'react';
import { positiveTenure, buildCellSchedule, stampNestedAmounts } from '../../utils/dprSampleFill';
import {
  DocumentTextIcon,
  CurrencyRupeeIcon,
  CalendarIcon,
  ChartBarIcon,
  BuildingOfficeIcon,
  CreditCardIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CheckCircleIcon,
  PlusIcon,
  TrashIcon,
  InformationCircleIcon
} from '@heroicons/react/24/outline';

import SaveDraftButton from '../common/SaveDraftButton';
import { FRCC_REQUIRED_STAMP_DEFAULT } from '../../utils/frccFormUi';
import { assetRowIsOpen, readOpenAssetRows, withOpenAssetRow, withoutOpenAssetRow } from '../../utils/assetOpenRows';
import { mergeReportPrefill, realignIndirectSchedule } from '../../utils/mergeReportPrefill';
import { alignNamedCellSchedule, keepNamedCellsInActiveWindows } from '../../utils/assetScheduleState';
import { buildEditableDraftSnapshot, readWizardStep } from '../../utils/draftLifecycle';

const generateFinancialYearOptions = () => {
  const options = [];
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  // If we are in Jan/Feb/Mar (months 0, 1, 2), the "current" financial year is still start-year-1
  const startYear = currentMonth < 3 ? currentYear - 1 : currentYear;

  for (let start = startYear; start <= startYear + 20; start++) {
    const endYear = start + 1;
    const endYearShort = endYear.toString().slice(-2);
    options.push(`${start}-${endYearShort}`);
  }
  return options;
};

// Asset categories
const ASSET_SECTIONS_DEFAULT = {
  'Plant and Machinery': { start: 136, end: 145, loanCell: 'k28' },
  'Service Equipment': { start: 146, end: 155, loanCell: 'k29' },
  'Shed Construction and Civil works': { start: 156, end: 165, loanCell: 'k30' },
  'Land': { start: 166, end: 168, loanCell: 'k31' },
  'Electrical Items & plumbing items': { start: 169, end: 177, loanCell: 'k32' },
  'Electronic Items': { start: 178, end: 187, loanCell: 'k33' },
  'Furniture and Fittings': { start: 188, end: 197, loanCell: 'k34' },
  'Vehicles': { start: 198, end: 207, loanCell: 'k35' },
  'Live stock': { start: 208, end: 216, loanCell: 'k36' },
  'Other Assets (Including Amortisable Assets)': { start: 217, end: 226, loanCell: 'k37' },
  'Other Assets (Nil Depreciation)': { start: 227, end: 236, loanCell: 'k38' },
  'Non Current Assets (Deposits , Advances etc)': { start: 237, end: 246, loanCell: 'k39' }
};

// Asset categories for tenure > 7 (shifted by +17 rows)
const ASSET_SECTIONS_TENURE_GT7 = {
  'Plant and Machinery': { start: 153, end: 162, loanCell: 'k28' },
  'Service Equipment': { start: 163, end: 172, loanCell: 'k29' },
  'Shed Construction and Civil works': { start: 173, end: 182, loanCell: 'k30' },
  'Land': { start: 183, end: 185, loanCell: 'k31' },
  'Electrical Items & plumbing items': { start: 186, end: 194, loanCell: 'k32' },
  'Electronic Items': { start: 195, end: 204, loanCell: 'k33' },
  'Furniture and Fittings': { start: 205, end: 214, loanCell: 'k34' },
  'Vehicles': { start: 215, end: 224, loanCell: 'k35' },
  'Live stock': { start: 225, end: 233, loanCell: 'k36' },
  'Other Assets (Including Amortisable Assets)': { start: 234, end: 243, loanCell: 'k37' },
  'Other Assets (Nil Depreciation)': { start: 244, end: 253, loanCell: 'k38' },
  'Non Current Assets (Deposits , Advances etc)': { start: 254, end: 263, loanCell: 'k39' }
};

// Helper function to get asset sections based on tenure
const getAssetSections = (tenure) => {
  if (tenure === undefined || tenure === null || tenure === '' || parseFloat(tenure) <= 7) {
    return ASSET_SECTIONS_DEFAULT;
  }
  return ASSET_SECTIONS_TENURE_GT7;
};

// Default for initialization
const ASSET_SECTIONS = ASSET_SECTIONS_DEFAULT;

// Assumptions indirect-expense inputs. Salaries (E272 / E289) is a formula and is not collected.
const MFG_INDIRECT_EXPENSE_LINES = [
  ['Administrative & Office Expenses', [
    'Office rent',
    'Electricity and water charges',
    'Telephone, mobile & internet expenses',
    'Postage and courier charges',
    'Printing and stationery',
    'Office maintenance & repairs',
    'Office supplies',
    'Computer maintenance & AMC',
    'Legal and professional fees',
    'Audit fees',
    'Consultancy charges',
    'License and registration fees',
    'Bank charges',
    'Software subscription fees',
    'Security expenses',
    'Office cleaning expenses',
    'Staff welfare expenses',
    'Conveyance expenses',
    'Travelling expenses (non-production staff)',
    'Meeting & conference expenses',
    'Other Administrative and Office Expenses',
  ]],
  ['Employee Related Expenses', [
    'Provident fund and ESI contribution',
    'Gratuity and pension',
    'Staff training and development',
    'Recruitment expenses',
    'Employee insurance',
    'Refreshments & canteen expenses (office staff)',
    'Other Employee related expenses',
  ]],
  ['Selling and Distribution Expenses', [
    'Advertising & publicity',
    'Sales promotion expenses',
    'Trade show / exhibition expenses',
    'Dealer commission',
    'Freight Inward',
    'Freight and forwarding (outward)',
    'Packing and delivery expenses',
    'Customer discounts / rebates',
    'Warranty & after-sales service expenses',
    'Bad debts written off',
    'Business entertainment expenses',
    'Other Selling and Distribution Expenses',
  ]],
  ['General Overheads', [
    'Insurance (office, employee, general liability)',
    'Repairs & maintenance (non-production)',
    'Subscription & membership fees',
    'Vehicle running expenses (admin vehicles)',
    'Fuel & maintenance for delivery vehicles',
    'Rent, rates, and taxes (non-factory premises)',
    'AMC (Annual Maintenance Contracts)',
    'Other General Overhead expenses',
  ]],
  ['Miscellaneous Expenses', [
    'Donation & charity (if not CSR)',
    'CSR expenses',
    'Loss on sale of fixed assets',
    'Provision for doubtful debts',
    'Entertainment & hospitality',
    'Gifts and samples',
    'Internet domain renewal & web hosting',
    'Other Miscellaneous expenses',
  ]],
];

const MFG_EXPENSE_STARTS = {
  le7: {
    'Administrative & Office Expenses': 251,
    'Employee Related Expenses': 273,
    'Selling and Distribution Expenses': 280,
    'General Overheads': 292,
    'Miscellaneous Expenses': 300,
  },
  gt7: {
    'Administrative & Office Expenses': 268,
    'Employee Related Expenses': 290,
    'Selling and Distribution Expenses': 297,
    'General Overheads': 309,
    'Miscellaneous Expenses': 317,
  },
};

const buildMfgIndirectExpenses = (tenure) => {
  const starts = Number(tenure) > 7 ? MFG_EXPENSE_STARTS.gt7 : MFG_EXPENSE_STARTS.le7;
  const schedule = {};
  MFG_INDIRECT_EXPENSE_LINES.forEach(([category, labels]) => {
    const bucket = {};
    labels.forEach((label, index) => {
      const row = starts[category] + index;
      bucket[`d${row}`] = label;
      bucket[`e${row}`] = 0;
    });
    schedule[category] = bucket;
  });
  return schedule;
};
const PAN_REGEX = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
const LEGACY_SERVICE_WITH_STOCK_LABEL = 'Service Sector (With stock)';

const normalizeGeneralInformation = (generalInfo = {}) => {
  const normalized = { ...generalInfo };
  const firmPan = String(normalized.i18 || '').trim().toUpperCase();
  const educationOrLegacyPan = String(normalized.i19 || '').trim().toUpperCase();

  // Backward compatibility for previously saved drafts where:
  // i18 held "Type of Entity" (e.g. "New"), i19 held PAN, i20 held Education.
  if (firmPan && !PAN_REGEX.test(firmPan) && PAN_REGEX.test(educationOrLegacyPan)) {
    normalized.i18 = educationOrLegacyPan;
    if (normalized.i20) {
      normalized.i19 = normalized.i20;
    } else {
      normalized.i19 = '';
    }
  }

  if (normalized.i14 === LEGACY_SERVICE_WITH_STOCK_LABEL) {
    normalized.i14 = 'service sector with stock';
  }

  // Older drafts kept Unit Location in i23. Assumptions!I23 is the "No.of Employees"
  // header; the Unit location input is I22.
  if (Object.prototype.hasOwnProperty.call(normalized, 'i23')) {
    const legacyLocation = normalized.i23;
    const current = normalized.i22;
    if ((current === undefined || current === null || String(current).trim() === '')
      && legacyLocation !== undefined && legacyLocation !== null && String(legacyLocation).trim() !== '') {
      normalized.i22 = legacyLocation;
    }
    delete normalized.i23;
  }

  return normalized;
};

// Rows of the Indirect Expenses grid for the given tenure.
const mfgExpenseRowSet = (tenure) => {
  const rows = new Set();
  Object.values(buildMfgIndirectExpenses(tenure)).forEach((bucket) => {
    Object.keys(bucket).forEach((key) => rows.add(Number(key.slice(1))));
  });
  return rows;
};

const FRTermLoanWithStockForm = ({
  onSubmit,
  initialData = {},
  preferSavedValues = false,
  isEditMode = false,
  reportId = null,
  isProcessing = false,
  onFormDataChange = null,
  templateId = null,
  presetSector = null,
  lockSector = false,
  onSaveDraft = null,
  savingDraft = false,
}) => {
  const defaultFormData = {
    'General Information': {
      'i7': '', // Status of Concern
      'i8': '', // Name of proprietor
      'i9': '', // Mobile Number
      'i10': '', // Adhar number
      'i11': '', // PAN of proprietor
      'i12': '', // Age
      'i13': '', // Gender
      'i14': '', // Sector
      'i15': '', // Nature of Business
      'i16': '', // Address
      'residential_address': '', // Residential Address (Optional) (named key, not an Excel cell)
      'i17': '', // Name of firm
      'i18': '', // Type of Entity
      'i19': '', // PAN of firm
      'i20': '', // Education Qualification
      'i21': '', // Project covered under which Scheme
      'i22': ''  // Unit location (Assumptions!I22; Caste is i21)
    },
    'Prepared By': {
      'j136': 'PARVEZ AND NARAYANA',
      'j137': 'Chartered Accountants',
      'j138': 'Vijayawada',
      'j139': '9014221011',
      'required_stamp': FRCC_REQUIRED_STAMP_DEFAULT,
      'banker_mobile': '',
      'banker_mail_id': '',
      'cibil_score': '',
      'bank_name': '',
      'branch_name': '',
    },
    'Expected Employment Generation': {
      'i24': '', 'j24': '', // Skilled
      'i25': '', 'j25': '', // Semi Skilled
      'i26': '', 'j26': ''  // Unskilled
    },
    'Term Loan Details': {
      'h44': '', // Term Loan Rate of Interest
      'i45': '', // Installment period (Monthly/Quarterly/Half yearly)
      'i46': '', // Term Loan Tenure (Years)
      'i47': '', // Fixed EMI or Fixed Principal
      'i48': '', // Moratorium period
      'h49': '', // Processing fees rate
      'i51': '', // Loan Financial Year
      'i52': '', // Loan Start Month
      'i53': '', // From which month first sale bill
    },
    'Indirect Expenses Increment': {
      'h64': '', // Employee Related Expenses
      'h65': '', // Administrative & Office Expenses
      'h66': '', // Selling and Distribution Expenses
      'h67': '', // General Overheads
      'h68': '', // Miscellaneous Expenses
      'i56': ''  // Average DSCR Ratio Required
    },
    'Schedule for Assets': (() => {
      const assets = {};
      Object.values(ASSET_SECTIONS).forEach(section => {
        for (let i = section.start; i <= section.end; i++) {
          assets[`d${i}`] = ''; // Description
          assets[`e${i}`] = ''; // Amount
        }
      });
      return assets;
    })(),
    'Schedule for Indirect Expenses': buildMfgIndirectExpenses(),
  };

  const [formData, setFormData] = useState(() => {
    const merged = mergeReportPrefill(defaultFormData, initialData, { preferSaved: preferSavedValues });
    if (merged['General Information']) {
      merged['General Information'] = normalizeGeneralInformation(merged['General Information']);
    }
    if (presetSector && !(merged['General Information'] && merged['General Information'].i14)) {
      merged['General Information'] = {
        ...(merged['General Information'] || {}),
        i14: presetSector,
      };
    }
    return merged;
  });

  const [currentStep, setCurrentStep] = useState(() => readWizardStep(initialData, 6));
  const [activeAssetTab, setActiveAssetTab] = useState(0);
  const [indirectActiveTab, setIndirectActiveTab] = useState(0);
  const [visitedExpenseCategories, setVisitedExpenseCategories] = useState(new Set([0]));
  const [expenseValidationErrors, setExpenseValidationErrors] = useState({});

  // Loan percentage state for each asset category (maps to K28-K39)
  const [loanPercentages, setLoanPercentages] = useState(() => {
    if (initialData && initialData['Asset Loan Percentages']) {
      return initialData['Asset Loan Percentages'];
    }
    // Default all categories to 0%
    const defaults = {};
    Object.keys(ASSET_SECTIONS).forEach(category => {
      defaults[category] = 0;
    });
    return defaults;
  });

  // Loan amount state for each asset category (direct entry)
  const [loanAmounts, setLoanAmounts] = useState(() => {
    if (initialData && initialData['Asset Loan Amounts']) {
      return initialData['Asset Loan Amounts'];
    }
    // Default all categories to empty
    const defaults = {};
    Object.keys(ASSET_SECTIONS).forEach(category => {
      defaults[category] = '';
    });
    return defaults;
  });

  // Track visited asset categories
  const [visitedAssetCategories, setVisitedAssetCategories] = useState(new Set([0]));

  // Track categories that have items entered
  const [categoriesWithItems, setCategoriesWithItems] = useState(new Set());

  // Error states for validation
  const [assetValidationErrors, setAssetValidationErrors] = useState({});
  const [generalInfoErrors, setGeneralInfoErrors] = useState({});
  const [meansOfFinanceErrors, setMeansOfFinanceErrors] = useState({});

  const sections = [
    { key: 'general', title: 'General Information', icon: DocumentTextIcon },
    { key: 'term', title: 'Means of Finance details', icon: CreditCardIcon },
    { key: 'assets', title: 'Schedule for Assets', icon: BuildingOfficeIcon },
    { key: 'employment', title: 'Expected Employment Generation', icon: ChartBarIcon },
    { key: 'expenses', title: 'Schedule for Indirect Expenses (Per Month)', icon: CurrencyRupeeIcon },
    { key: 'prepared_by', title: 'Prepared By', icon: BuildingOfficeIcon }
  ];

  useEffect(() => {
    if (onFormDataChange) {
      onFormDataChange(formData);
    }
  }, [formData, onFormDataChange]);

  const assetTenure = parseInt(formData['Term Loan Details']?.i46, 10);
  const prevAssetTenureRef = useRef(Number.isFinite(assetTenure) ? assetTenure : null);

  // Load initialData into formData and loan percentages if available
  useEffect(() => {
    if (initialData && Object.keys(initialData).length > 0) {
      // A loaded draft is already laid out for its own tenure, so loading it is
      // not a tenure change: the asset rows must not be moved again.
      const loadedTenure = parseInt(initialData['Term Loan Details']?.i46, 10);
      if (Number.isFinite(loadedTenure)) {
        prevAssetTenureRef.current = loadedTenure;
      }
      setFormData(prevFormData => {
        const merged = mergeReportPrefill(prevFormData, initialData, { preferSaved: preferSavedValues });
        if (merged['General Information']) {
          merged['General Information'] = normalizeGeneralInformation(merged['General Information']);
        }
        if (presetSector && !(merged['General Information'] && merged['General Information'].i14)) {
          merged['General Information'] = {
            ...(merged['General Information'] || {}),
            i14: presetSector,
          };
        }
        return merged;
      });

      if (initialData['Asset Loan Percentages']) {
        setLoanPercentages(initialData['Asset Loan Percentages']);
      }
      if (initialData['Asset Loan Amounts']) {
        setLoanAmounts(initialData['Asset Loan Amounts']);
      }
    }
  }, [initialData, presetSector]);

  useEffect(() => {
    const prevTenure = prevAssetTenureRef.current;
    const nextTenure = Number.isFinite(assetTenure) ? assetTenure : null;
    prevAssetTenureRef.current = nextTenure;
    const prevIsGT7 = prevTenure !== null && prevTenure > 7;
    const nextIsGT7 = nextTenure !== null && nextTenure > 7;
    const crossed = prevTenure !== null && nextTenure !== null && prevIsGT7 !== nextIsGT7;
    const enteredGt7 = prevTenure === null && nextIsGT7;
    if (!crossed && !enteredGt7) return;
    setFormData((prev) => {
      const schedule = prev['Schedule for Assets'];
      const aligned = alignNamedCellSchedule(
        schedule,
        getAssetSections(nextTenure),
        getAssetSections(prevTenure),
      );
      if (aligned === schedule) return prev;
      return { ...prev, 'Schedule for Assets': aligned };
    });
  }, [assetTenure]);

  // Keep the Indirect Expenses grid on the rows of the active tenure. The ≤7 and
  // >7 grids share rows (for example row 268), so the whole grid is compared, and
  // amounts already typed are carried to the new rows instead of being reset.
  useEffect(() => {
    setFormData((prev) => {
      const current = prev['Schedule for Indirect Expenses'];
      const expenses = realignIndirectSchedule(current, buildMfgIndirectExpenses(assetTenure));
      if (expenses === current) return prev;
      return { ...prev, 'Schedule for Indirect Expenses': expenses };
    });
  }, [assetTenure]);

  // Calculate loan amount from percentage (for display purposes)
  const calculateLoanAmount = (category, total) => {
    const percentage = loanPercentages[category] || 0;
    return (total * percentage) / 100;
  };

  // Get total cost for a category
  const getCategoryTotal = (categoryName) => {
    const items = getAssetItems(categoryName);
    return items.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);
  };

  // Handle loan percentage change and update loan amount
  const handleLoanPercentageChange = (category, value) => {
    // Allow empty string for clearing
    if (value === '' || value === null || value === undefined) {
      setLoanPercentages(prev => ({
        ...prev,
        [category]: ''
      }));
      setLoanAmounts(prev => ({
        ...prev,
        [category]: ''
      }));
      return;
    }
    // Only allow valid numbers
    const numValue = parseFloat(value);
    if (!isNaN(numValue)) {
      const percentage = Math.min(100, Math.max(0, numValue));
      setLoanPercentages(prev => ({
        ...prev,
        [category]: percentage
      }));

      // Calculate and set loan amount based on percentage and category total
      const categoryTotal = getCategoryTotal(category);
      if (categoryTotal > 0) {
        const calculatedAmount = (categoryTotal * percentage) / 100;
        setLoanAmounts(prev => ({
          ...prev,
          [category]: calculatedAmount.toFixed(2)
        }));
      } else {
        // Clear loan amount if no total available
        setLoanAmounts(prev => ({
          ...prev,
          [category]: ''
        }));
      }
    }
  };

  // Handle loan amount change and convert to percentage
  const handleLoanAmountChange = (category, amount, total) => {
    // Allow empty string for clearing
    if (amount === '' || amount === null || amount === undefined) {
      setLoanAmounts(prev => ({
        ...prev,
        [category]: ''
      }));
      setLoanPercentages(prev => ({
        ...prev,
        [category]: 0
      }));
      return;
    }

    const numAmount = parseFloat(amount);
    if (!isNaN(numAmount) && total > 0) {
      // Cap the amount at the total
      const cappedAmount = Math.min(numAmount, total);
      const percentage = (cappedAmount / total) * 100;
      const clampedPercentage = Math.min(100, Math.max(0, percentage));

      setLoanAmounts(prev => ({
        ...prev,
        [category]: numAmount > total ? total.toString() : amount
      }));
      setLoanPercentages(prev => ({
        ...prev,
        [category]: clampedPercentage
      }));
    } else {
      // Invalid input, just update the amount state
      setLoanAmounts(prev => ({
        ...prev,
        [category]: amount
      }));
    }
  };

  const requiredFields = {
    'General Information': ['i7', 'i8', 'i9', 'i14', 'i15', 'i16', 'i20', 'i22', 'i12', 'i13', 'i19'],
    'Expected Employment Generation': ['i24', 'i25', 'i26'],
    'Term Loan Details': ['h44', 'i45', 'i46', 'i47', 'i48', 'h49', 'i51', 'i52', 'i53'],
    'Indirect Expenses Increment': ['h64', 'h65', 'h66', 'h67', 'h68', 'i56'],
    'Schedule for Assets': [],
    'Schedule for Indirect Expenses': []
  };

  const validateGeneralInformation = useCallback((generalInfo = {}) => {
    const errors = {};

    const requiredWithLabels = {
      i7: 'Status of Concern is required',
      i8: 'Name is required',
      i9: 'Mobile Number is required',
      i12: 'Age is required',
      i13: 'Gender is required',
      i14: 'Sector is required',
      i15: 'Nature of Business is required',
      i16: 'Address is required',
      i19: 'Education Qualification is required',
      i20: 'Scheme is required',
      i22: 'Unit Location is required'
    };

    Object.entries(requiredWithLabels).forEach(([field, message]) => {
      const value = generalInfo[field];
      if (value === undefined || value === null || String(value).trim() === '') {
        errors[field] = message;
      }
    });

    const name = String(generalInfo.i8 || '').trim();
    if (name && name.length < 2) {
      errors.i8 = 'Name must be at least 2 characters';
    }

    const mobile = String(generalInfo.i9 || '').trim();
    if (mobile && !/^\d{10}$/.test(mobile)) {
      errors.i9 = 'Mobile Number must be exactly 10 digits';
    }

    const ageValue = generalInfo.i12;
    const age = Number(ageValue);
    if (ageValue !== undefined && ageValue !== null && String(ageValue).trim() !== '') {
      if (!Number.isFinite(age) || age < 18 || age > 100) {
        errors.i12 = 'Age must be between 18 and 100';
      }
    }

    const aadhar = String(generalInfo.i10 || '').trim();
    if (aadhar && !/^\d{12}$/.test(aadhar)) {
      errors.i10 = 'Aadhar Number must be 12 digits';
    }

    const panRegex = /^[A-Z]{5}[0-9]{4}[A-Z]{1}$/;
    const proprietorPan = String(generalInfo.i11 || '').trim().toUpperCase();
    if (proprietorPan && !panRegex.test(proprietorPan)) {
      errors.i11 = 'PAN of Proprietor format is invalid';
    }

    const firmPan = String(generalInfo.i18 || '').trim().toUpperCase();
    if (firmPan && !panRegex.test(firmPan)) {
      errors.i18 = 'PAN of Firm/Company format is invalid';
    }

    return errors;
  }, []);

  const validateMeansOfFinance = useCallback((allData = formData) => {
    const errors = {};
    const term = allData['Term Loan Details'] || {};
    const indirect = allData['Indirect Expenses Increment'] || {};

    const requiredWithLabels = {
      h44: 'Interest Rate is required',
      i45: 'Installment Period is required',
      i46: 'Tenure is required',
      i47: 'Repayment Type is required',
      i48: 'Moratorium Period is required',
      h49: 'Processing Fees Rate is required',
      i51: 'Loan Financial Year is required',
      i52: 'Loan Start Month is required',
      i53: 'First sale bill month is required'
    };

    Object.entries(requiredWithLabels).forEach(([field, message]) => {
      const value = term[field];
      if (value === undefined || value === null || String(value).trim() === '') {
        errors[field] = message;
      }
    });

    if (indirect.i56 === undefined || indirect.i56 === null || String(indirect.i56).trim() === '') {
      errors.i56 = 'Average DSCR Ratio Required is required';
    }

    const interest = Number(term.h44);
    if (String(term.h44 || '').trim() !== '' && (!Number.isFinite(interest) || interest <= 0 || interest > 100)) {
      errors.h44 = 'Interest Rate must be greater than 0 and up to 100';
    }

    const tenure = Number(term.i46);
    if (String(term.i46 || '').trim() !== '' && (!Number.isFinite(tenure) || tenure <= 0 || tenure > 30)) {
      errors.i46 = 'Tenure must be between 1 and 30 years';
    }

    const moratorium = Number(term.i48);
    if (String(term.i48 || '').trim() !== '' && (!Number.isFinite(moratorium) || moratorium < 0)) {
      errors.i48 = 'Moratorium Period must be 0 or more';
    }
    if (
      Number.isFinite(tenure) && tenure > 0 &&
      Number.isFinite(moratorium) && moratorium > tenure * 12
    ) {
      errors.i48 = 'Moratorium Period cannot exceed total tenure in months';
    }

    const processingFee = Number(term.h49);
    if (String(term.h49 || '').trim() !== '' && (!Number.isFinite(processingFee) || processingFee < 0 || processingFee > 100)) {
      errors.h49 = 'Processing Fees Rate must be between 0 and 100';
    }

    const dscr = Number(indirect.i56);
    if (String(indirect.i56 || '').trim() !== '' && (!Number.isFinite(dscr) || dscr < 1.75 || dscr > 5)) {
      errors.i56 = 'Average DSCR Ratio must be between 1.75 and 5';
    }

    return errors;
  }, [formData]);

  const generalInfoFieldLabels = {
    i7: 'Status of Concern',
    i8: 'Name',
    i9: 'Mobile Number',
    i10: 'Aadhar Number',
    i11: 'PAN of Proprietor',
    bank_name: 'Bank Name / Department Name',
    branch_name: 'Branch Name',
    i12: 'Age',
    i13: 'Gender',
    i14: 'Sector',
    i15: 'Nature of Business',
    i16: 'Address',
    i18: 'PAN of Firm/Company',
    i19: 'Education Qualification',
    i20: 'Scheme',
    i21: 'Caste',
    i22: 'Unit Location'
  };

  const meansOfFinanceFieldLabels = {
    h44: 'Interest Rate',
    i45: 'Installment Period',
    i46: 'Tenure',
    i47: 'Repayment Type',
    i48: 'Moratorium Period',
    h49: 'Processing Fees Rate',
    i51: 'Loan Financial Year',
    i52: 'Loan Start Month',
    i53: 'First sale bill month',
    i56: 'Average DSCR Ratio Required'
  };

  const canProceed = useMemo(() => {
    const currentSection = sections[currentStep];
    const sectionKey = currentSection.key;

    const sectionDataKeys = {
      'general': 'General Information',
      'employment': 'Expected Employment Generation',
      'term': 'Term Loan Details',
      'indirect': 'Indirect Expenses Increment',
      'assets': 'Schedule for Assets',
      'expenses': 'Schedule for Indirect Expenses'
    };

    const dataKey = sectionDataKeys[sectionKey];
    const required = requiredFields[dataKey] || [];

    if (sectionKey === 'general') {
      return Object.keys(validateGeneralInformation(formData['General Information'] || {})).length === 0;
    }

    if (sectionKey === 'term') {
      return Object.keys(validateMeansOfFinance(formData)).length === 0;
    }

    // Special validation for Schedule for Assets
    if (sectionKey === 'assets') {
      return true;
    }

    if (required.length === 0) return true;

    const sectionData = formData[dataKey] || {};
    return required.every(fieldId => {
      const value = sectionData[fieldId];
      return value !== undefined && value !== null && value !== '';
    });
  }, [formData, currentStep, sections, visitedAssetCategories, categoriesWithItems, loanPercentages, validateGeneralInformation, validateMeansOfFinance]);

  const handleFieldChange = useCallback((sectionTitle, fieldId, value) => {
    // Sector stays editable even when a template preset is applied.
    const normalizedValue =
      sectionTitle === 'General Information' && (fieldId === 'i11' || fieldId === 'i18')
        ? String(value || '').toUpperCase()
        : value;

    setFormData(prev => {
      const updatedData = {
        ...prev,
        [sectionTitle]: {
          ...prev[sectionTitle],
          [fieldId]: normalizedValue
        }
      };

      if (Object.keys(generalInfoErrors).length > 0 && sectionTitle === 'General Information') {
        setGeneralInfoErrors(validateGeneralInformation(updatedData['General Information'] || {}));
      }

      if (
        Object.keys(meansOfFinanceErrors).length > 0 &&
        (sectionTitle === 'Term Loan Details' || (sectionTitle === 'Indirect Expenses Increment' && fieldId === 'i56'))
      ) {
        setMeansOfFinanceErrors(validateMeansOfFinance(updatedData));
      }

      return updatedData;
    });

    if (sectionTitle === 'Indirect Expenses Increment') {
      const categoryName = EXPENSE_INCREMENT_REVERSE_MAP[fieldId];
      if (categoryName) {
        const trimmedValue = String(normalizedValue ?? '').trim();
        if (trimmedValue !== '') {
          setExpenseValidationErrors(prev => {
            if (!prev[categoryName]) return prev;
            const newErrors = { ...prev };
            delete newErrors[categoryName];
            return newErrors;
          });
        }
      }
    }
  }, [
    generalInfoErrors,
    meansOfFinanceErrors,
    validateGeneralInformation,
    validateMeansOfFinance,
    lockSector,
  ]);

  const handleAssetChange = useCallback((assetKey, value) => {
    setFormData(prev => ({
      ...prev,
      'Schedule for Assets': {
        ...prev['Schedule for Assets'],
        [assetKey]: value
      }
    }));
  }, []);

  const handleExpenseChange = useCallback((category, expenseKey, value) => {
    setFormData(prev => ({
      ...prev,
      'Schedule for Indirect Expenses': {
        ...prev['Schedule for Indirect Expenses'],
        [category]: {
          ...prev['Schedule for Indirect Expenses'][category],
          [expenseKey]: value
        }
      }
    }));
  }, []);

  const getAssetItems = useCallback((sectionName) => {
    const section = getAssetSections(formData['Term Loan Details']?.['i46'])[sectionName];
    if (!section) return [];
    const items = [];
    for (let i = section.start; i <= section.end; i++) {
      const desc = formData['Schedule for Assets'][`d${i}`];
      const amount = formData['Schedule for Assets'][`e${i}`];
      // Show row if it has data, or if it's the first row and no data exists in the section (optional, but good for UX)
      // Actually, for "Add Item" logic, we just want to show rows that are "active".
      // Since we don't have an "active" flag, we infer it from data presence.
      // But if user clears data, the row disappears? That's bad.
      // We should probably show all rows that have data, plus one empty row if available?
      // Or just rely on "Add Item" to find the next empty row and "activate" it by setting a placeholder or just rendering it.
      // But wait, if the data is empty, how do we know it's "added"?
      // We can check if the key exists in formData? No, we initialized all keys.
      // Let's assume "added" means description or amount is not empty string.
      const hasAmount = amount !== '' && amount !== null && amount !== undefined && Number(amount) !== 0;
      if (assetRowIsOpen(formData['Schedule for Assets'], i, desc, amount)) {
        items.push({ row: i, description: desc, amount: amount });
      }
    }
    return items;
  }, [formData]);

  const addAssetItem = useCallback((sectionName) => {
    const section = getAssetSections(formData['Term Loan Details']?.['i46'])[sectionName];
    if (!section) return;
    const openRows = readOpenAssetRows(formData['Schedule for Assets']);
    let emptyRow = -1;
    for (let i = section.start; i <= section.end; i++) {
      const desc = formData['Schedule for Assets'][`d${i}`];
      const amount = formData['Schedule for Assets'][`e${i}`];
      const descBlank = desc == null || String(desc).trim() === '';
      const amountBlank = amount == null || String(amount).trim() === '' || Number(amount) === 0;
      if (!openRows.has(i) && descBlank && amountBlank) {
        emptyRow = i;
        break;
      }
    }

    if (emptyRow !== -1) {
      setFormData(prev => ({
        ...prev,
        'Schedule for Assets': withOpenAssetRow({
          ...prev['Schedule for Assets'],
          [`d${emptyRow}`]: '',
          [`e${emptyRow}`]: ''
        }, emptyRow)
      }));
      // Track that this category now has items
      setCategoriesWithItems(prev => new Set([...prev, sectionName]));
    } else {
      alert('Maximum items reached for this category.');
    }
  }, [formData]);

  const updateAssetItem = useCallback((row, field, value) => {
    // Find which category this row belongs to
    let categoryName = null;
    const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
    for (const [cat, config] of Object.entries(currentSections)) {
      if (row >= config.start && row <= config.end) {
        categoryName = cat;
        break;
      }
    }

    setFormData(prev => {
      const newData = {
        ...prev,
        'Schedule for Assets': {
          ...prev['Schedule for Assets'],
          [`${field}${row}`]: value
        }
      };

      // Track categories with items
      if (categoryName) {
        const section = currentSections[categoryName];
        let hasItems = false;
        for (let i = section.start; i <= section.end; i++) {
          const desc = newData['Schedule for Assets'][`d${i}`] || '';
          const amount = newData['Schedule for Assets'][`e${i}`] || '';
          if (desc !== '' || (amount !== '' && amount !== 0 && amount !== '0')) {
            hasItems = true;
            break;
          }
        }

        setCategoriesWithItems(prev => {
          const newSet = new Set(prev);
          if (hasItems) {
            newSet.add(categoryName);
          } else {
            newSet.delete(categoryName);
          }
          return newSet;
        });
      }

      return newData;
    });
  }, []);

  const removeAssetItem = useCallback((row) => {
    // Find which category this row belongs to
    let categoryName = null;
    const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
    for (const [cat, config] of Object.entries(currentSections)) {
      if (row >= config.start && row <= config.end) {
        categoryName = cat;
        break;
      }
    }

    setFormData(prev => {
      const newData = {
        ...prev,
        'Schedule for Assets': withoutOpenAssetRow({
          ...prev['Schedule for Assets'],
          [`d${row}`]: '',
          [`e${row}`]: ''
        }, row)
      };

      // Check if category still has items after removal
      if (categoryName) {
        const section = currentSections[categoryName];
        let hasItems = false;
        for (let i = section.start; i <= section.end; i++) {
          const desc = newData['Schedule for Assets'][`d${i}`] || '';
          const amount = newData['Schedule for Assets'][`e${i}`] || '';
          if (desc !== '' || (amount !== '' && amount !== 0 && amount !== '0')) {
            hasItems = true;
            break;
          }
        }

        if (!hasItems) {
          setCategoriesWithItems(prev => {
            const newSet = new Set(prev);
            newSet.delete(categoryName);
            return newSet;
          });
        }
      }

      return newData;
    });
  }, []);

  const fillTestData = useCallback(() => {
    const tenure = positiveTenure(formData['Term Loan Details']?.i46);
    const assetSections = getAssetSections(tenure);
    const filledAssets = buildCellSchedule(assetSections, { amountStart: 1.01, loanPercent: 60 });
    const assetsData = filledAssets.schedule;
    const loanPercentagesData = filledAssets.loanPct;
    const formulaRow = tenure > 7 ? 289 : 272;
    const expensesData = stampNestedAmounts(buildMfgIndirectExpenses(tenure), {
      amountStart: 500,
      skipRows: [formulaRow],
    });

    setFormData(prev => ({
      ...prev,
      'General Information': {
        'i7': 'Sole Proprietorship',
        'i8': 'Praveen Kumar',
        'i9': '9876543210',
        'i10': '123456789012',
        'bank_name': 'HDFC Bank',
        'branch_name': 'Corporate Branch',
        'i11': 'ABCDE1234F',
        'i12': '35',
        'i13': 'Male',
        'i14': 'Manufacturing sector',
        'i15': 'Manufacturing of Goods',
        'i16': '17-3-47,thadepalli center, Vijayawada',
        'residential_address': '12-5-30, Brodipet, Guntur',
        'i17': 'Praveen Kumar',
        'i18': 'ABCDE1234F',
        'i19': 'Graduate',
        'i20': 'PMEGP',
        'i21': 'OC',
        'i22': 'Urban(Other than Panchayat)'
      },
      'Prepared By': {
        'j136': 'PARVEZ AND NARAYANA',
        'j137': 'Chartered Accountants',
        'j138': 'Vijayawada',
        'j139': '9014221011',
        'required_stamp': FRCC_REQUIRED_STAMP_DEFAULT
      },
      'Expected Employment Generation': {
        'i24': '5', 'j24': '100000',
        'i25': '3', 'j25': '45000',
        'i26': '2', 'j26': '20000'
      },
      'Term Loan Details': {
        'h44': '10',
        'i45': 'Monthly',
        'i46': tenure == null ? '' : String(tenure),
        'i47': 'Fixed EMI',
        'i48': '6',
        'h49': '1',
        'i51': '2025-26',
        'i52': '2025-04',
        'i53': '2025-04',
      },
      'Indirect Expenses Increment': {
        'h64': '5', 'h65': '2', 'h66': '2', 'h67': '1', 'h68': '1', 'i56': '2.5'
      },
      'Schedule for Assets': assetsData,
      'Schedule for Indirect Expenses': expensesData
    }));

    // Set loan percentages
    setLoanPercentages(loanPercentagesData);
    setLoanAmounts(filledAssets.loanAmt);
  }, [formData]);

  const handleExpenseTabChange = (newTabIndex) => {
    setVisitedExpenseCategories(prev => new Set([...prev, newTabIndex]));
    setIndirectActiveTab(newTabIndex);

    const expenseCategories = Object.keys(formData['Schedule for Indirect Expenses'] || {});
    const categoryName = expenseCategories[newTabIndex];
    if (categoryName && expenseValidationErrors[categoryName]) {
      setExpenseValidationErrors(prev => {
        const next = { ...prev };
        delete next[categoryName];
        return next;
      });
    }
  };

  // Handle asset tab switching with validation
  const handleAssetTabChange = (newTabIndex) => {
    const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
    const assetCategories = Object.keys(currentSections);
    const currentCategoryName = assetCategories[activeAssetTab];
    const currentItems = getAssetItems(currentCategoryName);
    const hasItems = currentItems.some(item => String(item?.description || '').trim() !== '' || (item.amount && item.amount !== 0));

    // If current category has items, validate loan percentage (0% is allowed)
    if (hasItems) {
      const loanPercentage = loanPercentages[currentCategoryName];
      if (loanPercentage === undefined || loanPercentage === null || String(loanPercentage).trim() === '' || Number(loanPercentage) < 0 || isNaN(Number(loanPercentage))) {
        setAssetValidationErrors(prev => ({
          ...prev,
          [currentCategoryName]: 'Please enter Loan Percentage (%) before switching to another category.'
        }));
        return; // Prevent tab switch
      }
    }

    // Clear any existing error for current category
    setAssetValidationErrors(prev => {
      const newErrors = { ...prev };
      delete newErrors[currentCategoryName];
      return newErrors;
    });

    // Mark both current and new category as visited
    setVisitedAssetCategories(prev => new Set([...prev, activeAssetTab, newTabIndex]));

    // Switch to new tab
    setActiveAssetTab(newTabIndex);
  };

  const handleNext = () => {
    const currentSection = sections[currentStep];

    if (currentSection.key === 'general') {
      const errors = validateGeneralInformation(formData['General Information'] || {});
      setGeneralInfoErrors(errors);
      if (Object.keys(errors).length > 0) return;
    }

    if (currentSection.key === 'term') {
      const errors = validateMeansOfFinance(formData);
      setMeansOfFinanceErrors(errors);
      if (Object.keys(errors).length > 0) return;
    }

    if (currentSection.key === 'assets') {
      const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
      const assetCategories = Object.keys(currentSections);

      const categoriesMissingLoanPercentage = assetCategories.filter((categoryName) => {
        const categoryItems = getAssetItems(categoryName);
        const hasAmountEntered = categoryItems.some((item) => {
          const amount = item?.amount;
          return amount !== undefined && amount !== null && String(amount).trim() !== '' && Number(amount) > 0;
        });

        if (!hasAmountEntered) return false;

        const loanPercentage = loanPercentages[categoryName];
        return loanPercentage === undefined || loanPercentage === null || String(loanPercentage).trim() === '' || Number(loanPercentage) < 0 || isNaN(Number(loanPercentage));
      });

      if (categoriesMissingLoanPercentage.length > 0) {
        const categoryErrors = {};
        categoriesMissingLoanPercentage.forEach((categoryName) => {
          categoryErrors[categoryName] = 'Please enter Loan Percentage (%) before proceeding.';
        });
        setAssetValidationErrors(prev => ({ ...prev, ...categoryErrors }));

        const firstMissingCategory = categoriesMissingLoanPercentage[0];
        const firstMissingIndex = assetCategories.indexOf(firstMissingCategory);
        if (firstMissingIndex >= 0) {
          setActiveAssetTab(firstMissingIndex);
        }

        alert(`Please enter Loan Percentage (%) for these sub sections: ${categoriesMissingLoanPercentage.join(', ')}`);
        return;
      }

      if (visitedAssetCategories.size < assetCategories.length) {
        const shouldProceed = window.confirm('Are you sure you visited all sections and entered required or desired values?');
        if (!shouldProceed) return;
      }
    }

    if (currentSection.key === 'expenses') {
      const expenseCategories = Object.keys(formData['Schedule for Indirect Expenses'] || {});
      const newErrors = {};
      const missingIncrementCategories = [];

      expenseCategories.forEach((categoryName) => {
        const categoryData = formData['Schedule for Indirect Expenses']?.[categoryName] || {};
        const hasAmountEntered = Object.entries(categoryData).some(([key, value]) => {
          if (!key.startsWith('e')) {
            return false;
          }
          if (value === undefined || value === null) {
            return false;
          }
          const trimmed = String(value).trim();
          if (trimmed === '') {
            return false;
          }
          const numericValue = parseFloat(trimmed);
          return !isNaN(numericValue) && numericValue > 0;
        });

        if (!hasAmountEntered) {
          return;
        }

        const incrementKey = EXPENSE_INCREMENT_MAP[categoryName];
        const incrementValue = incrementKey ? formData['Indirect Expenses Increment']?.[incrementKey] : null;
        if (incrementKey && (incrementValue === undefined || incrementValue === null || String(incrementValue).trim() === '')) {
          newErrors[categoryName] = 'Please enter Final Increment Percentage (%) for this section.';
          missingIncrementCategories.push(categoryName);
        }
      });

      if (missingIncrementCategories.length > 0) {
        setExpenseValidationErrors(newErrors);
        const focusCategory = missingIncrementCategories[0];
        const focusIndex = expenseCategories.indexOf(focusCategory);
        if (focusIndex >= 0) {
          setIndirectActiveTab(focusIndex);
        }
        return;
      }

      const unvisitedCategories = expenseCategories.filter((_, idx) => !visitedExpenseCategories.has(idx));
      if (unvisitedCategories.length > 0) {
        const unvisitedErrors = {};
        unvisitedCategories.forEach((categoryName) => {
          unvisitedErrors[categoryName] = 'Please visit this section before proceeding.';
        });
        setExpenseValidationErrors(unvisitedErrors);

        const unvisitedIndex = expenseCategories.findIndex((_, idx) => !visitedExpenseCategories.has(idx));
        if (unvisitedIndex !== -1) {
          setIndirectActiveTab(unvisitedIndex);
        }
        return;
      }

      if (Object.keys(expenseValidationErrors).length > 0) {
        setExpenseValidationErrors({});
      }
    }

    const skipCanProceedGate = currentSection.key === 'general' || currentSection.key === 'term';
    if ((skipCanProceedGate || canProceed) && currentStep < sections.length - 1) {
      setCurrentStep(prev => prev + 1);
    }
  };

  const handlePrevious = () => {
    if (currentStep > 0) {
      setCurrentStep(prev => prev - 1);
    }
  };

  const buildSubmitPayload = () => {
    const extractCellData = (obj, result = {}) => {
      for (const [key, value] of Object.entries(obj)) {
        if (/^[a-z]+\d+$/i.test(key)) {
          result[key] = value;
        } else if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
          extractCellData(value, result);
        }
      }
      return result;
    };

    // Send only the asset and expense rows of the active tenure layout. Rows of
    // the other layout (the ≤7 placeholders every new form starts with, or rows
    // left in a reopened draft) would land on assets, expenses or the salary
    // formula of the selected workbook.
    const submitTenure = formData['Term Loan Details']?.['i46'];
    const activeExpenseRows = mfgExpenseRowSet(submitTenure);
    const activeExpenses = {};
    Object.entries(formData['Schedule for Indirect Expenses'] || {}).forEach(([category, bucket]) => {
      if (!bucket || typeof bucket !== 'object' || Array.isArray(bucket)) return;
      activeExpenses[category] = Object.fromEntries(
        Object.entries(bucket).filter(([key]) => !/^[de]\d+$/.test(key) || activeExpenseRows.has(Number(key.slice(1))))
      );
    });
    const updatedFormData = {
      ...formData,
      'Term Loan Details': {
        ...formData['Term Loan Details']
      },
      'Schedule for Assets': keepNamedCellsInActiveWindows(formData['Schedule for Assets'], getAssetSections(submitTenure)),
      'Schedule for Indirect Expenses': activeExpenses,
    };
    if (updatedFormData['General Information'] && Object.prototype.hasOwnProperty.call(updatedFormData['General Information'], 'i23')) {
      updatedFormData['General Information'] = normalizeGeneralInformation(updatedFormData['General Information']);
    }

    if (updatedFormData['Term Loan Details']?.['i52'] && updatedFormData['Term Loan Details']['i52'].includes('-')) {
      const [year, month] = updatedFormData['Term Loan Details']['i52'].split('-');
      if (year && month) {
        // Excel expects 01-MM-YYYY (DMY day=1) so Apr-2026 → 01-04-2026
        updatedFormData['Term Loan Details']['i52'] = `01-${month.padStart(2, '0')}-${year}`;
      }
    }
    if (updatedFormData['Term Loan Details']?.['i53'] && updatedFormData['Term Loan Details']['i53'].includes('-')) {
      const [year, month] = updatedFormData['Term Loan Details']['i53'].split('-');
      const date = new Date(year, month - 1, 1);
      const monthName = date.toLocaleString('en-US', { month: 'short' });
      updatedFormData['Term Loan Details']['i53'] = `${monthName}-${year.slice(-2)}`;
    }

    const excelData = extractCellData(updatedFormData);

    // First six admin amounts (office rent through office maintenance). Blank stays 0.
    // ≤7 rows are 251-256. Tenure > 7 rows are 268-273. Rows 239-246 are assets on this workbook.
    const expenseTenure = Number(updatedFormData['Term Loan Details']?.i46);
    const adminStart = expenseTenure > 7 ? 268 : 251;
    for (let row = adminStart; row < adminStart + 6; row += 1) {
      const key = `e${row}`;
      const raw = excelData[key];
      if (raw === undefined || raw === null || String(raw).trim() === '') {
        excelData[key] = 0;
      }
    }

    const loanPercentageCells = {};
    const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
    Object.entries(currentSections).forEach(([categoryName, config]) => {
      if (config.loanCell) {
        loanPercentageCells[config.loanCell] = loanPercentages[categoryName] || 0;
      }
    });

    return {
      ...updatedFormData,
      rawFormData: JSON.parse(JSON.stringify(formData)),
      excelData,
      bank_name: formData['Prepared By']?.['bank_name'] || '',
      branch_name: formData['Prepared By']?.['branch_name'] || '',
      'Asset Loan Percentages': loanPercentages,
      'Asset Loan Amounts': loanAmounts,
      'Loan Percentage Cells': loanPercentageCells
    };
  };

  const getDraftSnapshot = () => buildEditableDraftSnapshot(formData, {
    _wizardStep: currentStep,
    'Asset Loan Percentages': loanPercentages,
    'Asset Loan Amounts': loanAmounts,
  });

  const handleSubmit = () => {
    onSubmit(buildSubmitPayload());
  };





  const renderPreparedBy = () => (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Partner Name 1
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['j136']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'j136', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter partner name 1 (optional)"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Partner Name 2
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['j137']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'j137', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter partner name 2 (optional)"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Address
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['j138']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'j138', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter address"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Mobile Number
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['j139']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'j139', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter mobile number"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Required Stamp
          </label>
          <select
            value={(formData['Prepared By'] && formData['Prepared By']['required_stamp']) || 'No'}
            onChange={(e) => handleFieldChange('Prepared By', 'required_stamp', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
          >
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
          <span className="text-xs text-gray-500 block">Select whether CA stamp is required on the report</span>
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Bank Name / Department Name
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['bank_name']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'bank_name', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter bank or department name"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Branch Name
          </label>
          <input
            type="text"
            value={(formData['Prepared By'] && formData['Prepared By']['branch_name']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'branch_name', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter branch name"
          />
        </div>

        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Bank Mobile No
          </label>
          <input
            type="tel"
            value={(formData['Prepared By'] && formData['Prepared By']['banker_mobile']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'banker_mobile', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter bank mobile number"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            Banker Mail ID
          </label>
          <input
            type="email"
            value={(formData['Prepared By'] && formData['Prepared By']['banker_mail_id']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'banker_mail_id', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="Enter banker email"
            autoComplete="off"
          />
        </div>
        <div className="space-y-1.5">
          <label className="block text-xs font-semibold text-gray-800">
            CIBIL Score
          </label>
          <input
            type="text"
            inputMode="numeric"
            value={(formData['Prepared By'] && formData['Prepared By']['cibil_score']) || ''}
            onChange={(e) => handleFieldChange('Prepared By', 'cibil_score', e.target.value)}
            className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
            placeholder="e.g. 750"
            autoComplete="off"
          />
        </div>
      </div>
    </div>
  );

  const renderCurrentStep = () => {
    switch (sections[currentStep].key) {
      case 'general':
        return (
          <div className="space-y-4">
            {Object.keys(generalInfoErrors).length > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-semibold text-red-700 mb-1">Please fix the following errors:</p>
                <ul className="list-disc list-inside text-xs text-red-700 space-y-0.5">
                  {Object.entries(generalInfoErrors).map(([field, error]) => (
                    <li key={field}>{generalInfoFieldLabels[field] ? `${generalInfoFieldLabels[field]}: ${error}` : error}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Status of Concern</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i7']}
                onChange={(e) => handleFieldChange('General Information', 'i7', e.target.value)}
              >
                <option value="">Select Status</option>
                <option value="Sole Proprietorship">Sole Proprietorship</option>
                <option value="Partnership Firm">Partnership Firm</option>
                <option value="Private limited Company">Private limited Company</option>
                <option value="LLP">LLP</option>
                <option value="Society">Society</option>
                <option value="Trust">Trust</option>
                <option value="Federation">Federation</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Name of Authorised Person *</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i8']}
                onChange={(e) => handleFieldChange('General Information', 'i8', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Mobile Number</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i9']}
                onChange={(e) => handleFieldChange('General Information', 'i9', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Aadhar Number (Optional)</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i10']}
                onChange={(e) => handleFieldChange('General Information', 'i10', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">PAN of Proprietor (Optional)</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i11']}
                onChange={(e) => handleFieldChange('General Information', 'i11', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Age</label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i12']}
                onChange={(e) => handleFieldChange('General Information', 'i12', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Gender</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i13']}
                onChange={(e) => handleFieldChange('General Information', 'i13', e.target.value)}
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Others">Others</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Sector</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i14']}
                onChange={(e) => handleFieldChange('General Information', 'i14', e.target.value)}
              >
                <option value="">Select Sector</option>
                <option value="Manufacturing sector">Manufacturing sector</option>
                <option value="service sector with stock">service sector with stock</option>
                <option value="service sector without stock">service sector without stock</option>
                <option value="Trading sector">Trading sector</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Nature of Business</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i15']}
                onChange={(e) => handleFieldChange('General Information', 'i15', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Address</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i16']}
                onChange={(e) => handleFieldChange('General Information', 'i16', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Residential Address (Optional)</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['residential_address'] || ''}
                onChange={(e) => handleFieldChange('General Information', 'residential_address', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Name of Firm/Company (Optional)</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i17']}
                onChange={(e) => handleFieldChange('General Information', 'i17', e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">PAN of Firm/Company (Optional)</label>
              <input
                type="text"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i18']}
                onChange={(e) => handleFieldChange('General Information', 'i18', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Education Qualification</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i19']}
                onChange={(e) => handleFieldChange('General Information', 'i19', e.target.value)}
              >
                <option value="">Select Qualification</option>
                <option value="Below 8th">Below 8th</option>
                <option value="Above 8th">Above 8th</option>
                <option value="SSC 10th+2">SSC 10th</option>
                <option value="SSC 10th+2">intermediate +2</option>
                <option value="Graduate">Graduate</option>
                <option value="Post Graduate">Post Graduate</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Scheme</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i20']}
                onChange={(e) => handleFieldChange('General Information', 'i20', e.target.value)}
              >
                <option value="">Select Scheme</option>
                <option value="AP IDP 4.0">AP IDP 4.0</option>
                <option value="Industrial park Land Allotment">Industrial park Land Allotment</option>
                <option value="PMEGP">PMEGP</option>
                <option value="Mudra">Mudra</option>
                <option value="PMFME">PMFME</option>
                <option value="PMMSY">PMMSY</option>
                <option value="Startup India">Startup India</option>
                   <option value="CMEGP">CMEGP</option>
                <option value="Other MSME">Other MSME</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Caste</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i21']}
                onChange={(e) => handleFieldChange('General Information', 'i21', e.target.value)}
              >
                <option value="">Select Caste</option>
                <option value="OC">OC</option>
                <option value="SC">SC</option>
                <option value="ST">ST</option>
                <option value="BC">BC</option>
                <option value="Minority">Minority</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Unit Location</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['General Information']['i22']}
                onChange={(e) => handleFieldChange('General Information', 'i22', e.target.value)}
              >
                <option value="">Select Location</option>
                <option value="Rural(Panchayat)">Rural(Panchayat)</option>
                <option value="Urban(Other than Panchayat)">Urban(Other than Panchayat)</option>
              </select>
            </div>
          </div>
          </div>
        );

      case 'employment':
        return (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Skilled Employees</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['i24']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'i24', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Salary per Employee Per Month</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['j24']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'j24', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Semi Skilled Employees</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['i25']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'i25', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Salary per Employee Per Month</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['j25']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'j25', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Unskilled Employees</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['i26']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'i26', e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <label className="block text-sm font-medium text-gray-700">Salary per Employee Per Month</label>
                <input
                  type="number" onWheel={(e) => e.target.blur()}
                  className="w-full p-2 border border-gray-300 rounded-md"
                  value={formData['Expected Employment Generation']['j26']}
                  onChange={(e) => handleFieldChange('Expected Employment Generation', 'j26', e.target.value)}
                />
              </div>
            </div>
          </div>
        );

      case 'term':
        return (
          <div className="space-y-4">
            {Object.keys(meansOfFinanceErrors).length > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-semibold text-red-700 mb-1">Please fix the following errors:</p>
                <ul className="list-disc list-inside text-xs text-red-700 space-y-0.5">
                  {Object.entries(meansOfFinanceErrors).map(([field, error]) => (
                    <li key={field}>{meansOfFinanceFieldLabels[field] ? `${meansOfFinanceFieldLabels[field]}: ${error}` : error}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Interest Rate (%)</label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                step="0.01"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['h44']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'h44', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Installment Period</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i45']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i45', e.target.value)}
              >
                <option value="">Select Period</option>
                <option value="Monthly">Monthly</option>
                <option value="Quarterly">Quarterly</option>
                <option value="Half yearly">Half yearly</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Tenure (Years)</label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i46']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i46', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                <span className="inline-flex items-center gap-1">
                  Repayment Type
                  <span className="relative group inline-flex items-center">
                    <InformationCircleIcon className="h-4 w-4 text-gray-500 cursor-help" aria-label="Ask your banker" />
                    <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-800 px-2 py-1 text-[10px] font-medium text-white group-hover:block">
                      ask your banker
                    </span>
                  </span>
                </span>
              </label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i47']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i47', e.target.value)}
              >
                <option value="">Select Type</option>
                <option value="Fixed EMI">Fixed EMI</option>
                <option value="Fixed Principal">Fixed Principal</option>
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                <span className="inline-flex items-center gap-1">
                  Moratorium Period (Months)
                  <span className="relative group inline-flex items-center">
                    <InformationCircleIcon className="h-4 w-4 text-gray-500 cursor-help" aria-label="only interest amount will be paid, no fixed amount" />
                    <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-800 px-2 py-1 text-[10px] font-medium text-white group-hover:block">
                      only interest amount will be paid, no fixed amount
                    </span>
                  </span>
                </span>
              </label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i48']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i48', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Processing Fees Rate (%)</label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                step="0.01"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['h49']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'h49', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Loan Financial Year</label>
              <select
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i51']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i51', e.target.value)}
              >
                <option value="">Select Year</option>
                {generateFinancialYearOptions().map(opt => (
                  <option key={opt} value={opt}>{opt}</option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">Loan Start Month (Month immediately after Sanction Month)</label>
              <input
                type="month"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i52']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i52', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">First Sale Bill Month</label>
              <input
                type="month"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Term Loan Details']['i53']}
                onChange={(e) => handleFieldChange('Term Loan Details', 'i53', e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <label className="block text-sm font-medium text-gray-700">
                <span className="inline-flex items-center gap-1">
                  Average DSCR Ratio Required
                  <span className="relative group inline-flex items-center">
                    <InformationCircleIcon className="h-4 w-4 text-gray-500 cursor-help" aria-label="Ask your banker" />
                    <span className="pointer-events-none absolute left-1/2 top-full z-10 mt-1 hidden -translate-x-1/2 whitespace-nowrap rounded bg-gray-800 px-2 py-1 text-[10px] font-medium text-white group-hover:block">
                      ask your banker
                    </span>
                  </span>
                </span>
              </label>
              <input
                type="number" onWheel={(e) => e.target.blur()}
                step="0.01"
                min="1.75"
                max="5.0"
                className="w-full p-2 border border-gray-300 rounded-md"
                value={formData['Indirect Expenses Increment']['i56']}
                onChange={(e) => handleFieldChange('Indirect Expenses Increment', 'i56', e.target.value)}
              />
            </div>
          </div>
          </div>
        );

      case 'assets': {
        const currentSections = getAssetSections(formData['Term Loan Details']?.['i46']);
        const assetCategories = Object.keys(currentSections);
        const activeCategoryName = assetCategories[activeAssetTab] || assetCategories[0];
        const activeItems = getAssetItems(activeCategoryName);
        const sectionConfig = currentSections[activeCategoryName];
        const maxItems = sectionConfig.end - sectionConfig.start + 1;

        // Calculate total for the current category
        const categoryTotal = activeItems.reduce((sum, item) => sum + (parseFloat(item.amount) || 0), 0);

        return (
          <div className="space-y-6">
            <div className="bg-purple-50 p-4 rounded-lg">
              <h3 className="text-lg font-medium text-purple-800 mb-2">Schedule for Assets</h3>
              <p className="text-sm text-[#7e22ce]">
                Please enter the details for each asset category. Select a category tab to view its items.
              </p>
              <div className="mt-3 p-3 bg-white rounded-lg border border-purple-200">
                <p className="text-sm text-purple-700">
                  <strong>Progress:</strong> {visitedAssetCategories.size} of {assetCategories.length} categories visited.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2 pb-3 border-b border-gray-200">
              {assetCategories.map((categoryName, idx) => (
                <button
                  key={categoryName}
                  onClick={() => handleAssetTabChange(idx)}
                  type="button"
                  className={`px-3 py-1.5 rounded-lg transition-all duration-300 text-xs font-medium ${activeAssetTab === idx
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                    }`}
                >
                  {categoryName}
                </button>
              ))}
            </div>

            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <div className="flex justify-between items-center mb-4 pb-3 border-b border-gray-200">
                <h4 className="font-semibold text-gray-800">{activeCategoryName}</h4>
                <div className="px-4 py-1.5 bg-gray-900 text-white rounded-lg">
                  <span className="text-sm font-bold">
                    Total: ₹{categoryTotal.toLocaleString('en-IN')} Lakhs
                  </span>
                </div>
              </div>

              {/* Display validation errors */}
              {assetValidationErrors[activeCategoryName] && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
                  <p className="text-sm text-red-700 font-medium">{assetValidationErrors[activeCategoryName]}</p>
                </div>
              )}

              <div className="grid grid-cols-12 gap-3 mb-3">
                <div className="col-span-6 font-semibold text-gray-800 bg-gray-100 p-2 rounded-lg text-xs">
                  Asset name or description
                </div>
                <div className="col-span-5 font-semibold text-gray-800 bg-gray-100 p-2 rounded-lg text-xs">
                  Amount (₹ in Lakhs)
                </div>
                <div className="col-span-1"></div>
              </div>

              <div className="space-y-2 max-h-72 overflow-y-auto custom-scrollbar pr-1">
                {activeItems.length === 0 && (
                  <div className="text-center py-4 text-gray-500 text-sm italic">
                    No items added yet. Click "Add Item" to start.
                  </div>
                )}
                {activeItems.map((item) => (
                  <div key={item.row} className="grid grid-cols-12 gap-3">
                    <input
                      type="text"
                      placeholder="Asset name or description"
                      value={item.description}
                      onChange={(e) => updateAssetItem(item.row, 'd', e.target.value)}
                      className="col-span-6 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
                    />
                    <input
                      type="number" onWheel={(e) => e.target.blur()}
                      placeholder="Amount"
                      min="0"
                      value={item.amount}
                      onChange={(e) => updateAssetItem(item.row, 'e', e.target.value)}
                      className="col-span-5 px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent transition-all duration-300 bg-white"
                    />
                    <button
                      type="button"
                      onClick={() => removeAssetItem(item.row)}
                      className="col-span-1 px-2 py-2 border-2 border-red-500 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all duration-300 flex items-center justify-center"
                    >
                      <TrashIcon className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => addAssetItem(activeCategoryName)}
                disabled={activeItems.length >= maxItems}
                className={`mt-3 px-4 py-2 text-xs rounded-lg font-medium transition-all duration-300 flex items-center gap-1.5 ${activeItems.length >= maxItems
                  ? 'bg-gray-200 cursor-not-allowed text-gray-500 border border-gray-300'
                  : 'border-2 border-gray-900 text-gray-900 hover:bg-gray-900 hover:text-white'
                  }`}
              >
                <PlusIcon className="w-4 h-4" />
                Add Item ({activeItems.length}/{maxItems})
              </button>

              {/* Loan Requirement Section */}
              {categoryTotal > 0 && (
                <div className="mt-6 pt-4 border-t-2 border-purple-200">
                  <div className="bg-purple-50 p-4 rounded-lg">
                    <h5 className="text-sm font-semibold text-purple-800 mb-3 flex items-center gap-2">
                      <CreditCardIcon className="w-4 h-4" />
                      Loan Requirement for {activeCategoryName}
                    </h5>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {/* Loan Percentage Input */}
                      <div>
                        <label className="block text-xs font-medium text-purple-700 mb-1">
                          Loan Percentage (%)
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={loanPercentages[activeCategoryName] ?? ''}
                            onChange={(e) => handleLoanPercentageChange(activeCategoryName, e.target.value)}
                            className="w-full px-3 py-2 text-sm border-2 border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white"
                            placeholder="Enter loan %"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-500 font-medium">%</span>
                        </div>
                      </div>

                      {/* Loan Amount Input */}
                      <div>
                        <label className="block text-xs font-medium text-purple-700 mb-1">
                          Loan Amount (₹ in Lakhs)
                        </label>
                        <div className="relative">
                          <input
                            type="text"
                            value={loanAmounts[activeCategoryName] || ''}
                            onChange={(e) => handleLoanAmountChange(activeCategoryName, e.target.value, categoryTotal)}
                            className="w-full px-3 py-2 text-sm border-2 border-purple-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-purple-500 bg-white"
                            placeholder="Enter loan amount"
                          />
                          <span className="absolute right-3 top-1/2 -translate-y-1/2 text-purple-500 font-medium">₹</span>
                        </div>
                      </div>
                    </div>

                    {/* Summary Display */}
                    <div className="mt-3 p-3 bg-white rounded-lg border border-purple-200">
                      <div className="flex justify-between items-center text-sm">
                        <span className="text-gray-600">Category Total:</span>
                        <span className="font-semibold text-gray-900">₹{categoryTotal.toLocaleString('en-IN')} Lakhs</span>
                      </div>
                      <div className="flex justify-between items-center text-sm mt-1">
                        <span className="text-gray-600">Loan Required ({(parseFloat(loanPercentages[activeCategoryName]) || 0).toFixed(1)}%):</span>
                        <span className="font-bold text-purple-700">
                          ₹{loanAmounts[activeCategoryName] && loanAmounts[activeCategoryName] !== ''
                            ? parseFloat(loanAmounts[activeCategoryName]).toLocaleString('en-IN', { maximumFractionDigits: 2 })
                            : calculateLoanAmount(activeCategoryName, categoryTotal).toLocaleString('en-IN', { maximumFractionDigits: 2 })
                          } Lakhs
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'expenses': {
        const expenseCategories = Object.keys(formData['Schedule for Indirect Expenses']);
        const activeCategory = expenseCategories[indirectActiveTab] || expenseCategories[0];
        const activeExpenses = formData['Schedule for Indirect Expenses'][activeCategory];
        const incrementKey = EXPENSE_INCREMENT_MAP[activeCategory];
        const expenseErrors = Object.entries(expenseValidationErrors);

        return (
          <div className="space-y-6">
            {expenseErrors.length > 0 && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
                <p className="text-sm font-semibold text-red-700 mb-1">Please fix the following before continuing:</p>
                <ul className="list-disc list-inside text-xs text-red-700 space-y-0.5">
                  {expenseErrors.map(([category, error]) => (
                    <li key={category}>{category}: {error}</li>
                  ))}
                </ul>
              </div>
            )}
            <div className="bg-purple-50 p-4 rounded-lg">
              <h3 className="text-lg font-medium text-purple-800 mb-2">Schedule for Indirect Expenses</h3>
              <p className="text-sm text-[#7e22ce]">
                Please enter the details and increment percentage for each expense category.
              </p>
            </div>

            <div className="flex flex-wrap gap-2 pb-3 border-b border-gray-200">
              {expenseCategories.map((categoryName, idx) => (
                <button
                  key={categoryName}
                  onClick={() => handleExpenseTabChange(idx)}
                  type="button"
                  className={`px-3 py-1.5 rounded-lg transition-all duration-300 text-xs font-medium ${indirectActiveTab === idx
                    ? 'bg-gray-900 text-white'
                    : 'bg-white text-gray-700 border border-gray-300 hover:bg-gray-50'
                    }`}
                >
                  {categoryName}
                </button>
              ))}
            </div>

            <div className="bg-white border border-gray-200 rounded-lg p-4">
              <h4 className="font-semibold text-gray-800 mb-4">{activeCategory}(Rs per Month)</h4>

              <div className="space-y-2">
                {activeCategory === 'Employee Related Expenses' && (
                  (() => {
                    const skilledNum = parseFloat(formData['Expected Employment Generation']?.['i24'] || 0);
                    const skilledCost = parseFloat(formData['Expected Employment Generation']?.['j24'] || 0);

                    const semiSkilledNum = parseFloat(formData['Expected Employment Generation']?.['i25'] || 0);
                    const semiSkilledCost = parseFloat(formData['Expected Employment Generation']?.['j25'] || 0);

                    const unskilledNum = parseFloat(formData['Expected Employment Generation']?.['i26'] || 0);
                    const unskilledCost = parseFloat(formData['Expected Employment Generation']?.['j26'] || 0);

                    const totalSalaries = (skilledNum * skilledCost) + (semiSkilledNum * semiSkilledCost) + (unskilledNum * unskilledCost);

                    return (
                      <div className="grid grid-cols-12 gap-4 mb-2 items-center bg-gray-50 p-2 rounded border border-gray-200">
                        <div className="col-span-7">
                          <label className="block text-sm font-semibold text-gray-700">
                            Salaries and wages (office & admin staff)
                          </label>
                          <span className="text-xs text-gray-500 block">(Auto-calculated from Employment Generation)</span>
                        </div>
                        <div className="col-span-5">
                          <input
                            type="text"
                            value={totalSalaries}
                            readOnly
                            disabled
                            className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg bg-gray-100 text-gray-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    );
                  })()
                )}
                {Object.entries(activeExpenses).map(([key, value]) => {
                  if (key.startsWith('d')) return null; // Skip label keys
                  if (key === 'totalComponents') return null;

                  // Find corresponding label key (e.g., e239 -> d239)
                  const labelKey = 'd' + key.substring(1);
                  const label = activeExpenses[labelKey];

                  return (
                    <div key={key} className="grid grid-cols-12 gap-3 py-2 border-b border-gray-100 last:border-0">
                      <div className="col-span-7 flex items-center">
                        <input
                          type="text"
                          value={activeExpenses[labelKey] ?? label}
                          onChange={(e) => handleExpenseChange(activeCategory, labelKey, e.target.value)}
                          className="w-full px-2 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent bg-gray-50 hover:bg-white transition-colors"
                          placeholder={label}
                        />
                      </div>
                      <div className="col-span-5">
                        <input
                          type="number" onWheel={(e) => e.target.blur()}
                          className="w-full px-3 py-1.5 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900 focus:border-transparent"
                          value={
                            value === 0 || value === undefined || value === null
                              ? ''
                              : value
                          }
                          onChange={(e) => handleExpenseChange(activeCategory, key, e.target.value)}
                          placeholder="Enter amount (₹)"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Increment Percentage Field */}
              {incrementKey && (
                <div className="mt-6 pt-4 border-t border-gray-200">
                  <div className="p-3 bg-indigo-50 border border-indigo-200 rounded-lg">
                    <label className="block text-sm font-semibold text-indigo-700 mb-1">
                      {activeCategory} Annual Increment Percentage
                    </label>
                    <div className="relative">
                      <input
                        type="number" onWheel={(e) => e.target.blur()}
                        className={`w-full px-3 py-2 text-sm border rounded-lg focus:outline-none focus:ring-2 ${expenseValidationErrors[activeCategory]
                          ? 'border-red-400 focus:ring-red-500'
                          : 'border-indigo-300 focus:ring-indigo-500'
                          }`}
                        value={formData['Indirect Expenses Increment'][incrementKey]}
                        onChange={(e) => handleFieldChange('Indirect Expenses Increment', incrementKey, e.target.value)}
                        placeholder="Enter %"
                      />
                    </div>
                    {expenseValidationErrors[activeCategory] && (
                      <p className="text-xs text-red-600 mt-1">{expenseValidationErrors[activeCategory]}</p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        );
      }

      case 'prepared_by': return renderPreparedBy();
      default: return null;
    }
  };

  return (
    <div style={{ fontFamily: 'Inter, sans-serif' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap');
        
        h1, h2, h3, h4, h5, h6 {
          font-family: 'Manrope', sans-serif;
        }
        
        body, input, select, textarea, button {
          font-family: 'Inter', sans-serif;
        }

        .custom-scrollbar::-webkit-scrollbar {
          width: 6px;
          height: 6px;
        }
        
        .custom-scrollbar::-webkit-scrollbar-track {
          background: #f1f1f1;
          border-radius: 10px;
        }
        
        .custom-scrollbar::-webkit-scrollbar-thumb {
          background: #1f2937;
          border-radius: 10px;
        }
        
        .custom-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #111827;
        }
      `}</style>

      <div className="bg-white rounded-xl shadow-soft p-6 max-w-7xl mx-auto">
        <div className="mb-6">
          <h1 style={{ fontFamily: 'Manrope, sans-serif' }} className="text-2xl font-bold text-gray-900 mb-2">
            Term Loan Form
          </h1>
          <p className="text-gray-600 text-sm">Manufacturing & Service Sector (With Stock)</p>
        </div>

        <div className="mb-4 flex justify-end">
          <button
            className="px-4 py-2 border-2 border-gray-800 text-gray-800 rounded-lg hover:bg-gray-800 hover:text-white transition-all duration-300 text-xs font-medium"
            onClick={fillTestData}
            type="button"
          >
            Fill Test Data
          </button>
        </div>

        <div className="mb-6">
          <div className="flex justify-between items-center mb-2">
            <span style={{ fontFamily: 'Manrope, sans-serif' }} className="text-xs font-semibold text-gray-700">
              Step {currentStep + 1} of {sections.length}
            </span>
            <span className="text-xs font-medium text-gray-600">
              {Math.round(((currentStep + 1) / sections.length) * 100)}% Complete
            </span>
          </div>
          <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
            <div
              className="bg-gray-900 h-2 rounded-full transition-all duration-500 ease-out"
              style={{ width: `${((currentStep + 1) / sections.length) * 100}%` }}
            />
          </div>
        </div>

        <div className="mb-6 overflow-x-auto custom-scrollbar pb-2">
          <div className="flex gap-2 min-w-max">
            {sections.map((section, index) => {
              const IconComponent = section.icon;
              return (
                <button
                  key={section.key}
                  type="button"
                  className={`px-3 py-2 rounded-lg text-xs font-medium transition-all duration-300 whitespace-nowrap flex items-center gap-1.5 ${index === currentStep
                    ? 'bg-white-900 text-black border border-gray-900'
                    : index < currentStep
                      ? 'bg-gray-100 text-gray-700 border border-gray-300'
                      : 'bg-white text-gray-500 border border-gray-200 cursor-not-allowed'
                    }`}
                  onClick={() => index <= currentStep && setCurrentStep(index)}
                  disabled={index > currentStep}
                >
                  <IconComponent className="w-4 h-4" />
                  <span className="hidden sm:inline">{section.title}</span>
                  {index < currentStep && <CheckCircleIcon className="w-3.5 h-3.5 text-green-600" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="mb-6">
          <div className="flex items-center gap-2 mb-4 pb-3 border-b border-gray-200">
            {React.createElement(sections[currentStep].icon, { className: "w-6 h-6 text-gray-900" })}
            <h2 style={{ fontFamily: 'Manrope, sans-serif' }} className="text-xl font-bold text-gray-900">
              {sections[currentStep].title}
            </h2>
          </div>

          <div className="bg-ghostwhite rounded-lg p-4" style={{ backgroundColor: '#F8F8FF' }}>
            {renderCurrentStep()}
          </div>
        </div>

        <div className="flex justify-between items-center gap-4 pt-6 border-t border-gray-200">
          <button
            type="button"
            className="px-5 py-2 border-2 border-gray-800 text-gray-800 rounded-lg hover:bg-gray-800 hover:text-white transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:border-gray-300 disabled:text-gray-400 disabled:hover:bg-transparent font-medium text-sm flex items-center gap-1"
            onClick={handlePrevious}
            disabled={currentStep === 0}
          >
            <ChevronLeftIcon className="w-4 h-4" />
            Previous
          </button>

          <div className="flex gap-3">
            {onSaveDraft ? (
              <button
                type="button"
                onClick={() => onSaveDraft(getDraftSnapshot())}
                disabled={savingDraft}
                className="px-4 py-2 border border-gray-300 rounded-lg text-gray-700 hover:bg-gray-50 transition-colors text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {savingDraft ? 'Saving…' : 'Save & draft'}
              </button>
            ) : (
              <SaveDraftButton
                templateId={templateId}
                currentStep={`/stage1?templateId=${templateId}`}
                currentFormData={formData}
              />
            )}
            {currentStep === sections.length - 1 ? (
              <button
                type="button"
                className="px-6 py-2 bg-gray-900 text-white rounded-lg hover:bg-gray-800 transition-all duration-300 font-semibold text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1.5"
                onClick={handleSubmit}
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <>
                    <svg className="animate-spin h-4 w-4 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 3 8l3-2.709z"></path>
                    </svg>
                    {isEditMode ? 'Updating...' : 'Submitting...'}
                  </>
                ) : (
                  <>
                    <CheckCircleIcon className="w-4 h-4" />
                    {isEditMode ? 'Save & Update' : 'Submit Application'}
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                className="px-5 py-2 bg-[#9333EA] text-white rounded-lg hover:bg-gray-800 transition-all duration-300 disabled:opacity-40 disabled:cursor-not-allowed disabled:bg-gray-300 font-medium text-sm flex items-center gap-1"
                onClick={handleNext}
                disabled={sections[currentStep].key !== 'general' && sections[currentStep].key !== 'term' && !canProceed}
              >
                Next
                <ChevronRightIcon className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {!canProceed && currentStep < sections.length - 1 && (
          <div className="mt-3 text-xs text-red-600 text-center">
            Please fill all required fields to proceed
          </div>
        )}
      </div>
    </div>
  );
};

const EXPENSE_INCREMENT_MAP = {
  'Employee Related Expenses': 'h64',
  'Administrative & Office Expenses': 'h65',
  'Selling and Distribution Expenses': 'h66',
  'General Overheads': 'h67',
  'Miscellaneous Expenses': 'h68'
};

const EXPENSE_INCREMENT_REVERSE_MAP = Object.entries(EXPENSE_INCREMENT_MAP).reduce((acc, [category, field]) => {
  if (field) {
    acc[field] = category;
  }
  return acc;
}, {});

export default FRTermLoanWithStockForm;
