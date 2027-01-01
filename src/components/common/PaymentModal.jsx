import React, { useState, useEffect, useRef } from 'react';
import { X, CreditCard, CheckCircle2, ShieldCheck, AlertCircle, Gift, Link2, Copy, Loader2, Send, User, Share2 } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { useSelector } from 'react-redux';
import { reportAPI, pricingAPI } from '../../api/endpoints';
import apiClient, { apiErrorMessage } from '../../api/apiClient';
import { resolveReportTitle } from '../../utils/reportTitle';
import { getFormTenure } from '../../utils/formTenure';
import toast from 'react-hot-toast';
import useAuth from '../../hooks/useAuth';
import { normalizeUserRole } from '../../utils/normalizeUserRole';

const RAZORPAY_CHECKOUT_URL = 'https://checkout.razorpay.com/v1/checkout.js';
let razorpayScriptPromise;

const loadRazorpayScript = () => {
  if (typeof window === 'undefined') {
    return Promise.resolve(false);
  }

  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(true);
  }

  if (razorpayScriptPromise) {
    return razorpayScriptPromise;
  }

  razorpayScriptPromise = new Promise((resolve) => {
    const existingScript = document.querySelector(`script[src="${RAZORPAY_CHECKOUT_URL}"]`);

    const onLoad = () => {
      resolve(typeof window.Razorpay === 'function');
    };

    const onError = () => {
      resolve(false);
    };

    if (existingScript) {
      existingScript.addEventListener('load', onLoad, { once: true });
      existingScript.addEventListener('error', onError, { once: true });

      setTimeout(() => {
        resolve(typeof window.Razorpay === 'function');
      }, 0);

      return;
    }

    const script = document.createElement('script');
    script.src = RAZORPAY_CHECKOUT_URL;
    script.async = true;
    script.addEventListener('load', onLoad, { once: true });
    script.addEventListener('error', onError, { once: true });
    document.body.appendChild(script);
  }).then((loaded) => {
    if (!loaded) {
      razorpayScriptPromise = undefined;
    }
    return loaded;
  });

  return razorpayScriptPromise;
};

const PaymentModal = ({
  isOpen,
  onClose,
  templateId,
  reportTitle,
  initialSelections,
  onPaymentSuccess,
  analysisOptions,
  assistedUserId,
  reportHelpRequestId,
  requestId: requestIdProp = null,
  existingReportId = null,
  lockPayer = null,
}) => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [pricing, setPricing] = useState(null);
  const [loadingPricing, setLoadingPricing] = useState(true);
  const [pricingError, setPricingError] = useState('');
  const [selectedSheets, setSelectedSheets] = useState({});
  const [freeCreditsCount, setFreeCreditsCount] = useState(0);
  const [loadingFreeCredits, setLoadingFreeCredits] = useState(false);
  const [customerOrder, setCustomerOrder] = useState(null);
  const [paymentLinkUrl, setPaymentLinkUrl] = useState('');
  const [waitingForCustomer, setWaitingForCustomer] = useState(false);
  const [sendingRequest, setSendingRequest] = useState(false);
  const [payerChoice, setPayerChoice] = useState(null);
  const pollRef = useRef(null);
  const isBetaMode = import.meta.env.VITE_BETA_MODE === 'true';
  const savedFormData = useSelector((state) => state.report.formData);
  const userRole = normalizeUserRole(user?.role);
  // channel partners submit without paying; they pay the admin-set amount at download
  const cpPayAtDownload = userRole === 'customer_service';
  const requestId =
    requestIdProp ||
    (typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('requestId') || null
      : null);
  const isCustomerService = userRole === 'customer_service';
  const canChoosePayer = isCustomerService || ['admin', 'super_admin', 'company_admin'].includes(userRole);
  const showPayerChooser =
    canChoosePayer && Boolean(requestId) && !isBetaMode && !payerChoice && !lockPayer;
  const billToCustomer = payerChoice === 'customer';
  const billToBankManager = payerChoice === 'bank_manager';
  const effectiveFreeCredits = (billToCustomer || billToBankManager) ? 0 : freeCreditsCount;
  // Without a price nothing new can be ordered. An existing report has its own saved amount.
  const orderBlocked = Boolean(pricingError) && !existingReportId;

  const extractBankDetails = () => {
    if (!savedFormData) {
      return { bankName: null, branchName: null };
    }

    const additional = savedFormData?.additionalData || savedFormData?.formData?.additionalData;
    if (additional) {
      return {
        bankName: additional.bank_name || null,
        branchName: additional.branch_name || null
      };
    }

    const general = savedFormData?.['General Information'] || savedFormData?.formData?.['General Information'];
    return {
      bankName: general?.bank_name || null,
      branchName: general?.branch_name || null
    };
  };

  useEffect(() => {
    if (isOpen && templateId) {
      fetchPricing();
      if (billToCustomer) {
        setFreeCreditsCount(0);
        setLoadingFreeCredits(false);
      } else {
        fetchFreeCredits();
      }
      loadRazorpayScript();
    }
    if (!isOpen) {
      setWaitingForCustomer(false);
      setPaymentLinkUrl('');
      setCustomerOrder(null);
      setSendingRequest(false);
      setLoading(false);
      setPayerChoice(null);
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    }
  }, [isOpen, templateId, billToCustomer, lockPayer]);

  useEffect(() => {
    if (isOpen && lockPayer) {
      setPayerChoice(lockPayer);
    }
  }, [isOpen, lockPayer]);

  // CP: skip this modal entirely and submit for generation once sheet data is loaded
  const cpAutoSubmitted = useRef(false);
  const cpSubmitDone = useRef(false);
  useEffect(() => {
    if (!isOpen) { cpAutoSubmitted.current = false; cpSubmitDone.current = false; return; }
    if (!cpPayAtDownload || cpAutoSubmitted.current || loadingPricing || loadingFreeCredits) return;
    cpAutoSubmitted.current = true;
    if (orderBlocked) {
      toast.error(pricingError);
      onClose();
      return;
    }
    handlePayment().finally(() => {
      // on success finishPaid() already closed the modal; on error close the overlay too
      if (!cpSubmitDone.current) onClose();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, cpPayAtDownload, loadingPricing, loadingFreeCredits]);

  // Re-fetch free credits whenever the CS agent switches to the "CS pays" card
  // so the count is always fresh when they see the payment screen.
  useEffect(() => {
    if (payerChoice === 'customer_service' || payerChoice === 'admin') {
      fetchFreeCredits();
    }
  }, [payerChoice]);

  useEffect(() => {
    return () => {
      if (pollRef.current) {
        clearInterval(pollRef.current);
        pollRef.current = null;
      }
    };
  }, []);

  const fetchFreeCredits = async () => {
    try {
      setLoadingFreeCredits(true);
      const res = await apiClient.get('/users/profile');
      const count = res.data?.data?.free_reports_count ?? res.data?.free_reports_count ?? 0;
      setFreeCreditsCount(Number(count));
    } catch {
      setFreeCreditsCount(0);
    } finally {
      setLoadingFreeCredits(false);
    }
  };

  const fetchPricing = async () => {
    try {
      setLoadingPricing(true);
      setPricingError('');
      const response = await pricingAPI.getTemplatePricing(templateId, getFormTenure(templateId, savedFormData));
      const pricingData = response.data;
      setPricing(pricingData);

      const initialSelection = {};

      if (pricingData.analysis_sheets) {
        pricingData.analysis_sheets.forEach(sheet => {
          initialSelection[sheet.sheet_name] = sheet.required || Boolean(initialSelections?.[sheet.sheet_name]);
        });
      }

      if (pricingData.sheet_pricing) {
        pricingData.sheet_pricing.forEach(sheet => {
          if (initialSelections?.[sheet.sheet_name] !== undefined) {
            initialSelection[sheet.sheet_name] = initialSelections[sheet.sheet_name];
          } else if (initialSelection[sheet.sheet_name] === undefined) {
            initialSelection[sheet.sheet_name] = sheet.is_included;
          }
        });
      }

      setSelectedSheets(initialSelection);
    } catch (error) {
      console.error('Failed to fetch pricing:', error);
      setPricing(null);
      setSelectedSheets({});
      setPricingError(apiErrorMessage(error, 'The price of this report could not be loaded'));
    } finally {
      setLoadingPricing(false);
    }
  };

  const toggleSheet = (sheetName) => {
    setSelectedSheets(prev => ({ ...prev, [sheetName]: !prev[sheetName] }));
  };

  const calculateTotalPrice = () => {
    if (!pricing) return 0;
    let total = pricing.base_price || 0;

    // Add logic to sum prices based on selectedSheets (simplified for brevity, ensuring logic matches original)
    const sheetsToCheck = [...(pricing.analysis_sheets || []), ...(pricing.sheet_pricing || [])];
    const processedSheets = new Set();

    sheetsToCheck.forEach(sheet => {
      if (!processedSheets.has(sheet.sheet_name)) {
        if (selectedSheets[sheet.sheet_name] && !pricing.analysis_sheets?.find(as => as.sheet_name === sheet.sheet_name && processedSheets.has(as.sheet_name))) {
          total += sheet.price || 0;
        }
        processedSheets.add(sheet.sheet_name);
      }
    });

    // Re-implementing exact logic from original to ensure correctness
    let calcTotal = pricing.base_price || 0;
    if (pricing.analysis_sheets) {
      pricing.analysis_sheets.forEach(sheet => {
        if (selectedSheets[sheet.sheet_name]) calcTotal += sheet.price || 0;
      });
    }
    if (pricing.sheet_pricing) {
      pricing.sheet_pricing.forEach(sheet => {
        const isAnalysisSheet = pricing.analysis_sheets?.some(as => as.sheet_name === sheet.sheet_name);
        if (!isAnalysisSheet && selectedSheets[sheet.sheet_name]) calcTotal += sheet.price || 0;
      });
    }

    return calcTotal;
  };

  // ₹0 in Template Configuration: no payment and no free credit is used
  const isFreeReport = Boolean(pricing) && calculateTotalPrice() === 0;

  const buildSelectedSheetsData = () => {
    const selectedSheetsData = [];
    if (pricing?.analysis_sheets) {
      pricing.analysis_sheets.forEach((s) => {
        if (selectedSheets[s.sheet_name]) {
          selectedSheetsData.push({
            sheet_name: s.sheet_name,
            display_name: s.display_name,
            price: s.price,
          });
        }
      });
    }
    if (pricing?.sheet_pricing) {
      pricing.sheet_pricing.forEach((s) => {
        const isAnalysis = pricing.analysis_sheets?.some((as) => as.sheet_name === s.sheet_name);
        if (!isAnalysis && selectedSheets[s.sheet_name]) {
          selectedSheetsData.push({
            sheet_name: s.sheet_name,
            display_name: s.display_name,
            price: s.price,
          });
        }
      });
    }
    return selectedSheetsData;
  };

  const finishPaid = (reportId, amount, extra = {}) => {
    cpSubmitDone.current = true;
    const selectedSheetsData = extra.selected_sheets || buildSelectedSheetsData();
    onPaymentSuccess({
      report_id: reportId,
      amount,
      selected_sheets: selectedSheetsData,
      ...extra,
    });
    onClose();
  };

  const startPaymentPolling = (reportId, selectedSheetsData) => {
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      try {
        const statusRes = await reportAPI.getReportPaymentStatus(reportId);
        const status = statusRes.data || statusRes;
        if (status.payment_status === 'completed') {
          clearInterval(pollRef.current);
          pollRef.current = null;
          toast.success('Customer payment received');
          finishPaid(reportId, status.amount, { selected_sheets: selectedSheetsData });
        }
      } catch {
        // Keep polling until the modal closes.
      }
    }, 5000);
  };

  const createOrder = async (payer = null) => {
    if (customerOrder?.report_id && customerOrder?.payer === payer) return customerOrder;
    const finalAmount = isBetaMode ? 0 : calculateTotalPrice();
    const resolvedReportTitle = resolveReportTitle({
      formData: savedFormData,
      reportTitle,
      templateId,
    });
    const selectedSheetsData = buildSelectedSheetsData();
    const { bankName, branchName } = extractBankDetails();
    const assistedOptions =
      assistedUserId && reportHelpRequestId
        ? { assistedUserId, reportHelpRequestId }
        : null;
    const orderResponse = await reportAPI.createReportPaymentOrder(
      templateId,
      resolvedReportTitle,
      null,
      finalAmount,
      selectedSheetsData,
      analysisOptions,
      savedFormData,
      bankName,
      branchName,
      assistedOptions,
      requestId,
      payer
    );
    const data = orderResponse.data;
    const next = {
      ...data,
      selected_sheets: selectedSheetsData,
      resolvedReportTitle,
      payer,
    };
    setCustomerOrder(next);
    if (data.payment_link_url) setPaymentLinkUrl(data.payment_link_url);
    return next;
  };

  const createCustomerBilledOrder = async () => createOrder('customer');

  const openRazorpayCheckout = async (order) => {
    const {
      report_id,
      amount,
      currency,
      razorpay_order_id,
      razorpay_key_id,
      selected_sheets: selectedSheetsData,
      resolvedReportTitle,
    } = order;

    if (!razorpay_key_id || !razorpay_order_id) {
      toast.error(
        'Razorpay checkout is not available for this report. Check RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET, or use a free credit.'
      );
      setLoading(false);
      return;
    }

    const razorpayLoaded = await loadRazorpayScript();
    if (!razorpayLoaded || typeof window.Razorpay !== 'function') {
      toast.error('Payment gateway is temporarily unavailable. Please try again.');
      setLoading(false);
      return;
    }

    const options = {
      key: razorpay_key_id,
      amount: amount * 100,
      currency: currency,
      name: 'Finvois Reports',
      description: resolvedReportTitle,
      order_id: razorpay_order_id,
      handler: async function (response) {
        try {
          const verifyResponse = await reportAPI.verifyReportPayment(report_id, {
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
          });
          finishPaid(report_id, amount, {
            payment_id: response.razorpay_payment_id,
            order_id: verifyResponse.data.order_id,
            selected_sheets: selectedSheetsData,
          });
        } catch {
          toast.error('Payment verification failed.');
          setLoading(false);
        }
      },
      theme: { color: '#7C3AED' },
      modal: {
        ondismiss: () => {
          setLoading(false);
          toast.error('Payment cancelled');
        },
      },
    };

    let rzp;
    try {
      rzp = new window.Razorpay(options);
    } catch (constructorError) {
      console.error('Razorpay init failed:', constructorError);
      toast.error('Payment gateway initialization failed. Please try again.');
      setLoading(false);
      return;
    }
    rzp.open();
  };

  // apiClient rejects with a plain string (see response interceptor), not always AxiosError.
  const extractErrorMessage = (err, fallback) =>
    typeof err === 'string' && err.trim() ? err : (err?.response?.data?.error || err?.message || fallback);

  // The payment link needs a finished, CA-approved PDF. Before that, nothing is sent:
  // the server sends the link and amount to the customer automatically at approval.
  const AUTO_PAYMENT_REQUEST_NOTE =
    'Report is being generated. After CA approval the customer automatically gets the payment link and amount on WhatsApp and email.';

  const handleSendPaymentRequest = async () => {
    try {
      setSendingRequest(true);
      if (existingReportId) {
        let readyToSend = false;
        try {
          const statusRes = await reportAPI.getReportPaymentStatus(existingReportId);
          const status = statusRes.data || statusRes;
          readyToSend = status.validation_status === 'approved' && Boolean(status.generation_complete);
        } catch {
          readyToSend = false;
        }
        if (readyToSend) {
          try {
            const sendRes = await reportAPI.sendReportPaymentRequest(existingReportId);
            const link = sendRes.data?.payment_link_url || '';
            setPaymentLinkUrl(link);
            toast.success(sendRes.data?.warning || 'Payment link sent. Anyone can pay it without logging in.');
          } catch (sendError) {
            toast.error(extractErrorMessage(sendError, 'Payment request could not be sent. Use "Send / resend payment request" on the request page.'));
          }
        } else {
          toast.success(AUTO_PAYMENT_REQUEST_NOTE);
        }
        finishPaid(existingReportId, calculateTotalPrice(), {
          selected_sheets: buildSelectedSheetsData(),
          generate_without_payment: true,
        });
        return;
      }
      const order = await createCustomerBilledOrder();
      if (order.amount === 0 || order.free_credit) {
        const verifyResponse = await reportAPI.verifyReportPayment(order.report_id, {});
        finishPaid(order.report_id, 0, {
          simulated: true,
          order_id: verifyResponse.data?.order_id,
          selected_sheets: order.selected_sheets,
        });
        return;
      }
      // New report: the PDF does not exist yet, so no link is sent now (see AUTO_PAYMENT_REQUEST_NOTE).
      toast.success(AUTO_PAYMENT_REQUEST_NOTE);
      finishPaid(order.report_id, order.amount, {
        selected_sheets: order.selected_sheets,
        generate_without_payment: true,
      });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Failed to send payment request'));
    } finally {
      setSendingRequest(false);
    }
  };

  const handleSendBankManagerPaymentRequest = async () => {
    try {
      setSendingRequest(true);
      if (existingReportId) {
        if (requestId) {
          try {
            const sendRes = await apiClient.post(`/customer/department-requests/${requestId}/forward-to-bank-manager`, {});
            if (sendRes.data?.payment_link_url) setPaymentLinkUrl(sendRes.data.payment_link_url);
            toast.success(sendRes.data?.message || 'Payment link forwarded to Bank Manager. Anyone can pay it without logging in.');
          } catch (sendError) {
            toast.error(extractErrorMessage(sendError, 'Payment request could not be sent to Bank Manager. Generating report anyway.'));
          }
        }
        finishPaid(existingReportId, calculateTotalPrice(), {
          selected_sheets: buildSelectedSheetsData(),
          generate_without_payment: true,
        });
        return;
      }

      const order = await createCustomerBilledOrder();
      if (order.amount === 0 || order.free_credit) {
        const verifyResponse = await reportAPI.verifyReportPayment(order.report_id, {});
        finishPaid(order.report_id, 0, {
          simulated: true,
          order_id: verifyResponse.data?.order_id,
          selected_sheets: order.selected_sheets,
        });
        return;
      }

      if (requestId) {
        try {
          const sendRes = await apiClient.post(`/customer/department-requests/${requestId}/forward-to-bank-manager`, {});
          if (sendRes.data?.payment_link_url) setPaymentLinkUrl(sendRes.data.payment_link_url);
          toast.success(sendRes.data?.message || 'Payment link forwarded to Bank Manager. Anyone can pay it without logging in.');
        } catch (sendError) {
          toast.error(extractErrorMessage(sendError, 'Payment request could not be sent to Bank Manager. Generating report anyway.'));
        }
      } else {
        try {
          await reportAPI.sendReportPaymentRequest(order.report_id);
          toast.success('Payment request forwarded. Generating report now.');
        } catch (sendError) {
          toast.error(extractErrorMessage(sendError, 'Payment request could not be sent. Generating report anyway.'));
        }
      }

      finishPaid(order.report_id, order.amount, {
        selected_sheets: order.selected_sheets,
        generate_without_payment: true,
      });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Failed to forward payment request to Bank Manager'));
    } finally {
      setSendingRequest(false);
    }
  };

  const handlePayOnBehalf = async () => {
    try {
      setLoading(true);
      const order = await createCustomerBilledOrder();
      await openRazorpayCheckout(order);
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Payment failed'));
      setLoading(false);
    }
  };

  const handleCopyLink = async () => {
    if (!paymentLinkUrl) return;
    try {
      await navigator.clipboard.writeText(paymentLinkUrl);
      toast.success('Payment link copied');
    } catch {
      toast.error('Could not copy link');
    }
  };

  const handleUseExistingFreeCredit = async () => {
    if (!existingReportId) return;
    try {
      setLoading(true);
      const payRes = await reportAPI.payOnBehalf(existingReportId, { use_free_credit: true });
      const data = payRes.data || {};
      finishPaid(existingReportId, data.amount || 0, {
        selected_sheets: buildSelectedSheetsData(),
      });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Could not apply free credit'));
      setLoading(false);
    }
  };

  const handlePayExistingWithRazorpay = async () => {
    if (!existingReportId) return;
    try {
      setLoading(true);
      const payRes = await reportAPI.payOnBehalf(existingReportId, {});
      const data = payRes.data || {};
      if (data.already_paid || data.payment_status === 'completed') {
        finishPaid(existingReportId, data.amount || 0, {
          selected_sheets: buildSelectedSheetsData(),
        });
        return;
      }
      await openRazorpayCheckout({
        report_id: existingReportId,
        amount: data.amount,
        currency: data.currency,
        razorpay_order_id: data.razorpay_order_id,
        razorpay_key_id: data.razorpay_key_id,
        selected_sheets: buildSelectedSheetsData(),
        resolvedReportTitle: reportTitle,
      });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Payment failed'));
      setLoading(false);
    }
  };

  const handlePayment = async () => {
    if (billToCustomer && !isBetaMode) {
      await handleSendPaymentRequest();
      return;
    }
    if (billToBankManager && !isBetaMode) {
      await handleSendBankManagerPaymentRequest();
      return;
    }
    try {
      setLoading(true);

      if (existingReportId) {
        const payRes = await reportAPI.payOnBehalf(existingReportId, {});
        const data = payRes.data || {};
        if (data.already_paid || data.payment_status === 'completed') {
          finishPaid(existingReportId, data.amount || 0, {
            selected_sheets: buildSelectedSheetsData(),
          });
          return;
        }
        await openRazorpayCheckout({
          report_id: existingReportId,
          amount: data.amount,
          currency: data.currency,
          razorpay_order_id: data.razorpay_order_id,
          razorpay_key_id: data.razorpay_key_id,
          selected_sheets: buildSelectedSheetsData(),
          resolvedReportTitle: reportTitle,
        });
        return;
      }
      const finalAmount = isBetaMode ? 0 : calculateTotalPrice();
      const resolvedReportTitle = resolveReportTitle({
        formData: savedFormData,
        reportTitle,
        templateId
      });

      const selectedSheetsData = buildSelectedSheetsData();

      const assistedOptions =
        assistedUserId && reportHelpRequestId
          ? { assistedUserId, reportHelpRequestId }
          : null;

      const payer = payerChoice === 'customer_service' ? 'customer_service' : null;

      if (isBetaMode) {
        const { bankName, branchName } = extractBankDetails();
        const orderResponse = await reportAPI.createReportPaymentOrder(
          templateId,
          resolvedReportTitle,
          null,
          0,
          selectedSheetsData,
          analysisOptions,
          savedFormData,
          bankName,
          branchName,
          assistedOptions,
          requestId,
          payer
        );
        const { report_id } = orderResponse.data;
        const verifyResponse = await reportAPI.verifyReportPayment(report_id, {});
        onPaymentSuccess({ report_id, amount: 0, simulated: true, isBeta: true, order_id: verifyResponse.data.order_id, selected_sheets: selectedSheetsData });
        onClose();
        return;
      }

      const { bankName, branchName } = extractBankDetails();
      const orderResponse = await reportAPI.createReportPaymentOrder(
        templateId,
        resolvedReportTitle,
        null,
        finalAmount,
        selectedSheetsData,
        analysisOptions,
        savedFormData,
        bankName,
        branchName,
        assistedOptions,
        requestId,
        payer
      );
      // Channel partner: no payment now — admin sets the amount at approval, CP pays at download
      if (orderResponse.data?.pay_at_download) {
        toast.success('Report submitted. You can pay and download it once admin approves.');
        finishPaid(orderResponse.data.report_id, 0, {
          selected_sheets: selectedSheetsData,
          generate_without_payment: true,
        });
        return;
      }
      if (orderResponse.data?.free_credit || orderResponse.data?.amount === 0) {
        const verifyResponse = await reportAPI.verifyReportPayment(orderResponse.data.report_id, {});
        finishPaid(orderResponse.data.report_id, 0, {
          simulated: true,
          order_id: verifyResponse.data?.order_id,
          selected_sheets: selectedSheetsData,
        });
        return;
      }
      await openRazorpayCheckout({
        ...orderResponse.data,
        selected_sheets: selectedSheetsData,
        resolvedReportTitle,
      });
    } catch (error) {
      console.error(error);
      toast.error(extractErrorMessage(error, 'Payment failed'));
      setLoading(false);
    }
  };

  if (!isOpen) return null;

  // CP: nothing to choose or pay here — just a short "submitting" overlay while the effect submits
  if (cpPayAtDownload) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40">
        <div className="bg-white rounded-xl px-6 py-4 flex items-center gap-3 shadow-lg">
          <div className="w-5 h-5 border-2 border-gray-300 border-t-gray-900 rounded-full animate-spin" />
          <span className="text-sm font-medium text-gray-800">Submitting report...</span>
        </div>
      </div>
    );
  }

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm"
          />

          <motion.div
            initial={{ scale: 0.95, opacity: 0, y: 20 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.95, opacity: 0, y: 20 }}
            className={`relative w-full ${showPayerChooser ? 'max-w-2xl' : 'max-w-lg'} bg-white rounded-2xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]`}
          >
            {/* Header */}
            <div className="bg-white p-6 text-center relative flex-shrink-0 border-b border-gray-100">
              <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 rounded-full hover:bg-gray-100 transition-colors"
              >
                <X className="w-5 h-5 text-gray-400" />
              </button>

              <div className="w-16 h-16 bg-purple-50 rounded-full flex items-center justify-center mx-auto mb-4 border border-purple-100">
                {isBetaMode || effectiveFreeCredits > 0 ? <CheckCircle2 className="w-8 h-8 text-green-600" /> : <CreditCard className="w-8 h-8 text-purple-600" />}
              </div>

              <h2 className="text-2xl font-bold font-manrope text-gray-900">{isBetaMode ? "Generate Free Report" : cpPayAtDownload ? "Submit Report" : showPayerChooser ? "Who will pay?" : billToCustomer ? "Forward payment to customer" : billToBankManager ? "Forward payment to Bank Manager" : effectiveFreeCredits > 0 ? "Use Free Report Credit" : "Complete Report Payment"}</h2>
              <p className="text-gray-500 text-sm mt-1">{resolveReportTitle({ formData: savedFormData, reportTitle, templateId })}</p>
            </div>

            {/* Content */}
            <div className="p-6 overflow-y-auto custom-scrollbar">
              {loadingPricing ? (
                <div className="flex flex-col items-center justify-center py-12 space-y-4">
                  <div className="w-8 h-8 border-2 border-gray-900 border-t-transparent rounded-full animate-spin" />
                  <p className="text-gray-500 font-medium">Fetching best pricing...</p>
                </div>
              ) : (
                <div className="space-y-6">
                  {/* Free Credit Banner */}
                  {!isBetaMode && !billToCustomer && effectiveFreeCredits > 0 && (
                    <div className="bg-purple-50 border border-purple-200 rounded-xl p-4 flex gap-3">
                      <div className="bg-purple-100 p-2 rounded-full h-fit">
                        <Gift className="w-5 h-5 text-purple-700" />
                      </div>
                      <div>
                        <h4 className="font-bold text-purple-900 text-sm">Free Report Available</h4>
                        <p className="text-sm text-purple-700 mt-1">
                          You have <strong>{effectiveFreeCredits}</strong> free report credit{effectiveFreeCredits !== 1 ? 's' : ''} remaining.
                          This report will be generated at no cost.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Status Banner */}
                  {billToCustomer && !isBetaMode && (
                    <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex gap-3">
                      <div className="bg-amber-100 p-2 rounded-full h-fit">
                        <AlertCircle className="w-5 h-5 text-amber-700" />
                      </div>
                      <div>
                        <h4 className="font-bold text-amber-900 text-sm">Customer must pay</h4>
                        <p className="text-sm text-amber-800 mt-1">
                          The report will be generated now. A Razorpay link is sent that anyone can pay without logging in. Free credits are not used on this path.
                        </p>
                      </div>
                    </div>
                  )}

                  {/* Bank Manager Banner */}
                  {billToBankManager && !isBetaMode && (
                    <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 flex gap-3">
                      <div className="bg-blue-100 p-2 rounded-full h-fit">
                        <Share2 className="w-5 h-5 text-blue-700" />
                      </div>
                      <div>
                        <h4 className="font-bold text-blue-900 text-sm">Forward to Bank Manager</h4>
                        <p className="text-sm text-blue-800 mt-1">
                          The report will be generated now. A Razorpay link is sent to the Bank Manager. Anyone with that link can pay without logging in.
                        </p>
                      </div>
                    </div>
                  )}

                  {showPayerChooser && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <button
                        type="button"
                        onClick={() => setPayerChoice('customer')}
                        className="text-left rounded-xl border-2 border-gray-200 hover:border-purple-500 hover:bg-purple-50 p-4 transition-all"
                      >
                        <div className="w-10 h-10 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center mb-3">
                          <Send className="w-5 h-5 text-amber-700" />
                        </div>
                        <h4 className="font-bold text-gray-900 text-sm">Forward to customer</h4>
                        <p className="text-xs text-gray-500 mt-1">
                          Send a payment request. Customer sees it after paying.
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayerChoice('bank_manager')}
                        className="text-left rounded-xl border-2 border-gray-200 hover:border-blue-500 hover:bg-blue-50 p-4 transition-all"
                      >
                        <div className="w-10 h-10 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center mb-3">
                          <Share2 className="w-5 h-5 text-blue-700" />
                        </div>
                        <h4 className="font-bold text-gray-900 text-sm">Forward to Bank Manager</h4>
                        <p className="text-xs text-gray-500 mt-1">
                          Send payment link to Bank Manager via WhatsApp.
                        </p>
                      </button>
                      <button
                        type="button"
                        onClick={() => setPayerChoice(userRole === 'admin' ? 'admin' : 'customer_service')}
                        className="text-left rounded-xl border-2 border-gray-200 hover:border-purple-500 hover:bg-purple-50 p-4 transition-all"
                      >
                        <div className="w-10 h-10 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center mb-3">
                          <User className="w-5 h-5 text-purple-700" />
                        </div>
                        <h4 className="font-bold text-gray-900 text-sm">
                          {userRole === 'admin' ? 'Use Free Credit / Admin pays' : 'Customer service pays'}
                        </h4>
                        <p className="text-xs text-gray-500 mt-1">
                          Use a free credit or Razorpay. Customer unlocks immediately.
                        </p>
                      </button>
                    </div>
                  )}

                  {pricingError && (
                    <p role="alert" className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
                      {pricingError}
                    </p>
                  )}

                  {isBetaMode ? (
                    <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex gap-3">
                      <div className="bg-green-100 p-2 rounded-full h-fit">
                        <ShieldCheck className="w-5 h-5 text-green-700" />
                      </div>
                      <div>
                        <h4 className="font-bold text-green-900 text-sm">Beta Access Enabled</h4>
                        <p className="text-sm text-green-700 mt-1">You can generate this report for free. No credit card required.</p>
                      </div>
                    </div>
                  ) : (
                    <div className="bg-gray-50 border border-gray-100 rounded-xl p-4 flex justify-between items-center">
                      <span className="text-gray-700 font-medium text-sm">Base Price</span>
                      <span className="text-gray-900 font-bold">{pricing ? `₹${pricing.base_price || 0}` : '—'}</span>
                    </div>
                  )}

                  {/* Add-ons Section */}
                  {!isBetaMode && ((pricing?.analysis_sheets?.length > 0) || (pricing?.sheet_pricing?.length > 0)) && (
                    <div>
                      <h3 className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-3 ml-1">Customize Your Report</h3>
                      <div className="space-y-2">
                        {/* Analysis Sheets */}
                        {pricing?.analysis_sheets?.filter(s => {
                          return s.is_visible !== false;
                        }).map((sheet, idx) => (
                          <label
                            key={`as-${idx}`}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${selectedSheets[sheet.sheet_name]
                              ? 'border-purple-600 bg-purple-50 ring-1 ring-purple-600'
                              : 'border-gray-200 hover:border-gray-300'
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={selectedSheets[sheet.sheet_name] || false}
                                onChange={() => toggleSheet(sheet.sheet_name)}
                                disabled={sheet.required}
                                className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-600"
                              />
                              <div>
                                <p className="font-semibold text-gray-900 text-sm">{sheet.display_name || sheet.sheet_name}</p>
                                {sheet.required && <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-medium">Required</span>}
                              </div>
                            </div>
                            <span className="font-bold text-gray-900 text-sm">{sheet.price > 0 ? `+₹${sheet.price}` : 'Free'}</span>
                          </label>
                        ))}
                        {/* Sheet Pricing */}
                        {pricing?.sheet_pricing?.filter(s => {
                          if (s.is_visible === false) return false;
                          const isAnalysis = pricing.analysis_sheets?.some(as => as.sheet_name === s.sheet_name);
                          if (pricing.analysis_sheets?.length > 0 && (s.sheet_name.toLowerCase().includes('cover') || s.sheet_name.toLowerCase().includes('pla'))) return false;
                          return !isAnalysis;
                        }).map((sheet, idx) => (
                          <label
                            key={`sp-${idx}`}
                            className={`flex items-center justify-between p-3 rounded-xl border transition-all cursor-pointer ${selectedSheets[sheet.sheet_name]
                              ? 'border-purple-600 bg-purple-50 ring-1 ring-purple-600'
                              : 'border-gray-200 hover:border-gray-300'
                              }`}
                          >
                            <div className="flex items-center gap-3">
                              <input
                                type="checkbox"
                                checked={selectedSheets[sheet.sheet_name] || false}
                                onChange={() => toggleSheet(sheet.sheet_name)}
                                disabled={!sheet.is_optional}
                                className="w-4 h-4 text-purple-600 rounded border-gray-300 focus:ring-purple-600"
                              />
                              <div>
                                <p className="font-semibold text-gray-900 text-sm">{sheet.display_name || sheet.sheet_name}</p>
                                {!sheet.is_optional && <span className="text-[10px] bg-gray-100 text-gray-600 px-1.5 py-0.5 rounded font-medium">Required</span>}
                              </div>
                            </div>
                            <span className="font-bold text-gray-900 text-sm">{sheet.price > 0 ? `+₹${sheet.price}` : 'Free'}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-gray-100 p-6 bg-gray-50">
              <div className="flex items-center justify-between mb-4">
                <span className="text-gray-600 font-medium">{cpPayAtDownload ? 'Pay now' : 'Total Amount'}</span>
                <span className="text-3xl font-bold text-gray-900">
                  {cpPayAtDownload
                    ? <span className="text-green-600">₹0</span>
                    : isBetaMode || (!showPayerChooser && !billToCustomer && !existingReportId && effectiveFreeCredits > 0)
                      ? <span className="text-green-600">FREE</span>
                      : !pricing ? '—' : <>₹{calculateTotalPrice()}<span className="text-lg text-gray-400 font-medium">.00</span></>
                  }
                </span>
              </div>

              {showPayerChooser ? (
                <p className="text-sm text-gray-500 text-center">Choose who pays to continue.</p>
              ) : existingReportId && !billToCustomer && !isBetaMode ? (
                <div className="space-y-3">
                  {effectiveFreeCredits > 0 && (
                    <button
                      type="button"
                      onClick={handleUseExistingFreeCredit}
                      disabled={loading || loadingFreeCredits}
                      className="w-full py-3.5 rounded-xl font-bold text-lg text-white shadow-lg bg-green-600 hover:bg-green-700 shadow-green-200 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      {loading ? (
                        <>
                          <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          Processing...
                        </>
                      ) : (
                        <>
                          <Gift className="w-5 h-5" />
                          Use free credit ({effectiveFreeCredits})
                        </>
                      )}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePayExistingWithRazorpay}
                    disabled={loading || loadingPricing}
                    className="w-full py-3.5 rounded-xl font-bold text-lg text-white shadow-lg bg-gray-900 hover:bg-gray-800 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {loading ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Opening checkout...
                      </>
                    ) : (
                      <>
                        <CreditCard className="w-5 h-5" />
                        Pay with Razorpay
                      </>
                    )}
                  </button>
                  {effectiveFreeCredits > 0 && (
                    <p className="text-xs text-gray-500 text-center">
                      If Razorpay keys are invalid, use a free credit instead. Checkout needs a matching Key ID and Secret in the API .env.
                    </p>
                  )}
                </div>
              ) : billToCustomer && !isBetaMode ? (
                <div className="space-y-3">
                  <button
                    onClick={handleSendPaymentRequest}
                    disabled={sendingRequest || loadingPricing || orderBlocked}
                    className="w-full py-3.5 rounded-xl font-bold text-lg text-white shadow-lg bg-gray-900 hover:bg-gray-800 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {sendingRequest ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Sending...
                      </>
                    ) : (
                      <>
                        <Link2 className="w-5 h-5" />
                        Send request and generate
                      </>
                    )}
                  </button>
                  {paymentLinkUrl && (
                    <div className="flex items-center gap-2">
                      <input
                        readOnly
                        value={paymentLinkUrl}
                        className="flex-1 text-xs border border-amber-200 rounded-lg px-2 py-1.5 bg-white truncate"
                      />
                      <button
                        type="button"
                        onClick={handleCopyLink}
                        className="p-2 rounded-lg border border-amber-200 bg-white hover:bg-amber-100"
                        title="Copy payment link"
                      >
                        <Copy className="w-4 h-4 text-amber-800" />
                      </button>
                    </div>
                  )}
                  {!lockPayer && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayerChoice(null);
                        setCustomerOrder(null);
                      }}
                      className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
                    >
                      Change who pays
                    </button>
                  )}
                </div>
              ) : billToBankManager && !isBetaMode ? (
                <div className="space-y-3">
                  <button
                    onClick={handleSendBankManagerPaymentRequest}
                    disabled={sendingRequest || loadingPricing || orderBlocked}
                    className="w-full py-3.5 rounded-xl font-bold text-lg text-white shadow-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {sendingRequest ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Forwarding...
                      </>
                    ) : (
                      <>
                        <Share2 className="w-5 h-5" />
                        Forward to Bank Manager & Generate
                      </>
                    )}
                  </button>
                  {!lockPayer && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayerChoice(null);
                        setCustomerOrder(null);
                      }}
                      className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
                    >
                      Change who pays
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-3">
                  <button
                    onClick={handlePayment}
                    disabled={loading || loadingPricing || loadingFreeCredits || orderBlocked}
                    className={`w-full py-3.5 rounded-xl font-bold text-lg text-white shadow-lg transition-all transform active:scale-[0.98] ${isBetaMode || effectiveFreeCredits > 0
                        ? 'bg-green-600 hover:bg-green-700 shadow-green-200'
                        : 'bg-gray-900 hover:bg-gray-800 shadow-gray-200'
                      } disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center gap-2`}
                  >
                    {loading ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        Processing...
                      </>
                    ) : (
                      <>
                        {isBetaMode || isFreeReport ? "Generate Report Now" : cpPayAtDownload ? "Submit Report" : effectiveFreeCredits > 0 ? "Use Free Credit & Generate" : "Proceed to Payment"}
                      </>
                    )}
                  </button>
                  {cpPayAtDownload && (
                    <p className="text-xs text-gray-500 text-center">
                      No payment now. After admin approval you'll pay the amount set by admin when downloading.
                    </p>
                  )}
                  {userRole === 'customer' && Boolean(requestId) && !isBetaMode && !payerChoice && (
                    <button
                      type="button"
                      onClick={() => setPayerChoice('bank_manager')}
                      className="w-full py-2.5 text-sm font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-xl flex items-center justify-center gap-2 transition-colors mt-2"
                    >
                      <Share2 className="w-4 h-4 text-blue-600" />
                      Forward payment to Bank Manager instead
                    </button>
                  )}
                  {(payerChoice === 'customer_service' || payerChoice === 'admin') && !lockPayer && (
                    <button
                      type="button"
                      onClick={() => {
                        setPayerChoice(null);
                        setCustomerOrder(null);
                      }}
                      className="w-full py-2 text-xs font-semibold text-gray-500 hover:text-gray-800"
                    >
                      Change who pays
                    </button>
                  )}
                </div>
              )}

              {!isBetaMode && !cpPayAtDownload && (
                <div className="flex items-center justify-center gap-2 mt-4 text-gray-400 text-xs">
                  <ShieldCheck className="w-3 h-3" />
                  <span>Payments secured by Razorpay </span>
                </div>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};

export default PaymentModal;
