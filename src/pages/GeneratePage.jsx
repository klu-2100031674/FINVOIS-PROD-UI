/**
 * Generate Page
 * Form submission and Excel generation
 */

import { useEffect, useState, useRef, useCallback, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useDispatch, useSelector, useStore } from 'react-redux';
import { useAuth } from '../hooks';
import { fetchTemplateById, selectSelectedTemplate } from '../store/slices/templateSlice';
import {
  applyFormData,
  selectGeneratedExcel,
  clearGeneratedExcel,
  setFormData,
  setRelatedDocuments,
  clearFormData,
  clearRelatedDocuments,
  selectFormData,
  selectRelatedDocuments,
} from '../store/slices/reportSlice';
import { fetchDraftByIdV2 } from '../store/slices/draftSlice';
import { Button, Card, Loading, PaymentModal, AnalysisSheetsModal, ReportGenerationModal } from '../components/common';
import FRCC1Form from '../components/forms/FRCC1Form';
import GoldLoanForm from '../components/forms/GoldLoanForm';
import FRCC2Form from '../components/forms/FRCC2Form';
import FRCC3Form from '../components/forms/FRCC3Form';
import FRCC4Form from '../components/forms/FRCC4Form';
import FRCC5Form from '../components/forms/FRCC5Form';
import FRCC6Form from '../components/forms/FRCC6Form';
import FRCC7Form from '../components/forms/FRCC7Form';
import FRTermLoanForm from '../components/forms/FRTermLoanForm';
import FRTermLoanWithStockForm from '../components/forms/FRTermLoanWithStockForm';
import FRStockForm from '../components/forms/FRStockForm';
import FRTermLoanCCForm from '../components/forms/FRTermLoanCCForm';
import FRTermLoanEVVehicleForm from '../components/forms/FRTermLoanEVVehicleForm';
import FRTermLoanOtherThanEVVehicleForm from '../components/forms/FRTermLoanOtherThanEVVehicleForm';
import FRTermLoanJCBVehicleForm from '../components/forms/FRTermLoanJCBVehicleForm';
import FRTermLoanTractorVehicleForm from '../components/forms/FRTermLoanTractorVehicleForm';
import FRTermLoanTipperVehicleForm from '../components/forms/FRTermLoanTipperVehicleForm';
import FRTermLoanDroneVehicleForm from '../components/forms/FRTermLoanDroneVehicleForm';
import ManufacturingSectionSelector from '../components/forms/ManufacturingSectionSelector';
import TradingSectionSelector from '../components/forms/TradingSectionSelector';
import ServiceWithStockSectionSelector from '../components/forms/ServiceWithStockSectionSelector';
import ServiceWithoutStockSectionSelector from '../components/forms/ServiceWithoutStockSectionSelector';
import OptionalFillerMessage from '../components/forms/OptionalFillerMessage';
import { companyAPI, reportAPI } from '../api/endpoints';
import { downloadFile, formatApiErrorMessage } from '../utils';
import toast from 'react-hot-toast';
import { ArrowLeftIcon, ChartBarIcon, ClipboardDocumentListIcon } from '@heroicons/react/24/outline';
import { ShieldCheck } from 'lucide-react';
import NotificationBell from '../components/common/NotificationBell';
import finvoisLogo from '../assets/finvois.png';
import { normalizeUserRole, effectiveUserRole } from '../utils/normalizeUserRole';
import { hasTableAccess } from '../utils/tableAccess';
import { resolveReportTitle } from '../utils/reportTitle';
import { deductAICredits } from '../store/slices/walletSlice';
import { dashboardHomePath, myReportsPathForRole } from '../utils/routePaths';
import {
  hasStage2DraftData,
  stripStage2FromDraft,
  buildSectionSelectorInitialData,
  mergeStage1AndStage2,
  mergeStage1Preserving,
  extractStage2FromDraft,
} from '../utils/draftPayload';
import { editableDraftForm, searchWithDraftId } from '../utils/draftLifecycle';
import { useGeneratePageDraft } from '../hooks/useGeneratePageDraft';
import { isTermLoanTemplateId, resolveTemplateSector } from '../utils/templateSectorConfig';
import { fetchMsmeDprLeadById } from '../api/msmeDprLeadsAPI';
import { fetchMepmaDprLeadById } from '../api/mepmaDprLeadsAPI';
import { fetchDprRequestLeadById } from '../api/dprRequestLeadsAPI';
import { mapMsmeLeadToReportInitialData } from '../utils/msmeDprToReportMapper';
import {
  MSME_DPR_CUSTOM_ROUTE,
  mapSubmittedDataToMsmeLead,
} from '../constants/msmeDprSubmittedData';
import {
  DPR_REQUEST_CUSTOM_ROUTE,
  mapSubmittedDataToDprRequestLead,
} from '../constants/dprRequestSubmittedData';
import {
  MEPMA_DPR_CUSTOM_ROUTE,
  mapSubmittedDataToMepmaLead,
} from '../constants/mepmaDprSubmittedData';
import apiClient, { apiErrorMessage, isRequestTimeout, REPORT_STILL_RUNNING_MESSAGE } from '../api/apiClient';

const AI_TERM_LOAN_TEMPLATES = [
  'TERM_LOAN_SERVICE_WITHOUT_STOCK',
  'TERM_LOAN_MANUFACTURING_SERVICE_WITH_STOCK',
  'STOCK_FORM',
  'TERM_LOAN_CC',
  'TERM_LOAN_EV_VEHICLE',
  'TERM_LOAN_OTHER_THAN_EV_VEHICLE',
  'TERM_LOAN_JCB_VEHICLE',
  'TERM_LOAN_TRACTOR_VEHICLE',
  'TERM_LOAN_TIPPER_VEHICLE',
  'TERM_LOAN_DRONE_VEHICLE',
];

/** Full-width shell for /generate — top bar only, no client sidebar */
function GenerateStandaloneLayout({ children, withFonts = false }) {
  const navigate = useNavigate();
  const { user } = useAuth();

  const normalizedRole = effectiveUserRole(user);
  const resolvedDashboardPath = dashboardHomePath(user);

  const handleMyReports = () => {
    navigate(myReportsPathForRole(user));
  };

  return (
    <div className="min-h-screen w-full font-['Inter']" style={{ backgroundColor: '#F8F8FF' }}>
      {withFonts && (
        <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&family=Inter:wght@300;400;500;600;700&display=swap');
        h1, h2, h3, h4, h5, h6 { font-family: 'Manrope', sans-serif; }
        body, input, select, textarea, button { font-family: 'Inter', sans-serif; }
      `}</style>
      )}
      <header className="bg-white shadow-sm border-b border-gray-200 sticky top-0 z-50">
        <div className="px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center min-w-0 gap-3 sm:gap-4">
              <Link to={resolvedDashboardPath} className="flex items-center gap-2 text-gray-900 min-w-0">
                <img src={finvoisLogo} alt="Finvois" className="h-9 w-auto flex-shrink-0" />
              </Link>
              <Link
                to="/drafts"
                className="hidden sm:inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50"
              >
                <ClipboardDocumentListIcon className="w-4 h-4 mr-2" aria-hidden />
                Drafts
              </Link>
              <button
                type="button"
                onClick={handleMyReports}
                className="hidden sm:inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50"
              >
                <ChartBarIcon className="w-4 h-4 mr-2" />
                My Reports
              </button>
            </div>
            <div className="flex items-center space-x-2 sm:space-x-4 flex-shrink-0">
              <NotificationBell />
              {normalizedRole === 'admin' && (
                <button
                  type="button"
                  onClick={() => navigate('/admin/dashboard')}
                  className="hidden sm:inline-flex items-center px-3 py-2 border border-gray-300 text-sm font-medium rounded-lg text-gray-700 bg-white hover:bg-gray-50"
                >
                  <ShieldCheck className="w-4 h-4 mr-2" />
                  Admin
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-x-hidden min-w-0 p-6">
        <div className="max-w-7xl mx-auto">{children}</div>
      </main>
    </div>
  );
}

// Excel-only templates — skip AI section selector; call apply-form directly
const NON_AI_TEMPLATES = [
  'frcc1', 'Format CC1',
  'GOLD_LOAN',
  'frcc2', 'Format CC2',
  'frcc3', 'Format CC3',
  'frcc4', 'Format CC4',
  'frcc5', 'Format CC5',
  'frcc6', 'Format CC6',
  'frcc7', 'Format CC7',
];

const GeneratePage = () => {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const dispatch = useDispatch();
  const store = useStore();
  const { user } = useAuth();
  console.log('🎯 GeneratePage - user info:', user);

  const templateId = searchParams.get('templateId');
  const { presetSector } = resolveTemplateSector(templateId, {
    urlPresetSector: searchParams.get('presetSector'),
    urlLockSector: searchParams.get('lockSector'),
  });
  // Sector is auto-selected from the template, but always editable.
  const lockSector = false;
  // Resume-from-draft: Drafts page navigates here with ?draftId=... so we can
  // hydrate the form from the saved snapshot. When absent we start fresh.
  const draftId = searchParams.get('draftId');
  /** From dashboard "start this template" — always INSERT first save, never update an old draft */
  const forceNewDraft =
    searchParams.get('newDraft') === '1' || searchParams.get('newDraft') === 'true';
  // Unique per "start a new report" click. Same template for the next client gets a new id.
  const reportSession = searchParams.get('reportSession') || '';
  const visitKey = draftId
    ? `draft:${draftId}`
    : `new:${reportSession || 'legacy'}:${templateId || ''}`;
  const wizardSession = reportSession || (draftId ? `draft:${draftId}` : '');
  const assistedUserId = searchParams.get('assistedUserId') || '';
  const reportHelpId = searchParams.get('reportHelpId') || '';
  const deptRequestId = searchParams.get('requestId') || '';
  const msmeLeadId = searchParams.get('msmeLeadId') || '';
  const mepmaLeadId = searchParams.get('mepmaLeadId') || '';
  const dprRequestLeadId = searchParams.get('dprRequestLeadId') || '';
  const paidReportIdFromUrl = searchParams.get('paidReportId') || '';
  const isAssistedGeneration = Boolean(assistedUserId && reportHelpId);
  const template = useSelector(selectSelectedTemplate);
  const generatedExcel = useSelector(selectGeneratedExcel);
  const reduxFormData = useSelector(selectFormData);
  const relatedDocuments = useSelector(selectRelatedDocuments);
  const generateInitKey = useRef('');
  const [appliedVisitKey, setAppliedVisitKey] = useState(visitKey);

  const [isProcessing, setIsProcessing] = useState(false);
  const [showSectionSelector, setShowSectionSelector] = useState(false);
  const [msmeAutoFilledLabels, setMsmeAutoFilledLabels] = useState([]);
  const [showAutoFillBanner, setShowAutoFillBanner] = useState(false);
  const [msmePrefillComplete, setMsmePrefillComplete] = useState(!msmeLeadId && !mepmaLeadId && !dprRequestLeadId && !deptRequestId);
  const [sectionSelectorMounted, setSectionSelectorMounted] = useState(false);
  const [tempFormData, setTempFormData] = useState(null);
  // One-time hydration for the form. Live edits stay in tempFormData / Redux and
  // must not be passed back as initialData, or the form reset effect loops until React unmounts (blank page).
  const [formSeed, setFormSeed] = useState(null);
  const [tempSubmittedData, setTempSubmittedData] = useState(null);
  const [draftCheckComplete, setDraftCheckComplete] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [showAnalysisModal, setShowAnalysisModal] = useState(false);
  const [analysisData, setAnalysisData] = useState(null);
  const [reportTitle, setReportTitle] = useState('');
  const [initialSheetSelections, setInitialSheetSelections] = useState(null);
  const [isGeneratingFullReport, setIsGeneratingFullReport] = useState(false);
  const hasMounted = useRef(false);
  const generationRequestedRef = useRef(false);
  const paidResumeStartedRef = useRef(false);
  const brandingRef = useRef(null); // cache resolved company branding
  const profileSnapshotGetterRef = useRef(null);

  const handleBackFromProfile = () => {
    const snapshot = profileSnapshotGetterRef.current?.();
    if (snapshot) {
      syncStage2(snapshot);
    }
    setShowSectionSelector(false);
  };

  const normalizeKey = (t) => {
    if (!t) return '';
    const str = String(t).trim();
    const lower = str.toLowerCase();
    if (['cc1', 'frcc1', 'format cc1', 'frcc1form'].includes(lower)) return 'frcc1';
    if (['cc2', 'frcc2', 'format cc2', 'frcc2form'].includes(lower)) return 'frcc2';
    if (['cc3', 'frcc3', 'format cc3', 'frcc3form'].includes(lower)) return 'frcc3';
    if (['cc4', 'frcc4', 'format cc4', 'frcc4form'].includes(lower)) return 'frcc4';
    if (['cc5', 'frcc5', 'format cc5', 'frcc5form'].includes(lower)) return 'frcc5';
    if (['cc6', 'frcc6', 'format cc6', 'frcc6form'].includes(lower)) return 'frcc6';
    if (['cc7', 'frcc7', 'format cc7', 'frcc7form'].includes(lower)) return 'frcc7';
    return str.toUpperCase();
  };
  const activeTemplateKey = normalizeKey(templateId);

  const isAiTermLoanTemplate = AI_TERM_LOAN_TEMPLATES.includes(templateId) || AI_TERM_LOAN_TEMPLATES.includes(activeTemplateKey);

  const persistedDraftIdRef = useRef(draftId || '');
  const onDraftPersisted = useCallback((id) => {
    persistedDraftIdRef.current = id || '';
    const next = searchWithDraftId(window.location.search, id);
    const current = window.location.search.replace(/^\?/, '');
    if (next === current) return;
    window.history.replaceState(window.history.state, '', `${window.location.pathname}?${next}`);
  }, []);

  const {
    savingDraft,
    stage2Draft,
    hydrateFromLoadedDraft,
    syncStage2,
    mergeStage1IntoTemp,
    saveDraft,
  } = useGeneratePageDraft({
    templateId,
    draftIdFromUrl: draftId,
    forceNewDraft,
    visitKey,
    setTempFormData,
    dispatchSetFormData: (data) => dispatch(setFormData(data)),
    onDraftPersisted,
  });

  // Drop the previous client's fields before paint when the visit changes.
  // A draft id is a different visit and is filled from the server, not left blank.
  if (appliedVisitKey !== visitKey) {
    setAppliedVisitKey(visitKey);
    setTempFormData(null);
    setFormSeed(null);
    setTempSubmittedData(null);
    setShowSectionSelector(false);
    setSectionSelectorMounted(false);
    setMsmeAutoFilledLabels([]);
    setShowAutoFillBanner(false);
    setAnalysisData(null);
    setReportTitle('');
    setInitialSheetSelections(null);
    setShowPaymentModal(false);
    setShowAnalysisModal(false);
    setIsProcessing(false);
    setDraftCheckComplete(!draftId);
  }

  const handleSaveDraftFromForm = (stage1Payload) => {
    saveDraft({ stage1Payload, activeStep: 'form' });
  };

  const handleSaveDraftFromProfile = (stage2Snapshot) => {
    saveDraft({
      stage1Payload: stripStage2FromDraft(tempFormData) || {},
      stage2Override: stage2Snapshot,
      activeStep: 'section_selector',
    });
  };

  const normalizeCompanyId = (companyId) => {
    if (!companyId) return '';
    if (typeof companyId === 'string') return companyId;
    return companyId?._id || companyId?.id || '';
  };

  const normalizeLogoToggle = (value, fallback = true) => {
    if (value === undefined || value === null) return fallback;
    if (value === false || value === 'false' || value === 0 || value === '0') return false;
    if (value === true || value === 'true' || value === 1 || value === '1') return true;
    return fallback;
  };

  const resolveBranding = async () => {
    // Prefer user object if already hydrated with branding fields
    const userAp = user?.apLogoDisplayUrl || user?.apLogoUrl || '';
    const userCompany = user?.companyLogoDisplayUrl || user?.companyLogoUrl || '';
    const userShowTopLeft = normalizeLogoToggle(user?.showTopLeftLogosInTermLoanCc, true);

    const cached = brandingRef.current;
    if (cached?.apLogoUrl && cached?.companyLogoUrl) {
      return cached;
    }

    // If both logos already exist on the user blob, use them without calling company API.
    if (userAp && userCompany) {
      const branding = {
        apLogoUrl: userAp,
        companyLogoUrl: userCompany,
        showTopLeftLogosInTermLoanCc: userShowTopLeft,
      };
      brandingRef.current = branding;
      return branding;
    }

    // Fallback: fetch company branding by companyId
    const companyIdValue = normalizeCompanyId(user?.companyId);
    if (!companyIdValue) {
      return {
        apLogoUrl: userAp,
        companyLogoUrl: userCompany,
        showTopLeftLogosInTermLoanCc: userShowTopLeft,
      };
    }
    try {
      const response = await companyAPI.getCompanyById(companyIdValue);
      const company = response?.data || response || {};
      const apLogoUrl = company.apLogoDisplayUrl || company.apLogoUrl || userAp || '';
      const companyLogoUrl = company.companyLogoDisplayUrl || company.companyLogoUrl || userCompany || '';
      const showTopLeftLogosInTermLoanCc = normalizeLogoToggle(
        company.showTopLeftLogosInTermLoanCc,
        userShowTopLeft
      );
      const branding = { apLogoUrl, companyLogoUrl, showTopLeftLogosInTermLoanCc };
      if (apLogoUrl && companyLogoUrl) {
        brandingRef.current = branding;
      }
      return branding;
    } catch (_) {
      return {
        apLogoUrl: userAp,
        companyLogoUrl: userCompany,
        showTopLeftLogosInTermLoanCc: userShowTopLeft,
      };
    }
  };

  const withTemplateLogos = async (payload) => {
    const incoming = payload && typeof payload === 'object' ? payload : {};
    const incomingShowTopLeft = normalizeLogoToggle(
      incoming.showTopLeftLogosInTermLoanCc,
      undefined
    );
    const resolvedBranding = await resolveBranding();
    const shouldShowTopLeft =
      incomingShowTopLeft === undefined
        ? normalizeLogoToggle(resolvedBranding.showTopLeftLogosInTermLoanCc, true)
        : incomingShowTopLeft;

    if (!shouldShowTopLeft) {
      return {
        ...incoming,
        showTopLeftLogosInTermLoanCc: false,
      };
    }

    const alreadyHasBoth =
      (incoming.apLogoUrl || incoming.apLogoDisplayUrl || incoming.logo1) &&
      (incoming.companyLogoUrl || incoming.companyLogoDisplayUrl || incoming.logo2);
    if (alreadyHasBoth) {
      return {
        ...incoming,
        showTopLeftLogosInTermLoanCc: true,
      };
    }

    const apLogoUrl =
      incoming.apLogoDisplayUrl || incoming.apLogoUrl || incoming.logo1 || resolvedBranding.apLogoUrl || '';
    const companyLogoUrl =
      incoming.companyLogoDisplayUrl ||
      incoming.companyLogoUrl ||
      incoming.logo2 ||
      resolvedBranding.companyLogoUrl ||
      '';
    // Provide multiple aliases to match backend template expectations.
    return {
      ...incoming,
      showTopLeftLogosInTermLoanCc: true,
      apLogoUrl: incoming.apLogoUrl || apLogoUrl,
      apLogoDisplayUrl: incoming.apLogoDisplayUrl || apLogoUrl,
      companyLogoUrl: incoming.companyLogoUrl || companyLogoUrl,
      companyLogoDisplayUrl: incoming.companyLogoDisplayUrl || companyLogoUrl,
      logo1: incoming.logo1 || apLogoUrl,
      logo2: incoming.logo2 || companyLogoUrl,
    };
  };

  // Do not copy Redux form data back into the form on every change.
  // The form writes to Redux via onFormDataChange; echoing that into initialData
  // retriggers each template's reset effect and overflows React updates.

  // Draft saving is EXPLICIT only (see SaveDraftButton). We intentionally do
  // NOT auto-save here: the previous debounced auto-save raced with the
  // "Generate" button and could rewrite the URL mid-pipeline. Explicit saves
  // never mutate the URL, so the generation flow is unaffected.

  useEffect(() => {
    if (!templateId) {
      setDraftCheckComplete(true);
      return;
    }

    const initKey = `${templateId}|${draftId || ''}|${reportSession}`;
    const isNewVisit = generateInitKey.current !== initKey;
    if (!isNewVisit) return;

    generateInitKey.current = initKey;

    const cached = store.getState().template.selectedTemplate;
    const cachedId =
      cached?.templateId || cached?.id || cached?._id || cached?.slug || null;
    if (String(cachedId || '') !== String(templateId)) {
      dispatch(fetchTemplateById(templateId));
    }

    dispatch(clearGeneratedExcel());
    dispatch(clearRelatedDocuments());
    dispatch(clearFormData());
    generationRequestedRef.current = false;
    paidResumeStartedRef.current = false;
    hasMounted.current = true;

    if (!draftId) {
      setTempFormData(null);
      setFormSeed(null);
      setTempSubmittedData(null);
      setShowSectionSelector(false);
      setSectionSelectorMounted(false);
      setDraftCheckComplete(true);
      return;
    }

    setDraftCheckComplete(false);
    dispatch(fetchDraftByIdV2(draftId))
      .unwrap()
      .then((draft) => {
        const draftObj = draft?.data || draft;
        const data = draftObj?.formData || draftObj?.form_data;
        if (data && typeof data === 'object') {
          setTempFormData(data);
          setFormSeed(data);
          dispatch(setFormData(data));
          hydrateFromLoadedDraft(data);
          // Always resume on Stage 1 form; pre-mount profile selector if stage2 exists
          const savedStep = draftObj?.currentStep || draft?.currentStep;
          if (savedStep === 'section_selector') {
            setShowSectionSelector(true);
            setSectionSelectorMounted(true);
          } else {
            setShowSectionSelector(false);
            if (hasStage2DraftData(data, savedStep)) {
              setSectionSelectorMounted(true);
            }
          }
        }
      })
      .catch((err) => {
        console.log('Failed to load draft by id', err);
        toast.error('Failed to load draft. Please try again.');
      })
      .finally(() => setDraftCheckComplete(true));
  }, [templateId, draftId, reportSession, dispatch, store]);

  // MSME / MEPMA auto-fill from a lead id or from a department request (Open Requests).
  // Runs only after the draft check completes and only when no draft is being resumed.
  useEffect(() => {
    if (!draftCheckComplete || draftId) return;
    if (!msmeLeadId && !mepmaLeadId && !dprRequestLeadId && !deptRequestId) return;
    let cancelled = false;

    const applyLead = (lead) => {
      if (cancelled || !lead) return;
      const result = mapMsmeLeadToReportInitialData(lead, templateId);
      if (!result) return;
      const { initialData, autoFilledLabels } = result;
      setTempFormData(initialData);
      setFormSeed(initialData);
      dispatch(setFormData(initialData));
      if (autoFilledLabels.length > 0) {
        setMsmeAutoFilledLabels(autoFilledLabels);
        setShowAutoFillBanner(true);
      }
    };

    const enrichLeadAssets = async (lead, leadsPath) => {
      let next = lead;
      if (!Array.isArray(next.dprAssets) || next.dprAssets.length === 0) {
        try {
          const listRes = await apiClient.get(leadsPath, {
            params: { departmentRequestId: deptRequestId, limit: 1 },
          });
          const rows = listRes.data?.submissions || [];
          const fromLead = rows[0];
          if (fromLead) {
            next = {
              ...next,
              ...fromLead,
              dprAssets: Array.isArray(fromLead.dprAssets) ? fromLead.dprAssets : next.dprAssets,
              hasOtherDprInfo: Boolean(fromLead.hasOtherDprInfo || next.hasOtherDprInfo),
            };
          }
        } catch (fallbackErr) {
          console.warn('[GeneratePage] dprAssets fallback query failed:', fallbackErr?.message);
        }
      }
      return next;
    };

    const load = async () => {
      try {
        if (msmeLeadId) {
          const res = await fetchMsmeDprLeadById(msmeLeadId);
          const lead = res?.data || res;
          applyLead(lead);
          const linkedRequestId =
            lead?.departmentRequestId ||
            lead?.departmentRequest?._id ||
            lead?.departmentRequest?.id ||
            null;
          if (linkedRequestId) {
            try {
              await apiClient.post(`/govt-forms/requests/${linkedRequestId}/generation-started`);
            } catch {
              // Best-effort: status lock should not block form open.
            }
          }
          return;
        }

        if (mepmaLeadId) {
          const res = await fetchMepmaDprLeadById(mepmaLeadId);
          const lead = res?.data || res;
          applyLead(lead);
          const linkedRequestId =
            lead?.departmentRequestId ||
            lead?.departmentRequest?._id ||
            lead?.departmentRequest?.id ||
            null;
          if (linkedRequestId) {
            try {
              await apiClient.post(`/govt-forms/requests/${linkedRequestId}/generation-started`);
            } catch {
              // Best-effort
            }
          }
          return;
        }

        if (dprRequestLeadId) {
          const res = await fetchDprRequestLeadById(dprRequestLeadId);
          const lead = res?.data || res;
          applyLead(lead);
          const linkedRequestId =
            lead?.departmentRequestId ||
            lead?.departmentRequest?._id ||
            lead?.departmentRequest?.id ||
            null;
          if (linkedRequestId) {
            try {
              await apiClient.post(`/govt-forms/requests/${linkedRequestId}/generation-started`);
            } catch {
              // Best-effort
            }
          }
          return;
        }

        if (deptRequestId) {
          try {
            await apiClient.post(`/govt-forms/requests/${deptRequestId}/generation-started`);
          } catch {
            // Best-effort
          }
        }

        const res = await apiClient.get(`/govt-forms/requests/${deptRequestId}`);
        const request = res.data?.data || res.data;
        const customRoute = String(request?.formId?.customRoute || '').toLowerCase();
        if (customRoute === MSME_DPR_CUSTOM_ROUTE) {
          let lead = mapSubmittedDataToMsmeLead(request.submittedData || {});
          lead = await enrichLeadAssets(lead, '/msme-dpr-leads');
          applyLead(lead);
          return;
        }
        if (customRoute === MEPMA_DPR_CUSTOM_ROUTE) {
          let lead = mapSubmittedDataToMepmaLead(request.submittedData || {});
          lead = await enrichLeadAssets(lead, '/mepma-dpr-leads');
          applyLead(lead);
          return;
        }
        if (customRoute === DPR_REQUEST_CUSTOM_ROUTE) {
          let lead = mapSubmittedDataToDprRequestLead(request.submittedData || {});
          lead = await enrichLeadAssets(lead, '/dpr-request-leads');
          applyLead(lead);
        }
      } catch {
        // Non-fatal: form stays blank if the lead/request cannot be fetched.
      } finally {
        if (!cancelled) setMsmePrefillComplete(true);
      }
    };

    load();
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [msmeLeadId, mepmaLeadId, dprRequestLeadId, deptRequestId, draftCheckComplete, draftId, templateId, reportSession]);

  useEffect(() => {
    if (!generationRequestedRef.current || !hasMounted.current) return;
    if (!generatedExcel?.success || !generatedExcel?.data) return;

    const htmlContent = generatedExcel.data.htmlContent;
    if (htmlContent) {
      setTimeout(() => {
        toast.success('Excel generated successfully!');
        const stageParams = new URLSearchParams({ templateId });
        if (searchParams.get('admin') === 'true') stageParams.set('admin', 'true');
        if (assistedUserId) stageParams.set('assistedUserId', assistedUserId);
        if (reportHelpId) stageParams.set('reportHelpId', reportHelpId);
        if (deptRequestId) stageParams.set('requestId', deptRequestId);
        if (msmeLeadId) stageParams.set('msmeLeadId', msmeLeadId);
        if (mepmaLeadId) stageParams.set('mepmaLeadId', mepmaLeadId);
        if (dprRequestLeadId) stageParams.set('dprRequestLeadId', dprRequestLeadId);
        if (reportSession) stageParams.set('reportSession', reportSession);
        const activeDraftId = persistedDraftIdRef.current || draftId;
        if (activeDraftId) stageParams.set('draftId', activeDraftId);
        navigate(`/stage1?${stageParams.toString()}`);
        generationRequestedRef.current = false;
        setIsProcessing(false);
      }, 100);
      return;
    }

    toast.error(
      'Report generated but preview is missing. Ensure Excel templates and the Python engine are installed on the server.'
    );
    generationRequestedRef.current = false;
    setIsProcessing(false);
  }, [generatedExcel, navigate, templateId, searchParams, assistedUserId, reportHelpId, deptRequestId, msmeLeadId, mepmaLeadId, dprRequestLeadId, reportSession, draftId]);

  // Check if admin mode (no credits required)
  const isAdminMode = searchParams.get('admin') === 'true';
  const userCanSeeTable = hasTableAccess(user);
  const [fillerMessage, setFillerMessage] = useState('');

  const startDirectPaymentFlow = useCallback((formPayload) => {
    const resolvedTitle = resolveReportTitle({
      formData: formPayload,
      reportTitle: '',
      templateId,
    });
    setReportTitle(resolvedTitle);
    const isTermLoan = isTermLoanTemplateId(templateId);
    if (isTermLoan) {
      setShowAnalysisModal(true);
    } else {
      setShowPaymentModal(true);
    }
  }, [templateId]);

  const handleAnalysisConfirm = (data) => {
    setAnalysisData(data);
    setShowAnalysisModal(false);
    const resolvedTitle = resolveReportTitle({
      formData: reduxFormData || tempSubmittedData || tempFormData,
      reportTitle,
      templateId,
    });
    setReportTitle(resolvedTitle);
    setInitialSheetSelections(data.allSelections || {});
    setShowPaymentModal(true);
  };

  const uploadRelatedDocumentsForReport = useCallback(async (targetReportId) => {
    if (!targetReportId || !relatedDocuments || relatedDocuments.length === 0) {
      return true;
    }

    const uploadFormData = new FormData();
    let filesAttached = false;

    relatedDocuments.forEach((doc) => {
      if (doc?.file) {
        uploadFormData.append('files', doc.file);
        uploadFormData.append('titles', doc.title || doc.file.name);
        filesAttached = true;
      }
    });

    if (!filesAttached) {
      return true;
    }

    try {
      await reportAPI.uploadRelatedDocuments(targetReportId, uploadFormData);
      dispatch(clearRelatedDocuments());
      return true;
    } catch (error) {
      console.error('Error uploading related documents:', error);
      toast.error('Failed to upload related documents');
      return false;
    }
  }, [relatedDocuments, dispatch]);

  const generateReport = async (paidReportId = null, analysisOptions = null, sheets = null, formOverride = null) => {
    try {
      setIsGeneratingFullReport(true);
      const formPayload = formOverride || reduxFormData || tempSubmittedData || tempFormData;
      const result = await reportAPI.generateFullReport(templateId, formPayload, {
        isAdmin: isAdminMode,
        paidReportId,
        analysisOptions,
        sheets,
        reportSession: wizardSession,
        user_comment: !userCanSeeTable ? (fillerMessage.trim() || null) : null,
      });

      if (result.success) {
        toast.success('Report generated successfully!');
        navigate('/report-ready', {
          state: {
            report_id: result.data.report_id,
            validation_status: result.data.validation_status,
            message: result.data.message,
          },
        });
        if (!isAdminMode) {
          dispatch(deductAICredits());
        }
        return result?.data?.report_id;
      }
      throw new Error('Full report generation failed');
    } catch (error) {
      console.error('Error generating full report:', error);
      if (isRequestTimeout(error)) {
        toast(REPORT_STILL_RUNNING_MESSAGE, { duration: 20000 });
      } else {
        toast.error(apiErrorMessage(error, 'Failed to generate full AI report'));
      }
      return null;
    } finally {
      setIsGeneratingFullReport(false);
    }
  };

  const handlePaymentSuccess = async (paymentData) => {
    if (paymentData?.report_id) {
      const uploadOk = await uploadRelatedDocumentsForReport(paymentData.report_id);
      if (!uploadOk) {
        return;
      }
    }

    const selectedSheetNames = Array.isArray(paymentData?.selected_sheets)
      ? paymentData.selected_sheets.map((s) => s.sheet_name).filter(Boolean)
      : null;

    await generateReport(
      paymentData.report_id,
      analysisData,
      selectedSheetNames,
      paymentData.form_data || null
    );
  };

  useEffect(() => {
    if (!paidReportIdFromUrl || paidResumeStartedRef.current || !templateId) return;
    if ((msmeLeadId || mepmaLeadId || dprRequestLeadId || deptRequestId) && !msmePrefillComplete) return;

    let cancelled = false;
    (async () => {
      try {
        const res = await reportAPI.getReportById(paidReportIdFromUrl);
        const report = res?.data || res;
        if (cancelled || !report) return;
        if (report.payment?.status === 'completed') {
          paidResumeStartedRef.current = true;
        } else if (
          report.payment?.billed_to === 'customer' &&
          report.payment?.status !== 'completed'
        ) {
          paidResumeStartedRef.current = true;
        } else {
          toast.error('Payment is not completed yet.');
          return;
        }
        if (report.form_data) {
          dispatch(setFormData(report.form_data));
          setTempSubmittedData(report.form_data);
        }
        const sheets = Array.isArray(report.requested_sheets)
          ? report.requested_sheets.map((sheet_name) => ({ sheet_name }))
          : null;
        await handlePaymentSuccess({
          report_id: paidReportIdFromUrl,
          selected_sheets: sheets,
          form_data: report.form_data || null,
        });
      } catch {
        if (!cancelled) toast.error('Could not resume paid report generation');
      }
    })();

    return () => {
      cancelled = true;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paidReportIdFromUrl, templateId, msmePrefillComplete, msmeLeadId, mepmaLeadId, dprRequestLeadId, deptRequestId]);

  const handleFormSubmit = async (formData) => {
    // Stage 1: Capture Excel Form Data
    console.log('📝 [GeneratePage] Stage 1 Form Submit, saving to Redux:', formData);
    const { rawFormData: rawFromSubmit, ...submittedFormData } = formData || {};
    const hasRawFromSubmit =
      rawFromSubmit && typeof rawFromSubmit === 'object' && Object.keys(rawFromSubmit).length > 0;
    const latestRedux = store.getState().report.formData;
    const hasLatestRedux =
      latestRedux && typeof latestRedux === 'object' && Object.keys(latestRedux).length > 0;
    const rawFormData = hasRawFromSubmit
      ? rawFromSubmit
      : hasLatestRedux
        ? latestRedux
        : submittedFormData;

    // Keep raw form values for "Back to Form" and section prefill
    setTempFormData((prev) =>
      mergeStage1AndStage2(
        mergeStage1Preserving(stripStage2FromDraft(prev || {}), rawFormData),
        stage2Draft
      )
    );
    dispatch(setFormData(rawFormData));

    // Keep submitted/transformed payload for backend generation
    setTempSubmittedData(submittedFormData);

    if (NON_AI_TEMPLATES.includes(templateId)) {
      if (!userCanSeeTable) {
        try {
          const finalWithLogos = await withTemplateLogos(submittedFormData);
          dispatch(setFormData(finalWithLogos));
          startDirectPaymentFlow(finalWithLogos);
        } catch (error) {
          toast.error(formatApiErrorMessage(error, 'Failed to prepare payment.'));
        }
        return;
      }
      // Non-AI templates (CC4, CC5, CC6): skip section selector, directly generate Excel
      console.log('⚡ [GeneratePage] Non-AI template detected, skipping ReportSectionSelector');
      setIsProcessing(true);
      generationRequestedRef.current = true;
      try {
        const finalWithLogos = await withTemplateLogos(submittedFormData);
        await dispatch(applyFormData({ templateId, formData: finalWithLogos, reportSession: wizardSession })).unwrap();
      } catch (error) {
        generationRequestedRef.current = false;
        toast.error(formatApiErrorMessage(error, 'Failed to submit data for Excel generation.'));
        setIsProcessing(false);
      }
    } else {
      // AI templates: show section selector
      setSectionSelectorMounted(true);
      setShowSectionSelector(true);
      window.scrollTo(0, 0);
    }
  };

  const handleSectionSelectionSubmit = async (sectionData) => {
    // Stage 2: Combine all data and trigger generation
    const { related_documents, ...sectionDataWithoutDocs } = sectionData || {};
    const baseSubmissionData = tempSubmittedData || tempFormData || {};
    const finalFormData = {
      ...baseSubmissionData,
      ...sectionDataWithoutDocs
    };

    if (related_documents) {
      dispatch(setRelatedDocuments(related_documents));
    }

    // Save final merged data to Redux so it's available in Stage 1 / payment
    dispatch(setFormData(finalFormData));

    if (!userCanSeeTable) {
      try {
        const finalWithLogos = await withTemplateLogos(finalFormData);
        dispatch(setFormData(finalWithLogos));
        startDirectPaymentFlow(finalWithLogos);
      } catch (error) {
        toast.error(formatApiErrorMessage(error, 'Failed to prepare payment.'));
      }
      return;
    }

    setIsProcessing(true);
    generationRequestedRef.current = true;

    try {
      const finalWithLogos = await withTemplateLogos(finalFormData);
      await dispatch(applyFormData({ templateId, formData: finalWithLogos, reportSession: wizardSession })).unwrap();
    } catch (error) {
      generationRequestedRef.current = false;
      toast.error(formatApiErrorMessage(error, 'Failed to submit data for Excel generation.'));
      setIsProcessing(false);
    }
  };

  const handleFormDataChange = useCallback((rawFormData) => {
    dispatch(setFormData(rawFormData));
    if (isAiTermLoanTemplate) {
      mergeStage1IntoTemp(rawFormData);
    }
  }, [dispatch, isAiTermLoanTemplate, mergeStage1IntoTemp]);

  const stage1InitialData = useMemo(
    () => (formSeed ? editableDraftForm(stripStage2FromDraft(formSeed)) : null),
    [formSeed]
  );

  const handleBackToDashboard = () => {
    navigate(dashboardHomePath(user));
  };

  if (!templateId) {
    return (
      <GenerateStandaloneLayout>
        <div className="flex items-center justify-center min-h-[50vh]">
          <Card className="text-center max-w-md">
            <div className="text-4xl text-red-400 mb-4">⚠️</div>
            <h3 className="text-xl font-semibold text-gray-800 mb-2">
              Template Not Found
            </h3>
            <p className="text-gray-600 mb-4">
              Please select a template from the dashboard first.
            </p>
            <Button onClick={() => navigate(dashboardHomePath(user))} variant="primary">
              <ArrowLeftIcon className="w-4 h-4 inline mr-2" />
              Back to Dashboard
            </Button>
          </Card>
        </div>
      </GenerateStandaloneLayout>
    );
  }

  if (!draftCheckComplete || !msmePrefillComplete) {
    return (
      <GenerateStandaloneLayout>
        <div className="flex justify-center py-24">
          <Loading text={draftCheckComplete ? 'Loading submitted form data...' : 'Checking saved draft...'} />
        </div>
      </GenerateStandaloneLayout>
    );
  }

  return (
    <GenerateStandaloneLayout withFonts>
      {isProcessing && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <Card className="text-center max-w-sm">
            <Loading text="Processing your request..." />
            <p className="text-gray-600 mt-2 text-sm">Generating report...</p>
          </Card>
        </div>
      )}

      <div key={visitKey} className="px-0 sm:px-2 py-4">
        {/* Back Button */}
        <button
          onClick={() => showSectionSelector ? handleBackFromProfile() : handleBackToDashboard()}
          className="flex items-center gap-2 text-gray-600 hover:text-gray-900 transition-colors text-sm font-medium mb-4"
        >
          <ArrowLeftIcon className="w-4 h-4" />
          <span>{showSectionSelector ? 'Back to Form' : 'Back to Dashboard'}</span>
        </button>

        {isAiTermLoanTemplate && sectionSelectorMounted && (() => {
          const getSectorFromFormData = (formData) => {
            const stage1 = formData || {};
            const sectorVal = (
              stage1?.['General Information']?.['i14'] ||
              stage1?.['General Information']?.['I14'] ||
              stage1?.['General Information']?.['sector'] ||
              stage1?.['sector'] ||
              stage1?.['industry_type'] ||
              ''
            ).toString().trim().toLowerCase();
            return sectorVal;
          };

          const sectorStr = getSectorFromFormData(tempFormData);

          // Resolve the business category from the sector value (preferred) with
          // a fallback to the template id. Drives which category-specific
          // Stage-2 section selector is rendered.
          const resolveCategory = (sector, tplId) => {
            const s = (sector || '').toLowerCase();
            const t = (tplId || '').toUpperCase();
            if (s.includes('manufactur')) return 'manufacturing';
            if (s.includes('trading')) return 'trading';
            if (s.includes('without stock')) return 'service_without_stock';
            if (s.includes('with stock')) return 'service_with_stock';
            if (
              s.includes('commercial vehicle') ||
              s.includes('vehicle') ||
              s.includes('jcb') ||
              s.includes('tractor') ||
              s.includes('tipper') ||
              s.includes('drone') ||
              t.includes('EV_VEHICLE') ||
              t.includes('OTHER_THAN_EV_VEHICLE') ||
              t.includes('JCB_VEHICLE') ||
              t.includes('TRACTOR_VEHICLE') ||
              t.includes('TIPPER_VEHICLE') ||
              t.includes('DRONE_VEHICLE')
            ) return 'service_without_stock';
            if (t.includes('MANUFACTURING')) return 'manufacturing';
            if (t.includes('WITHOUT_STOCK')) return 'service_without_stock';
            return 'service_without_stock';
          };

          const category = resolveCategory(sectorStr, templateId);
          const CATEGORY_SELECTORS = {
            manufacturing: ManufacturingSectionSelector,
            trading: TradingSectionSelector,
            service_with_stock: ServiceWithStockSectionSelector,
            service_without_stock: ServiceWithoutStockSectionSelector,
          };
          const CategorySectionSelector = CATEGORY_SELECTORS[category];

          return (
            <div className={showSectionSelector ? '' : 'hidden'}>
              <CategorySectionSelector
                key={`${visitKey}-${category}`}
                initialData={buildSectionSelectorInitialData(tempFormData || {})}
                isVisible={showSectionSelector}
                onBack={handleBackFromProfile}
                onSubmit={handleSectionSelectionSubmit}
                onStage2Change={syncStage2}
                onSaveDraft={handleSaveDraftFromProfile}
                savingDraft={savingDraft}
                templateId={templateId}
                onRegisterSnapshotGetter={(getter) => {
                  profileSnapshotGetterRef.current = getter;
                }}
              />
              {!userCanSeeTable && (
                <OptionalFillerMessage value={fillerMessage} onChange={setFillerMessage} />
              )}
            </div>
          );
        })()}

        {!showSectionSelector && (
          <>

            {showAutoFillBanner && msmeAutoFilledLabels.length > 0 && (
              <div className="mb-4 p-4 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-900 flex items-start gap-3">
                <span className="text-amber-500 mt-0.5 shrink-0 text-base">✦</span>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-amber-800">Fields pre-filled from MSME submission</p>
                  <p className="mt-0.5 text-amber-700">
                    {msmeAutoFilledLabels.join(', ')}
                  </p>
                  <p className="mt-1 text-amber-600 text-xs">Review and edit the values below before submitting.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAutoFillBanner(false)}
                  className="text-amber-400 hover:text-amber-600 shrink-0 text-lg leading-none"
                  aria-label="Dismiss"
                >
                  ×
                </button>
              </div>
            )}

            {isAssistedGeneration && (
              <div className="mb-4 p-4 bg-purple-50 border border-purple-200 rounded-xl text-sm text-purple-900">
                <p className="font-semibold">Generating for your referred client</p>
                <p className="mt-1 text-purple-800">
                  This report will be submitted under the client&apos;s account for CA validation after you complete generation and payment.
                </p>
              </div>
            )}

            {/* Page Title */}
            <div className="mb-6">
              <h1 style={{ fontFamily: 'Manrope, sans-serif' }} className="text-3xl font-bold text-gray-900 mb-2">
                Generate Report
              </h1>
              <p className="text-gray-600 text-sm">
                Kindly provide the required details below to facilitate Report preparation
              </p>
            </div>

            {/* Template Information */}
            {/* {template && (
          <Card className="mb-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <h3 style={{ fontFamily: 'Manrope, sans-serif' }} className="font-semibold text-gray-800 mb-3 text-sm">
                  Template Details
                </h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-600">Name:</span>
                    <span className="font-medium text-gray-900">{template.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">ID:</span>
                    <span className="font-medium text-purple-600">{template.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Version:</span>
                    <span className="font-medium text-gray-900">{template.version}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-600">Author:</span>
                    <span className="font-medium text-gray-900">{template.author}</span>
                  </div>
                </div>
              </div>
              <div>
                <h3 style={{ fontFamily: 'Manrope, sans-serif' }} className="font-semibold text-gray-800 mb-3 text-sm">
                  Properties
                </h3>
                <div className="bg-gray-50 rounded-lg p-3 space-y-2 text-sm">
                  {template.properties &&
                    Object.entries(template.properties).map(([key, value]) => (
                      <div key={key} className="flex justify-between">
                        <span className="text-gray-600">{key}:</span>
                        <span className="font-medium text-gray-900">{value}</span>
                      </div>
                    ))}
                </div>
              </div>
            </div>
          </Card>
        )} */}

            {/* Template Forms */}
            {(activeTemplateKey === 'frcc1') && (
              <FRCC1Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'GOLD_LOAN') && (
              <GoldLoanForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc2') && (
              <FRCC2Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc3') && (
              <FRCC3Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc4') && (
              <FRCC4Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc5') && (
              <FRCC5Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc6') && (
              <FRCC6Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'frcc7') && (
              <FRCC7Form
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_SERVICE_WITHOUT_STOCK') && (
              <FRTermLoanForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_MANUFACTURING_SERVICE_WITH_STOCK') && (
              <FRTermLoanWithStockForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'STOCK_FORM') && (
              <FRStockForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_CC') && (
              <FRTermLoanCCForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_EV_VEHICLE') && (
              <FRTermLoanEVVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_OTHER_THAN_EV_VEHICLE') && (
              <FRTermLoanOtherThanEVVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_JCB_VEHICLE') && (
              <FRTermLoanJCBVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_TRACTOR_VEHICLE') && (
              <FRTermLoanTractorVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_TIPPER_VEHICLE') && (
              <FRTermLoanTipperVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {(activeTemplateKey === 'TERM_LOAN_DRONE_VEHICLE') && (
              <FRTermLoanDroneVehicleForm
                onSubmit={handleFormSubmit}
                templateId={templateId}
                onFormDataChange={handleFormDataChange}
                isProcessing={isProcessing}
                initialData={stage1InitialData}
                preferSavedValues={Boolean(draftId)}
                presetSector={presetSector}
                lockSector={lockSector}
                onSaveDraft={handleSaveDraftFromForm}
                savingDraft={savingDraft}
              />
            )}
            {templateId &&
              ![
                'frcc1', 'frcc2', 'frcc3', 'frcc4', 'frcc5', 'frcc6', 'frcc7',
                'GOLD_LOAN',
                'TERM_LOAN_SERVICE_WITHOUT_STOCK',
                'TERM_LOAN_MANUFACTURING_SERVICE_WITH_STOCK',
                'STOCK_FORM',
                'TERM_LOAN_CC',
                'TERM_LOAN_EV_VEHICLE',
                'TERM_LOAN_OTHER_THAN_EV_VEHICLE',
                'TERM_LOAN_JCB_VEHICLE',
                'TERM_LOAN_TRACTOR_VEHICLE',
                'TERM_LOAN_TIPPER_VEHICLE',
                'TERM_LOAN_DRONE_VEHICLE'
              ].includes(activeTemplateKey) && (
                <Card className="mb-6">
                  <div className="text-center py-12">
                    <div className="text-6xl mb-4">🚧</div>
                    <h3 style={{ fontFamily: 'Manrope, sans-serif' }} className="text-xl font-bold text-gray-800 mb-2">
                      Form Under Development
                    </h3>
                    <p className="text-gray-600 mb-1">Form for {templateId} is under development.</p>
                    <p className="text-sm text-gray-500">Please select Format CC1 through CC7.</p>
                  </div>
                </Card>
              )}
            {!userCanSeeTable && NON_AI_TEMPLATES.includes(templateId) && (
              <OptionalFillerMessage value={fillerMessage} onChange={setFillerMessage} />
            )}
            {!templateId && (
              <Card className="mb-6">
                <div className="text-center py-12">
                  <div className="text-6xl mb-4">⚠️</div>
                  <h3 style={{ fontFamily: 'Manrope, sans-serif' }} className="text-xl font-bold text-gray-800 mb-2">
                    No Template Selected
                  </h3>
                  <p className="text-gray-600 mb-4">
                    Please select a template from the dashboard first.
                  </p>
                  <Button onClick={() => navigate(dashboardHomePath(user))} variant="primary">
                    <ArrowLeftIcon className="w-4 h-4 inline mr-2" />
                    Back to Dashboard
                  </Button>
                </div>
              </Card>
            )}
          </>
        )}
      </div>

      <PaymentModal
        isOpen={showPaymentModal}
        onClose={() => setShowPaymentModal(false)}
        templateId={templateId}
        reportTitle={reportTitle}
        initialSelections={initialSheetSelections}
        onPaymentSuccess={handlePaymentSuccess}
        analysisOptions={analysisData}
        assistedUserId={assistedUserId || undefined}
        reportHelpRequestId={reportHelpId || undefined}
        requestId={deptRequestId || undefined}
      />

      <AnalysisSheetsModal
        isOpen={showAnalysisModal}
        onClose={() => setShowAnalysisModal(false)}
        templateId={templateId}
        onConfirm={handleAnalysisConfirm}
      />

      <ReportGenerationModal isOpen={isGeneratingFullReport} />
    </GenerateStandaloneLayout>
  );
};

export default GeneratePage;
