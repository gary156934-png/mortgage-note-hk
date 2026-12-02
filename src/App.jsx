import React, { useState, useEffect, useMemo, useRef } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  signInWithCustomToken,
  signInAnonymously,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  collection,
  onSnapshot
} from 'firebase/firestore';
import {
  Home,
  Calculator,
  CalendarCheck,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Check,
  Building2,
  ShieldCheck,
  FileText,
  AlertCircle,
  X,
  PieChart,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  TrendingDown,
  Info,
  Gift,
  PiggyBank,
  Download,
  Scale,
  ArrowLeftRight,
  Cloud,
  CloudUpload,
  Lock,
  KeyRound
} from 'lucide-react';

// ==========================================
// Firebase 初始化 (直接連通你嘅 mortgage-note-hk 專案)
// ==========================================
const defaultFirebaseConfig = {
  apiKey: "AIzaSyBnIlfQjo39tjDxURh5PzT4_YhNfzFRrt0",
  authDomain: "mortgage-note-hk.firebaseapp.com",
  projectId: "mortgage-note-hk",
  storageBucket: "mortgage-note-hk.firebasestorage.app",
  messagingSenderId: "60358873566",
  appId: "1:60358873566:web:95d792072c05cc1764cd4f",
  measurementId: "G-TCKEWT2ZT7"
};

const firebaseConfig =
  typeof __firebase_config !== 'undefined' && __firebase_config
    ? JSON.parse(__firebase_config)
    : defaultFirebaseConfig;

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const appId = typeof __app_id !== 'undefined' ? __app_id : 'mortgage-note-hk';

// 情侶二人專用固定雲端帳本 ID (打開即用，無需登入或輸入邀請碼)
const COUPLE_LEDGER_DOC_ID = 'gary_couple_home_main';

// 預設帳本設定結構
const DEFAULT_SETTINGS = {
  appPasscode: '1001',
  ledgerName: '我們的安樂窩供樓帳本',
  bankName: '東亞銀行 (BEA)',
  propertyPrice: 6500000,
  downPaymentPercent: 20,
  includeMipInLoan: true,
  mipDiscountPercent: 65,
  rateMode: 'hibor_cap',
  hibor1M: 3.27,
  hiborSpread: 1.3,
  primeRate: 5.25,
  primeSpread: -2.0,
  hiborUpdatedAt: '2026-12-01 (HKAB參考)',
  interestRate: 3.25,
  loanTermYears: 30,
  bankRebatePercent: 2.0,
  brokerBonusPercent: 0.32,
  fixedCashBonus: 300,
  expenses: {
    managementFee: 2400,
    ratesInput: 2100,
    ratesFreq: 'quarterly',
    govRentInput: 1200,
    govRentFreq: 'quarterly',
    fireInsuranceInput: 1800,
    fireInsuranceFreq: 'annually',
    customItems: [
      { id: 'c1', name: '寬頻網絡', amount: 198 }
    ]
  },
  splitConfig: {
    separateSplits: false,
    payerAName: '男朋友 (Gary)',
    payerBName: '女朋友',
    mortgageSplitA: 60,
    expenseSplitA: 50
  },
  mortgageLinkConfig: {
    depositA: 250000,
    depositB: 150000
  },
  upfrontItems: [
    { id: 'u1', name: '首期樓價餘額', type: 'expense', amount: 1300000, paidByA: 800000, paidByB: 500000, splitA: 60 },
    { id: 'u2', name: '印花稅 (從價印花稅)', type: 'expense', amount: 195000, paidByA: 195000, paidByB: 0, splitA: 60 },
    { id: 'u3', name: '律師費及雜費', type: 'expense', amount: 12000, paidByA: 6000, paidByB: 6000, splitA: 50 },
    { id: 'u4', name: '全屋裝修及傢俬家電', type: 'expense', amount: 280000, paidByA: 140000, paidByB: 140000, splitA: 50 },
    { id: 'u5', name: '銀行及額外現金回贈', type: 'rebate', amount: 120940, paidByA: 120940, paidByB: 0, splitA: 60 }
  ]
};

const formatHKD = (amount, decimals = 0) => {
  if (isNaN(amount) || amount === null) return '$0';
  return new Intl.NumberFormat('en-HK', {
    style: 'currency',
    currency: 'HKD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(amount);
};

export default function App() {
  const [user, setUser] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);
  const [syncStatus, setSyncStatus] = useState('synced'); // 'synced' | 'saving' | 'error'
  const [dbErrorMsg, setDbErrorMsg] = useState('');

  // 密碼鎖定狀態
  const [isUnlocked, setIsUnlocked] = useState(false);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [passcodeError, setPasscodeError] = useState('');
  const [showChangePinModal, setShowChangePinModal] = useState(false);
  const [newPinInput, setNewPinInput] = useState('');

  // 分頁: 'calculator' | 'upfront' | 'records'
  const [activeTab, setActiveTab] = useState('calculator');

  // 設定資料與記錄清單
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [records, setRecords] = useState([]);

  // 自動儲存計時器與狀態鎖，避免雲端回傳與本地編輯互相覆蓋
  const saveTimerRef = useRef(null);
  const isLocalEditingRef = useRef(false);
  const hasLoadedInitialCloudRef = useRef(false);

  // 新增月份 Modal
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordDraft, setRecordDraft] = useState(null);
  const [submittingRecord, setSubmittingRecord] = useState(false);

  // 其他 UI 狀態
  const [toast, setToast] = useState(null);
  const [filterYear, setFilterYear] = useState('ALL');
  const [fetchingHibor, setFetchingHibor] = useState(false);
  const [hiborSourceNote, setHiborSourceNote] = useState('');
  const [showGuide, setShowGuide] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ==========================================
  // 1. 背景靜默驗證 (完全無需用戶看到任何登入畫面)
  // ==========================================
  useEffect(() => {
    const startSilentAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.error('Silent auth error:', err);
        setDbErrorMsg('雲端連線失敗：請確認 Firebase Authentication 已啟用「匿名 (Anonymous)」登入！');
        setInitialLoading(false);
      }
    };
    startSilentAuth();

    const unsubAuth = onAuthStateChanged(auth, (currentUser) => {
      if (currentUser) {
        setUser(currentUser);
      }
    });

    return () => unsubAuth();
  }, []);

  // ==========================================
  // 2. 連接情侶專屬雲端文件並即時監聽同步
  // ==========================================
  useEffect(() => {
    if (!user) return;

    const ledgerDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', COUPLE_LEDGER_DOC_ID);

    const unsubLedger = onSnapshot(
      ledgerDocRef,
      async (docSnap) => {
        setDbErrorMsg('');
        if (docSnap.exists()) {
          const data = docSnap.data();
          // 只有在用戶目前沒有正在打字修改時，才更新畫面數值
          if (!isLocalEditingRef.current && data.settings) {
            setSettings({
              ...DEFAULT_SETTINGS,
              ...data.settings,
              expenses: {
                ...DEFAULT_SETTINGS.expenses,
                ...(data.settings.expenses || {})
              },
              splitConfig: {
                ...DEFAULT_SETTINGS.splitConfig,
                ...(data.settings.splitConfig || {})
              },
              mortgageLinkConfig: {
                ...DEFAULT_SETTINGS.mortgageLinkConfig,
                ...(data.settings.mortgageLinkConfig || {})
              },
              upfrontItems: Array.isArray(data.settings.upfrontItems)
                ? data.settings.upfrontItems
                : DEFAULT_SETTINGS.upfrontItems
            });
          }
          hasLoadedInitialCloudRef.current = true;
          setSyncStatus('synced');
          setInitialLoading(false);
        } else {
          // 首次打開此 App，自動在雲端建立情侶專屬初始帳本
          try {
            await setDoc(ledgerDocRef, {
              createdAt: new Date().toISOString(),
              settings: DEFAULT_SETTINGS
            });
            hasLoadedInitialCloudRef.current = true;
            setSyncStatus('synced');
          } catch (err) {
            console.error('Init ledger doc error:', err);
            if (err.code === 'permission-denied') {
              setDbErrorMsg('Firebase Firestore 權限被拒絕：請在 Firebase 控制台更新 Firestore Rules！');
            }
          } finally {
            setInitialLoading(false);
          }
        }
      },
      (err) => {
        console.error('Ledger snapshot error:', err);
        setInitialLoading(false);
        setSyncStatus('error');
        if (err.code === 'permission-denied') {
          setDbErrorMsg('Firebase Firestore 權限被拒絕：請在 Firebase 控制台更新 Firestore Rules！');
        }
      }
    );

    // 監聽每月供款與過數記錄
    const recordsColRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'ledgers',
      COUPLE_LEDGER_DOC_ID,
      'records'
    );

    const unsubRecords = onSnapshot(
      recordsColRef,
      (querySnap) => {
        const list = [];
        querySnap.forEach((d) => {
          list.push({ id: d.id, ...d.data() });
        });
        list.sort((a, b) => {
          if (b.year !== a.year) return b.year - a.year;
          return b.month - a.month;
        });
        setRecords(list);
      },
      (err) => {
        console.error('Records snapshot error:', err);
      }
    );

    return () => {
      unsubLedger();
      unsubRecords();
    };
  }, [user]);

  // ==========================================
  // 3. 停手 1 秒自動即時儲存至雲端 (無需手動按儲存掣)
  // ==========================================
  const updateSettingsWithAutoSave = (updaterFn) => {
    isLocalEditingRef.current = true;
    setSyncStatus('saving');

    setSettings((prev) => {
      const nextSettings = typeof updaterFn === 'function' ? updaterFn(prev) : updaterFn;

      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      saveTimerRef.current = setTimeout(async () => {
        if (!user) return;
        try {
          const ledgerDocRef = doc(
            db,
            'artifacts',
            appId,
            'public',
            'data',
            'ledgers',
            COUPLE_LEDGER_DOC_ID
          );
          await setDoc(
            ledgerDocRef,
            {
              settings: nextSettings,
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          );
          setSyncStatus('synced');
          setDbErrorMsg('');
        } catch (err) {
          console.error('Auto-save error:', err);
          setSyncStatus('error');
          if (err.code === 'permission-denied') {
            setDbErrorMsg('自動儲存失敗：Firebase 權限規則已過期，請更新 Firestore Rules！');
          } else {
            showToast('雲端同步失敗，請檢查網絡連線', 'error');
          }
        } finally {
          // 延遲解除本地編輯鎖，確保剛寫入的快照不會閃爍
          setTimeout(() => {
            isLocalEditingRef.current = false;
          }, 400);
        }
      }, 900);

      return nextSettings;
    });
  };

  const updateSettingField = (path, value) => {
    updateSettingsWithAutoSave((prev) => {
      const next = JSON.parse(JSON.stringify(prev));
      const keys = path.split('.');
      let obj = next;
      for (let i = 0; i < keys.length - 1; i++) {
        obj = obj[keys[i]];
      }
      obj[keys[keys.length - 1]] = value;
      return next;
    });
  };

  // ==========================================
  // 4. 香港金管局 (HKMA) 最新 1個月 HIBOR 查詢
  // ==========================================
  const fetchLatestHiborFromHKMA = async () => {
    setFetchingHibor(true);
    try {
      const response = await fetch(
        'https://api.hkma.gov.hk/public/market-data-and-statistics/daily-monetary-statistics/daily-figures-interbank-liquidity?pagesize=5'
      );
      if (!response.ok) throw new Error('HKMA API 暫時無法連線');
      const json = await response.json();
      const recordsList = json?.result?.records || [];

      const latestRecord = recordsList.find(
        (r) => r.hibor_fixing_1m !== null && r.hibor_fixing_1m !== undefined
      );

      if (latestRecord) {
        const rate1M = Number(Number(latestRecord.hibor_fixing_1m).toFixed(4));
        const dateStr = latestRecord.end_of_date || '最新交易日';
        updateSettingsWithAutoSave((prev) => ({
          ...prev,
          hibor1M: rate1M,
          hiborUpdatedAt: `${dateStr} (HKMA官方)`
        }));
        setHiborSourceNote(`已同步 HKMA 官方數據（${dateStr}）：1個月 HIBOR = ${rate1M}%`);
        showToast(`已更新今日 1個月 HIBOR：${rate1M}%`);
      } else {
        throw new Error('找不到拆息數據');
      }
    } catch (err) {
      setHiborSourceNote('暫未能連接金管局 API，你可直接手動輸入今日拆息數字');
      showToast('暫未能自動取得拆息，請直接手動輸入', 'error');
    } finally {
      setFetchingHibor(false);
    }
  };

  // ==========================================
  // 5. 按揭、固定開支與 Mortgage Link 計算引擎
  // ==========================================
  const calculation = useMemo(() => {
    const {
      propertyPrice,
      downPaymentPercent,
      includeMipInLoan,
      mipDiscountPercent,
      rateMode,
      hibor1M,
      hiborSpread,
      primeRate,
      primeSpread,
      interestRate,
      loanTermYears,
      bankRebatePercent,
      brokerBonusPercent,
      fixedCashBonus,
      expenses,
      splitConfig,
      mortgageLinkConfig
    } = settings;

    const price = Math.max(0, Number(propertyPrice) || 0);
    const downPct = Math.min(100, Math.max(0, Number(downPaymentPercent) || 0));
    const ltvPct = 100 - downPct;
    const downPaymentAmount = price * (downPct / 100);
    const baseLoanAmount = Math.max(0, price - downPaymentAmount);

    let standardMipRate = 0;
    if (ltvPct > 80 && ltvPct <= 90) {
      standardMipRate = 0.0435;
    } else if (ltvPct > 70 && ltvPct <= 80) {
      standardMipRate = 0.0215;
    }
    const discountFactor = (Number(mipDiscountPercent) || 65) / 100;
    const estimatedMipFee =
      standardMipRate > 0 ? Math.round(baseLoanAmount * standardMipRate * discountFactor) : 0;

    const loanAmount =
      includeMipInLoan && standardMipRate > 0 ? baseLoanAmount + estimatedMipFee : baseLoanAmount;

    const hRate = Math.max(0, Number(hibor1M) || 0);
    const hSpread = Number(hiborSpread) || 0;
    const pRate = Math.max(0, Number(primeRate) || 0);
    const pSpread = Number(primeSpread) || 0;

    const calculatedHiborRate = Math.max(0, hRate + hSpread);
    const calculatedCapRate = Math.max(0, pRate + pSpread);
    const isCapTriggered = calculatedHiborRate >= calculatedCapRate;

    const effectiveAnnualRate =
      rateMode === 'hibor_cap'
        ? Math.min(calculatedHiborRate, calculatedCapRate)
        : Math.max(0, Number(interestRate) || 0);

    const years = Math.max(1, Number(loanTermYears) || 1);
    const totalMonths = years * 12;
    const monthlyRate = effectiveAnnualRate / 100 / 12;

    let monthlyMortgage = 0;
    let firstMonthInterest = 0;
    let firstMonthPrincipal = 0;
    let totalInterest = 0;

    if (loanAmount > 0) {
      if (monthlyRate === 0) {
        monthlyMortgage = loanAmount / totalMonths;
        firstMonthPrincipal = monthlyMortgage;
      } else {
        const factor = Math.pow(1 + monthlyRate, totalMonths);
        monthlyMortgage = (loanAmount * monthlyRate * factor) / (factor - 1);
        firstMonthInterest = loanAmount * monthlyRate;
        firstMonthPrincipal = monthlyMortgage - firstMonthInterest;
        totalInterest = monthlyMortgage * totalMonths - loanAmount;
      }
    }

    const mgmtMonthly = Math.max(0, Number(expenses.managementFee) || 0);
    const ratesMonthly =
      expenses.ratesFreq === 'quarterly'
        ? (Math.max(0, Number(expenses.ratesInput) || 0) / 3)
        : Math.max(0, Number(expenses.ratesInput) || 0);
    const govRentMonthly =
      expenses.govRentFreq === 'quarterly'
        ? (Math.max(0, Number(expenses.govRentInput) || 0) / 3)
        : Math.max(0, Number(expenses.govRentInput) || 0);
    const fireInsMonthly =
      expenses.fireInsuranceFreq === 'annually'
        ? (Math.max(0, Number(expenses.fireInsuranceInput) || 0) / 12)
        : Math.max(0, Number(expenses.fireInsuranceInput) || 0);

    const customMonthly = (expenses.customItems || []).reduce(
      (sum, item) => sum + (Math.max(0, Number(item.amount) || 0)),
      0
    );

    const totalFixedExpenses =
      mgmtMonthly + ratesMonthly + govRentMonthly + fireInsMonthly + customMonthly;

    const totalMonthlyOutflow = monthlyMortgage + totalFixedExpenses;

    const mortgagePctA = Math.min(100, Math.max(0, Number(splitConfig.mortgageSplitA) || 0));
    const mortgagePctB = 100 - mortgagePctA;

    const expensePctA = splitConfig.separateSplits
      ? Math.min(100, Math.max(0, Number(splitConfig.expenseSplitA) || 0))
      : mortgagePctA;
    const expensePctB = 100 - expensePctA;

    const mortgageShareA = monthlyMortgage * (mortgagePctA / 100);
    const mortgageShareB = monthlyMortgage * (mortgagePctB / 100);

    const expenseShareA = totalFixedExpenses * (expensePctA / 100);
    const expenseShareB = totalFixedExpenses * (expensePctB / 100);

    const totalShareA = mortgageShareA + expenseShareA;
    const totalShareB = mortgageShareB + expenseShareB;

    const bankRebate2Pct = baseLoanAmount * ((Math.max(0, Number(bankRebatePercent) || 0)) / 100);
    const brokerBonus032Pct = baseLoanAmount * ((Math.max(0, Number(brokerBonusPercent) || 0)) / 100);
    const onlineBonus = Math.max(0, Number(fixedCashBonus) || 0);
    const totalEstimatedRebate = bankRebate2Pct + brokerBonus032Pct + onlineBonus;

    // Mortgage Link 計息
    const maxMortgageLinkCap = loanAmount * 0.5;
    const rawDepA = Math.max(0, Number(mortgageLinkConfig?.depositA) || 0);
    const rawDepB = Math.max(0, Number(mortgageLinkConfig?.depositB) || 0);
    const totalRawDeposit = rawDepA + rawDepB;
    const isOverCap = totalRawDeposit > maxMortgageLinkCap && maxMortgageLinkCap > 0;
    const capScale = isOverCap ? maxMortgageLinkCap / totalRawDeposit : 1;

    const effectiveDepA = rawDepA * capScale;
    const effectiveDepB = rawDepB * capScale;
    const effectiveTotalDeposit = effectiveDepA + effectiveDepB;

    const mlRateDecimal = effectiveAnnualRate / 100;
    const mlMonthlyInterestA = (effectiveDepA * mlRateDecimal) / 12;
    const mlMonthlyInterestB = (effectiveDepB * mlRateDecimal) / 12;
    const mlMonthlyInterestTotal = mlMonthlyInterestA + mlMonthlyInterestB;
    const mlDailyInterestTotal = (effectiveTotalDeposit * mlRateDecimal) / 365;

    const netShareAAfterML = Math.max(0, totalShareA - mlMonthlyInterestA);
    const netShareBAfterML = Math.max(0, totalShareB - mlMonthlyInterestB);
    const netTotalOutflowAfterML = Math.max(0, totalMonthlyOutflow - mlMonthlyInterestTotal);

    return {
      downPaymentAmount,
      baseLoanAmount,
      estimatedMipFee,
      loanAmount,
      ltvPct,
      calculatedHiborRate,
      calculatedCapRate,
      isCapTriggered,
      effectiveAnnualRate,
      bankRebate2Pct,
      brokerBonus032Pct,
      onlineBonus,
      totalEstimatedRebate,
      monthlyMortgage,
      firstMonthInterest,
      firstMonthPrincipal,
      totalInterest,
      ratesMonthly,
      govRentMonthly,
      fireInsMonthly,
      totalFixedExpenses,
      totalMonthlyOutflow,
      mortgagePctA,
      mortgagePctB,
      expensePctA,
      expensePctB,
      mortgageShareA,
      mortgageShareB,
      expenseShareA,
      expenseShareB,
      totalShareA,
      totalShareB,
      maxMortgageLinkCap,
      totalRawDeposit,
      isOverCap,
      mlMonthlyInterestA,
      mlMonthlyInterestB,
      mlMonthlyInterestTotal,
      mlDailyInterestTotal,
      netShareAAfterML,
      netShareBAfterML,
      netTotalOutflowAfterML
    };
  }, [settings]);

  // ==========================================
  // 6. 首期與回贈對數計算
  // ==========================================
  const upfrontSummary = useMemo(() => {
    const items = settings.upfrontItems || [];
    let totalExpenses = 0;
    let totalRebates = 0;
    let actualNetPaidA = 0;
    let actualNetPaidB = 0;
    let targetNetShareA = 0;
    let targetNetShareB = 0;

    items.forEach((item) => {
      const amt = Math.max(0, Number(item.amount) || 0);
      const pA = Math.max(0, Number(item.paidByA) || 0);
      const pB = Math.max(0, Number(item.paidByB) || 0);
      const pctA = Math.min(100, Math.max(0, Number(item.splitA) ?? 50));
      const pctB = 100 - pctA;

      if (item.type === 'rebate') {
        totalRebates += amt;
        actualNetPaidA -= pA;
        actualNetPaidB -= pB;
        targetNetShareA -= amt * (pctA / 100);
        targetNetShareB -= amt * (pctB / 100);
      } else {
        totalExpenses += amt;
        actualNetPaidA += pA;
        actualNetPaidB += pB;
        targetNetShareA += amt * (pctA / 100);
        targetNetShareB += amt * (pctB / 100);
      }
    });

    const netTotalCost = totalExpenses - totalRebates;
    const balanceA = actualNetPaidA - targetNetShareA;
    const balanceB = actualNetPaidB - targetNetShareB;

    return {
      totalExpenses,
      totalRebates,
      netTotalCost,
      actualNetPaidA,
      actualNetPaidB,
      targetNetShareA,
      targetNetShareB,
      balanceA,
      balanceB
    };
  }, [settings.upfrontItems]);

  const handleAddUpfrontItem = (type = 'expense') => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      upfrontItems: [
        ...(prev.upfrontItems || []),
        {
          id: `upfront_${Date.now()}`,
          name: type === 'rebate' ? '額外回贈 / 退款項目' : '新買樓 / 裝修開支項目',
          type,
          amount: 0,
          paidByA: 0,
          paidByB: 0,
          splitA: prev.splitConfig.mortgageSplitA || 50
        }
      ]
    }));
  };

  const handleUpdateUpfrontItem = (id, field, value) => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      upfrontItems: (prev.upfrontItems || []).map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        if (field === 'amount') {
          const total = Math.max(0, Number(value) || 0);
          const pA = Math.min(total, Math.max(0, Number(updated.paidByA) || 0));
          updated.paidByA = pA;
          updated.paidByB = Math.max(0, total - pA);
        } else if (field === 'paidByA') {
          const total = Math.max(0, Number(updated.amount) || 0);
          const pA = Math.max(0, Number(value) || 0);
          if (pA <= total) {
            updated.paidByB = Math.max(0, total - pA);
          }
        }
        return updated;
      })
    }));
  };

  const handleRemoveUpfrontItem = (id) => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      upfrontItems: (prev.upfrontItems || []).filter((item) => item.id !== id)
    }));
  };

  const handleSyncEstimatedRebateToUpfront = () => {
    const rebateAmt = Math.round(calculation.totalEstimatedRebate);
    updateSettingsWithAutoSave((prev) => {
      const items = [...(prev.upfrontItems || [])];
      const existingRebateIdx = items.findIndex((i) => i.type === 'rebate');
      if (existingRebateIdx >= 0) {
        items[existingRebateIdx] = {
          ...items[existingRebateIdx],
          name: `${prev.bankName || '銀行'}及額外現金回贈`,
          amount: rebateAmt,
          paidByA: rebateAmt,
          paidByB: 0
        };
      } else {
        items.push({
          id: `upfront_rebate_${Date.now()}`,
          name: `${prev.bankName || '銀行'}及額外現金回贈`,
          type: 'rebate',
          amount: rebateAmt,
          paidByA: rebateAmt,
          paidByB: 0,
          splitA: prev.splitConfig.mortgageSplitA || 50
        });
      }
      return { ...prev, upfrontItems: items };
    });
    showToast(`已帶入預估回贈 ${formatHKD(rebateAmt, 0)} 並自動儲存！`);
  };

  // ==========================================
  // 7. 自訂固定項目與每月供款記錄
  // ==========================================
  const handleAddCustomExpense = () => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      expenses: {
        ...prev.expenses,
        customItems: [
          ...(prev.expenses.customItems || []),
          { id: `custom_${Date.now()}`, name: '新開支項目', amount: 0 }
        ]
      }
    }));
  };

  const handleUpdateCustomExpense = (id, field, val) => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      expenses: {
        ...prev.expenses,
        customItems: prev.expenses.customItems.map((item) =>
          item.id === id ? { ...item, [field]: val } : item
        )
      }
    }));
  };

  const handleRemoveCustomExpense = (id) => {
    updateSettingsWithAutoSave((prev) => ({
      ...prev,
      expenses: {
        ...prev.expenses,
        customItems: prev.expenses.customItems.filter((item) => item.id !== id)
      }
    }));
  };

  const openNewRecordModal = () => {
    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth() + 1;

    if (records.length > 0) {
      const latest = records[0];
      if (latest.month === 12) {
        targetYear = latest.year + 1;
        targetMonth = 1;
      } else {
        targetYear = latest.year;
        targetMonth = latest.month + 1;
      }
    }

    const paidInstallments = records.length;
    const monthlyRate = calculation.effectiveAnnualRate / 100 / 12;
    const totalMonths = (Number(settings.loanTermYears) || 30) * 12;
    let remainingBalance = calculation.loanAmount;

    if (monthlyRate > 0 && calculation.monthlyMortgage > 0) {
      for (let i = 0; i < Math.min(paidInstallments, totalMonths); i++) {
        const interestForMonth = remainingBalance * monthlyRate;
        const principalForMonth = calculation.monthlyMortgage - interestForMonth;
        remainingBalance = Math.max(0, remainingBalance - principalForMonth);
      }
    }

    const estInterest = monthlyRate > 0 ? remainingBalance * monthlyRate : 0;
    const estPrincipal = Math.max(0, calculation.monthlyMortgage - estInterest);

    setRecordDraft({
      year: targetYear,
      month: targetMonth,
      mortgageAmount: Math.round(calculation.monthlyMortgage * 100) / 100,
      principalAmount: Math.round(estPrincipal * 100) / 100,
      interestAmount: Math.round(estInterest * 100) / 100,
      fixedExpenseAmount: Math.round(calculation.totalFixedExpenses * 100) / 100,
      extraAdjustment: 0,
      adjustmentNote: '',
      payerAName: settings.splitConfig.payerAName,
      payerBName: settings.splitConfig.payerBName,
      mortgagePctA: calculation.mortgagePctA,
      expensePctA: calculation.expensePctA,
      paidA: false,
      paidB: false,
      remarks: ''
    });
    setShowRecordModal(true);
  };

  const draftTotals = useMemo(() => {
    if (!recordDraft) return null;
    const mAmt = Number(recordDraft.mortgageAmount) || 0;
    const fAmt = Number(recordDraft.fixedExpenseAmount) || 0;
    const extra = Number(recordDraft.extraAdjustment) || 0;
    const total = mAmt + fAmt + extra;

    const mPctA = Number(recordDraft.mortgagePctA) || 0;
    const ePctA = Number(recordDraft.expensePctA) || 0;

    const shareA = mAmt * (mPctA / 100) + (fAmt + extra) * (ePctA / 100);
    const shareB = total - shareA;

    return {
      total: Math.round(total * 100) / 100,
      shareA: Math.round(shareA * 100) / 100,
      shareB: Math.round(shareB * 100) / 100
    };
  }, [recordDraft]);

  const handleCreateRecord = async (e) => {
    e.preventDefault();
    if (!user || !recordDraft || !draftTotals) return;

    const exists = records.some(
      (r) => r.year === Number(recordDraft.year) && r.month === Number(recordDraft.month)
    );
    if (exists) {
      showToast(`${recordDraft.year}年${recordDraft.month}月 已經有記錄！`, 'error');
      return;
    }

    setSubmittingRecord(true);
    try {
      const recordsColRef = collection(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'ledgers',
        COUPLE_LEDGER_DOC_ID,
        'records'
      );
      await addDoc(recordsColRef, {
        year: Number(recordDraft.year),
        month: Number(recordDraft.month),
        mortgageAmount: Number(recordDraft.mortgageAmount) || 0,
        principalAmount: Number(recordDraft.principalAmount) || 0,
        interestAmount: Number(recordDraft.interestAmount) || 0,
        fixedExpenseAmount: Number(recordDraft.fixedExpenseAmount) || 0,
        extraAdjustment: Number(recordDraft.extraAdjustment) || 0,
        adjustmentNote: recordDraft.adjustmentNote || '',
        totalAmount: draftTotals.total,
        payerAName: recordDraft.payerAName,
        payerBName: recordDraft.payerBName,
        mortgagePctA: Number(recordDraft.mortgagePctA),
        expensePctA: Number(recordDraft.expensePctA),
        shareA: draftTotals.shareA,
        shareB: draftTotals.shareB,
        paidA: Boolean(recordDraft.paidA),
        paidB: Boolean(recordDraft.paidB),
        remarks: recordDraft.remarks || '',
        createdAt: new Date().toISOString()
      });

      setShowRecordModal(false);
      showToast(`已記錄 ${recordDraft.year}年${recordDraft.month}月 供款！`);
    } catch (err) {
      console.error('Add record error:', err);
      showToast('新增記錄失敗：' + err.message, 'error');
    } finally {
      setSubmittingRecord(false);
    }
  };

  const handleTogglePaymentStatus = async (record, payerKey) => {
    if (!user) return;
    try {
      const recordDocRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'ledgers',
        COUPLE_LEDGER_DOC_ID,
        'records',
        record.id
      );
      const nextState = !record[payerKey];
      await updateDoc(recordDocRef, { [payerKey]: nextState });
      showToast(nextState ? '已標記為「已過數」✓' : '已重設為「未過數」');
    } catch (err) {
      showToast('更新狀態失敗：' + err.message, 'error');
    }
  };

  const handleDeleteRecord = async (recordId) => {
    try {
      const recordDocRef = doc(
        db,
        'artifacts',
        appId,
        'public',
        'data',
        'ledgers',
        COUPLE_LEDGER_DOC_ID,
        'records',
        recordId
      );
      await deleteDoc(recordDocRef);
      setConfirmDeleteId(null);
      showToast('已刪除該月份記錄');
    } catch (err) {
      showToast('刪除失敗：' + err.message, 'error');
    }
  };

  const cumulativeStats = useMemo(() => {
    let totalRecorded = 0;
    let totalMortgagePaid = 0;
    let totalPrincipalPaid = 0;
    let totalInterestPaid = 0;
    let totalFixedPaid = 0;
    let totalContributedA = 0;
    let totalContributedB = 0;
    let pendingAmountA = 0;
    let pendingAmountB = 0;

    records.forEach((r) => {
      totalRecorded += Number(r.totalAmount) || 0;
      totalMortgagePaid += Number(r.mortgageAmount) || 0;
      totalPrincipalPaid += Number(r.principalAmount) || 0;
      totalInterestPaid += Number(r.interestAmount) || 0;
      totalFixedPaid += (Number(r.fixedExpenseAmount) || 0) + (Number(r.extraAdjustment) || 0);

      if (r.paidA) {
        totalContributedA += Number(r.shareA) || 0;
      } else {
        pendingAmountA += Number(r.shareA) || 0;
      }

      if (r.paidB) {
        totalContributedB += Number(r.shareB) || 0;
      } else {
        pendingAmountB += Number(r.shareB) || 0;
      }
    });

    return {
      count: records.length,
      totalRecorded,
      totalMortgagePaid,
      totalPrincipalPaid,
      totalInterestPaid,
      totalFixedPaid,
      totalContributedA,
      totalContributedB,
      pendingAmountA,
      pendingAmountB
    };
  }, [records]);

  const availableYears = useMemo(() => {
    const years = Array.from(new Set(records.map((r) => r.year)));
    return years.sort((a, b) => b - a);
  }, [records]);

  const filteredRecords = useMemo(() => {
    if (filterYear === 'ALL') return records;
    return records.filter((r) => r.year === Number(filterYear));
  }, [records, filterYear]);

  const handleExportRecordsCSV = () => {
    if (filteredRecords.length === 0) {
      showToast('目前沒有可匯出的供款記錄', 'error');
      return;
    }

    const payerA = settings.splitConfig.payerAName || '男朋友';
    const payerB = settings.splitConfig.payerBName || '女朋友';

    const headers = [
      '年份',
      '月份',
      '每月總開支 (HKD)',
      '按揭供款 (HKD)',
      '償還本金 (HKD)',
      '利息支出 (HKD)',
      '固定雜費 (HKD)',
      '額外調整 (HKD)',
      '調整原因',
      `${payerA} 比例 (%)`,
      `${payerA} 應夾 (HKD)`,
      `${payerA} 狀態`,
      `${payerB} 比例 (%)`,
      `${payerB} 應夾 (HKD)`,
      `${payerB} 狀態`,
      '備註'
    ];

    const escapeCsv = (val) => {
      const str = String(val ?? '');
      if (str.includes(',') || str.includes('"') || str.includes('\n')) {
        return `"${str.replace(/"/g, '""')}"`;
      }
      return str;
    };

    const rows = filteredRecords.map((r) => [
      r.year,
      r.month,
      Number(r.totalAmount || 0).toFixed(2),
      Number(r.mortgageAmount || 0).toFixed(2),
      Number(r.principalAmount || 0).toFixed(2),
      Number(r.interestAmount || 0).toFixed(2),
      Number(r.fixedExpenseAmount || 0).toFixed(2),
      Number(r.extraAdjustment || 0).toFixed(2),
      r.adjustmentNote || '',
      r.mortgagePctA ?? 50,
      Number(r.shareA || 0).toFixed(2),
      r.paidA ? '已過數' : '未過數',
      100 - Number(r.mortgagePctA ?? 50),
      Number(r.shareB || 0).toFixed(2),
      r.paidB ? '已過數' : '未過數',
      r.remarks || ''
    ]);

    const csvContent =
      '\uFEFF' +
      [headers.map(escapeCsv).join(','), ...rows.map((row) => row.map(escapeCsv).join(','))].join(
        '\n'
      );

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const yearSuffix = filterYear === 'ALL' ? '全部年份' : `${filterYear}年`;
    link.href = url;
    link.setAttribute('download', `${settings.ledgerName || '供樓夾錢帳本'}_${yearSuffix}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('已匯出 Excel / CSV 報表！');
  };

  // ==========================================
  // 密碼驗證與修改功能
  // ==========================================
  const handleUnlockSubmit = (e) => {
    e.preventDefault();
    const expectedPin = String(settings.appPasscode || '1001').trim();
    if (passcodeInput.trim() === expectedPin) {
      setIsUnlocked(true);
      setPasscodeInput('');
      setPasscodeError('');
    } else {
      setPasscodeError('密碼不正確，請重新輸入！');
      setPasscodeInput('');
    }
  };

  const handleSaveNewPasscode = (e) => {
    e.preventDefault();
    const cleanPin = newPinInput.trim();
    if (cleanPin.length < 4) {
      showToast('請輸入至少 4 位數字或字元作為新密碼', 'error');
      return;
    }
    updateSettingField('appPasscode', cleanPin);
    setShowChangePinModal(false);
    setNewPinInput('');
    showToast(`已更新專屬密碼為「${cleanPin}」並同步至雲端！`);
  };

  // ==========================================
  // 首次載入中畫面
  // ==========================================
  if (initialLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-11 h-11 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-3" />
        <p className="text-slate-600 font-semibold text-sm">正在同步你哋嘅專屬供樓帳本...</p>
      </div>
    );
  }

  // ==========================================
  // 專屬密碼解鎖畫面 (預設密碼：1001)
  // ==========================================
  if (!isUnlocked) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 flex items-center justify-center p-4">
        <div className="max-w-sm w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100">
          <div className="bg-emerald-600 p-7 text-white text-center">
            <div className="w-14 h-14 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center mx-auto mb-3 shadow-inner">
              <Lock className="w-7 h-7 text-white" />
            </div>
            <h1 className="text-xl font-bold tracking-tight">
              {settings.ledgerName || '情侶專用供樓帳本'}
            </h1>
            <p className="text-emerald-100 text-xs mt-1.5">
              私人共享帳本・請輸入專屬密碼解鎖
            </p>
          </div>

          <form onSubmit={handleUnlockSubmit} className="p-6 space-y-4">
            {dbErrorMsg && (
              <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                <span>{dbErrorMsg}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1.5 text-center">
                輸入 4 位數字密碼
              </label>
              <input
                type="password"
                inputMode="numeric"
                maxLength={8}
                autoFocus
                value={passcodeInput}
                onChange={(e) => {
                  setPasscodeInput(e.target.value);
                  if (passcodeError) setPasscodeError('');
                }}
                placeholder="••••"
                className="w-full px-4 py-3 bg-slate-50 border border-slate-200 rounded-2xl text-center text-2xl font-extrabold tracking-[0.4em] text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {passcodeError && (
                <p className="text-xs text-red-600 font-semibold text-center mt-2">
                  {passcodeError}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-md transition cursor-pointer"
            >
              解鎖進入帳本
            </button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-24 md:pb-12">
      {/* Toast 提示 */}
      {toast && (
        <div
          className={`fixed bottom-20 md:bottom-6 right-4 left-4 md:left-auto md:w-96 z-50 px-4 py-3 rounded-2xl shadow-lg border flex items-center gap-3 transition-all ${
            toast.type === 'error'
              ? 'bg-red-600 text-white border-red-500'
              : 'bg-slate-900 text-white border-slate-700'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 text-red-200 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          )}
          <span className="text-sm font-medium">{toast.message}</span>
        </div>
      )}

      {/* Firebase 權限異常提示橫幅 */}
      {dbErrorMsg && (
        <div className="bg-red-600 text-white px-4 py-2.5 text-xs sm:text-sm font-medium flex items-center justify-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{dbErrorMsg}</span>
        </div>
      )}

      {/* 頂部導航列 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm">
              <Home className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <input
                type="text"
                value={settings.ledgerName}
                onChange={(e) => updateSettingField('ledgerName', e.target.value)}
                className="font-bold text-slate-900 text-base sm:text-lg bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 focus:outline-none truncate max-w-[200px] sm:max-w-xs"
                title="點擊可直接修改帳本標題"
              />
              <div className="flex items-center gap-1.5 text-xs">
                {syncStatus === 'saving' ? (
                  <span className="text-amber-600 font-semibold flex items-center gap-1">
                    <CloudUpload className="w-3.5 h-3.5 animate-pulse" />
                    正在自動儲存至雲端...
                  </span>
                ) : syncStatus === 'error' ? (
                  <span className="text-red-600 font-semibold flex items-center gap-1">
                    <AlertCircle className="w-3.5 h-3.5" />
                    雲端同步異常
                  </span>
                ) : (
                  <span className="text-emerald-600 font-semibold flex items-center gap-1">
                    <Cloud className="w-3.5 h-3.5" />
                    已自動儲存並同步雙方手機
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 桌面版分頁切換 */}
          <nav className="hidden md:flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('calculator')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'calculator'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Calculator className="w-4 h-4" />
              供款與儲蓄計算
            </button>
            <button
              onClick={() => setActiveTab('upfront')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'upfront'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-4 h-4" />
              首期與回贈對數
            </button>
            <button
              onClick={() => setActiveTab('records')}
              className={`px-4 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'records'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarCheck className="w-4 h-4" />
              每月夾錢記錄
              {records.length > 0 && (
                <span className="bg-emerald-100 text-emerald-700 text-xs px-1.5 py-0.5 rounded-full">
                  {records.length}
                </span>
              )}
            </button>
          </nav>

          {/* 右側快速記錄、更改密碼與鎖定按鈕 */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setNewPinInput(settings.appPasscode || '1001');
                setShowChangePinModal(true);
              }}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition cursor-pointer"
              title="更改專屬密碼"
            >
              <KeyRound className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setIsUnlocked(false)}
              className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl transition cursor-pointer"
              title="立即鎖定帳本"
            >
              <Lock className="w-4 h-4" />
            </button>
            <button
              onClick={openNewRecordModal}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden sm:inline">記錄本月供款</span>
              <span className="sm:hidden">記帳</span>
            </button>
          </div>
        </div>
      </header>

      {/* 手機版底部固定導航列 */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-30 flex items-center justify-around py-2 px-1">
        <button
          onClick={() => setActiveTab('calculator')}
          className={`flex flex-col items-center gap-1 py-1 px-4 rounded-xl text-xs font-semibold transition ${
            activeTab === 'calculator' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Calculator className="w-5 h-5" />
          <span>供款儲蓄</span>
        </button>
        <button
          onClick={() => setActiveTab('upfront')}
          className={`flex flex-col items-center gap-1 py-1 px-4 rounded-xl text-xs font-semibold transition ${
            activeTab === 'upfront' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Scale className="w-5 h-5" />
          <span>首期回贈</span>
        </button>
        <button
          onClick={() => setActiveTab('records')}
          className={`flex flex-col items-center gap-1 py-1 px-4 rounded-xl text-xs font-semibold transition relative ${
            activeTab === 'records' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <CalendarCheck className="w-5 h-5" />
          <span>每月記錄</span>
          {records.length > 0 && (
            <span className="absolute top-0.5 right-2 w-4 h-4 bg-emerald-600 text-white text-[10px] rounded-full flex items-center justify-center">
              {records.length}
            </span>
          )}
        </button>
      </nav>

      {/* ==========================================
          分頁一：供款計算與儲蓄
      ========================================== */}
      {activeTab === 'calculator' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 rounded-3xl p-6 sm:p-8 text-white shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-xs text-emerald-300 font-medium">
                  <Building2 className="w-3.5 h-3.5" />
                  <span>每月房屋總開支預算</span>
                </div>
                <div className="text-3xl sm:text-5xl font-extrabold tracking-tight">
                  {formatHKD(calculation.totalMonthlyOutflow, 0)}
                  <span className="text-sm sm:text-base font-normal text-slate-300 ml-2">/ 月</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-300 pt-1">
                  <span>
                    按揭供款：<strong className="text-white">{formatHKD(calculation.monthlyMortgage, 0)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    固定雜費：<strong className="text-white">{formatHKD(calculation.totalFixedExpenses, 0)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    總貸款額：<strong className="text-emerald-300">{formatHKD(calculation.loanAmount, 0)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    生效按息：
                    <strong className="text-amber-300">
                      {calculation.effectiveAnnualRate.toFixed(2)}%
                    </strong>
                    {settings.rateMode === 'hibor_cap' && (
                      <span className="text-xs text-slate-400 ml-1">
                        ({calculation.isCapTriggered ? '鎖息上限' : 'H按低於封頂'})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:min-w-[420px]">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold mb-1">
                    <span className="truncate">{settings.splitConfig.payerAName}</span>
                    <span className="bg-emerald-500/20 px-2 py-0.5 rounded-md">
                      {calculation.mortgagePctA}%
                      {settings.splitConfig.separateSplits && ` / ${calculation.expensePctA}%`}
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-white">
                    {formatHKD(calculation.totalShareA, 0)}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1.5 flex justify-between">
                    <span>供樓 {formatHKD(calculation.mortgageShareA, 0)}</span>
                    <span>雜費 {formatHKD(calculation.expenseShareA, 0)}</span>
                  </div>
                  {calculation.mlMonthlyInterestA > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-white/10 text-[11px] text-emerald-300 flex justify-between">
                      <span>扣減 ML 派息 (-{formatHKD(calculation.mlMonthlyInterestA, 0)})</span>
                      <strong>淨付 {formatHKD(calculation.netShareAAfterML, 0)}</strong>
                    </div>
                  )}
                </div>

                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-sky-300 font-semibold mb-1">
                    <span className="truncate">{settings.splitConfig.payerBName}</span>
                    <span className="bg-sky-500/20 px-2 py-0.5 rounded-md">
                      {calculation.mortgagePctB}%
                      {settings.splitConfig.separateSplits && ` / ${calculation.expensePctB}%`}
                    </span>
                  </div>
                  <div className="text-2xl font-bold text-white">
                    {formatHKD(calculation.totalShareB, 0)}
                  </div>
                  <div className="text-[11px] text-slate-300 mt-1.5 flex justify-between">
                    <span>供樓 {formatHKD(calculation.mortgageShareB, 0)}</span>
                    <span>雜費 {formatHKD(calculation.expenseShareB, 0)}</span>
                  </div>
                  {calculation.mlMonthlyInterestB > 0 && (
                    <div className="mt-2 pt-1.5 border-t border-white/10 text-[11px] text-sky-300 flex justify-between">
                      <span>扣減 ML 派息 (-{formatHKD(calculation.mlMonthlyInterestB, 0)})</span>
                      <strong>淨付 {formatHKD(calculation.netShareBAfterML, 0)}</strong>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                首期需準備：<strong className="text-white">{formatHKD(calculation.downPaymentAmount, 0)}</strong>（{settings.downPaymentPercent}%）｜全期總利息約：<strong className="text-white">{formatHKD(calculation.totalInterest, 0)}</strong>
              </div>
              <button
                onClick={openNewRecordModal}
                className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                一鍵記錄本月供款
              </button>
            </div>
          </section>

          <div className="grid lg:grid-cols-12 gap-6">
            {/* 左欄：按揭參數 */}
            <div className="lg:col-span-5 bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <div className="w-9 h-9 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800">1. 銀行與按揭參數</h2>
                  <p className="text-xs text-slate-500">修改任何數字會自動儲存並同步</p>
                </div>
              </div>

              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    承造按揭銀行名稱
                  </label>
                  <input
                    type="text"
                    value={settings.bankName || ''}
                    onChange={(e) => updateSettingField('bankName', e.target.value)}
                    placeholder="例如：滙豐 HSBC、中銀 BOCHK、東亞 BEA..."
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    {[
                      { name: '滙豐 HSBC', p: 5.0 },
                      { name: '中銀 BOCHK', p: 5.0 },
                      { name: '恒生 Hang Seng', p: 5.0 },
                      { name: '渣打 SC', p: 5.25 },
                      { name: '東亞 BEA', p: 5.25 }
                    ].map((preset) => (
                      <button
                        key={preset.name}
                        type="button"
                        onClick={() => {
                          updateSettingField('bankName', preset.name);
                          updateSettingField('primeRate', preset.p);
                        }}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                          settings.bankName === preset.name
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 hover:bg-slate-200 text-slate-600'
                        }`}
                      >
                        {preset.name} (P={preset.p}%)
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="flex justify-between text-xs font-semibold text-slate-600 mb-1.5">
                    <span>物業成交價 (HKD)</span>
                    <span className="text-emerald-700">{(settings.propertyPrice / 10000).toFixed(0)} 萬</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm">$</span>
                    <input
                      type="number"
                      step="10000"
                      value={settings.propertyPrice}
                      onChange={(e) => updateSettingField('propertyPrice', Number(e.target.value))}
                      className="w-full pl-8 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      首期比例 (%)
                    </label>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max="100"
                      value={settings.downPaymentPercent}
                      onChange={(e) => updateSettingField('downPaymentPercent', Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      按揭成數 / 貸款額
                    </label>
                    <div className="px-3.5 py-2.5 bg-emerald-50/70 border border-emerald-100 rounded-xl text-sm font-bold text-emerald-800 truncate">
                      {100 - settings.downPaymentPercent}% ({formatHKD(calculation.loanAmount, 0)})
                    </div>
                  </div>
                </div>

                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <TrendingDown className="w-4 h-4 text-emerald-700" />
                      <span className="text-xs font-bold text-emerald-950">
                        按揭利率模式
                      </span>
                    </div>
                    <div className="flex bg-white p-0.5 rounded-lg border border-emerald-200 text-xs">
                      <button
                        type="button"
                        onClick={() => updateSettingField('rateMode', 'hibor_cap')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                          settings.rateMode === 'hibor_cap'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        H按 + 鎖息上限
                      </button>
                      <button
                        type="button"
                        onClick={() => updateSettingField('rateMode', 'manual')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                          settings.rateMode === 'manual'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        手動固定息率
                      </button>
                    </div>
                  </div>

                  {settings.rateMode === 'hibor_cap' ? (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-emerald-100">
                        <div className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-800 block">
                            1個月 HIBOR 拆息
                          </span>
                          <span className="text-slate-400">
                            {settings.hiborUpdatedAt || '點擊右側更新最新拆息'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={fetchLatestHiborFromHKMA}
                          disabled={fetchingHibor}
                          className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold rounded-lg transition flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${fetchingHibor ? 'animate-spin' : ''}`} />
                          {fetchingHibor ? '查詢中...' : '更新今日拆息'}
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            1個月 HIBOR (%)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={settings.hibor1M}
                            onChange={(e) => updateSettingField('hibor1M', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            H按加幅 (+%)
                          </label>
                          <input
                            type="number"
                            step="0.05"
                            value={settings.hiborSpread}
                            onChange={(e) => updateSettingField('hiborSpread', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1 truncate">
                            {settings.bankName || '銀行'} P (%)
                          </label>
                          <input
                            type="number"
                            step="0.125"
                            value={settings.primeRate}
                            onChange={(e) => updateSettingField('primeRate', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            鎖息上限調整 (-%)
                          </label>
                          <input
                            type="number"
                            step="0.05"
                            value={settings.primeSpread}
                            onChange={(e) => updateSettingField('primeSpread', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                      </div>

                      <div className="bg-white rounded-xl p-3 border border-emerald-200/80 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            H按實計 ({settings.hibor1M}% + {settings.hiborSpread}%)：
                          </span>
                          <span
                            className={`font-bold ${
                              !calculation.isCapTriggered ? 'text-emerald-700' : 'text-slate-400 line-through'
                            }`}
                          >
                            {calculation.calculatedHiborRate.toFixed(2)}%
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            鎖息上限 ({settings.primeRate}% {settings.primeSpread >= 0 ? `+${settings.primeSpread}` : settings.primeSpread}%)：
                          </span>
                          <span
                            className={`font-bold ${
                              calculation.isCapTriggered ? 'text-emerald-700' : 'text-slate-600'
                            }`}
                          >
                            {calculation.calculatedCapRate.toFixed(2)}%
                          </span>
                        </div>
                        <div className="pt-1.5 border-t border-slate-100 flex items-center justify-between">
                          <span className="font-bold text-slate-800">最終生效供樓年利率：</span>
                          <span className="text-base font-extrabold text-emerald-700">
                            {calculation.effectiveAnnualRate.toFixed(2)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                        手動輸入按揭年利率 (%)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="20"
                        value={settings.interestRate}
                        onChange={(e) => updateSettingField('interestRate', Number(e.target.value))}
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      還款年期 (年)
                    </label>
                    <select
                      value={settings.loanTermYears}
                      onChange={(e) => updateSettingField('loanTermYears', Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    >
                      {[10, 15, 20, 25, 30].map((y) => (
                        <option key={y} value={y}>
                          {y} 年 ({y * 12} 期)
                        </option>
                      ))}
                    </select>
                  </div>

                  {calculation.ltvPct > 70 && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-2 text-xs">
                      <label className="inline-flex items-center gap-2 font-bold text-amber-950 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(settings.includeMipInLoan)}
                          onChange={(e) => updateSettingField('includeMipInLoan', e.target.checked)}
                          className="rounded text-emerald-600"
                        />
                        <span>將按揭保險費加借入貸款額 ({calculation.ltvPct}%按保)</span>
                      </label>
                      <div className="flex items-center justify-between text-amber-800">
                        <span>預估折實按保費 ({settings.mipDiscountPercent || 65}折)：</span>
                        <span className="font-bold">+{formatHKD(calculation.estimatedMipFee, 0)}</span>
                      </div>
                    </div>
                  )}

                  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-emerald-600" />
                        銀行回贈與獎賞設定
                      </span>
                      <span className="text-xs font-extrabold text-emerald-700">
                        共 {formatHKD(calculation.totalEstimatedRebate, 0)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          銀行回贈 (%)
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          value={settings.bankRebatePercent ?? 2.0}
                          onChange={(e) =>
                            updateSettingField('bankRebatePercent', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          額外獎賞 (%)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={settings.brokerBonusPercent ?? 0.32}
                          onChange={(e) =>
                            updateSettingField('brokerBonusPercent', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-semibold text-slate-500 mb-1">
                          固定現金 ($)
                        </label>
                        <input
                          type="number"
                          step="100"
                          min="0"
                          value={settings.fixedCashBonus ?? 300}
                          onChange={(e) =>
                            updateSettingField('fixedCashBonus', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <div className="bg-slate-50 rounded-2xl p-4 border border-slate-100 space-y-2">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-slate-600 font-medium">每月按揭供款</span>
                    <span className="font-bold text-slate-900 text-base">
                      {formatHKD(calculation.monthlyMortgage, 2)}
                    </span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-200 rounded-full overflow-hidden flex">
                    <div
                      className="bg-emerald-500 h-full"
                      style={{
                        width: `${
                          calculation.monthlyMortgage > 0
                            ? (calculation.firstMonthPrincipal / calculation.monthlyMortgage) * 100
                            : 50
                        }%`
                      }}
                    />
                    <div className="bg-amber-400 h-full flex-1" />
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 pt-0.5">
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-emerald-500" />
                      首期本金：{formatHKD(calculation.firstMonthPrincipal, 0)}
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="w-2 h-2 rounded-full bg-amber-400" />
                      首期利息：{formatHKD(calculation.firstMonthInterest, 0)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 右欄：固定雜費、情侶比例與 Mortgage Link */}
            <div className="lg:col-span-7 space-y-6">
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-blue-100 text-blue-700 rounded-xl flex items-center justify-center">
                      <ShieldCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-800">2. 其他固定房屋開支 (自動折算月費)</h2>
                      <p className="text-xs text-slate-500">管理費、差餉、地租、火險一併計入每月夾錢</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block">每月雜費總計</span>
                    <span className="font-bold text-blue-700 text-base">
                      {formatHKD(calculation.totalFixedExpenses, 1)}
                    </span>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">管理費 (每月)</label>
                      <span className="text-[11px] text-slate-400">月繳</span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        value={settings.expenses.managementFee}
                        onChange={(e) => updateSettingField('expenses.managementFee', Number(e.target.value))}
                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                      />
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">差餉</label>
                      <select
                        value={settings.expenses.ratesFreq}
                        onChange={(e) => updateSettingField('expenses.ratesFreq', e.target.value)}
                        className="text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-slate-600 font-medium"
                      >
                        <option value="quarterly">每季繳交 (÷3)</option>
                        <option value="monthly">每月金額</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          value={settings.expenses.ratesInput}
                          onChange={(e) => updateSettingField('expenses.ratesInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {settings.expenses.ratesFreq === 'quarterly' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.ratesMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">地租</label>
                      <select
                        value={settings.expenses.govRentFreq}
                        onChange={(e) => updateSettingField('expenses.govRentFreq', e.target.value)}
                        className="text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-slate-600 font-medium"
                      >
                        <option value="quarterly">每季繳交 (÷3)</option>
                        <option value="monthly">每月金額</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          value={settings.expenses.govRentInput}
                          onChange={(e) => updateSettingField('expenses.govRentInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {settings.expenses.govRentFreq === 'quarterly' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.govRentMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">火險</label>
                      <select
                        value={settings.expenses.fireInsuranceFreq}
                        onChange={(e) => updateSettingField('expenses.fireInsuranceFreq', e.target.value)}
                        className="text-[11px] bg-white border border-slate-200 rounded-lg px-2 py-0.5 text-slate-600 font-medium"
                      >
                        <option value="annually">每年保費 (÷12)</option>
                        <option value="monthly">每月金額</option>
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <div className="relative flex-1">
                        <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          value={settings.expenses.fireInsuranceInput}
                          onChange={(e) => updateSettingField('expenses.fireInsuranceInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {settings.expenses.fireInsuranceFreq === 'annually' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.fireInsMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="pt-2 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">其他自訂每月固定項目（如寬頻、家居保、水電煤）</span>
                    <button
                      type="button"
                      onClick={handleAddCustomExpense}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增項目
                    </button>
                  </div>

                  {(settings.expenses.customItems || []).map((item) => (
                    <div key={item.id} className="flex items-center gap-2">
                      <input
                        type="text"
                        value={item.name}
                        onChange={(e) => handleUpdateCustomExpense(item.id, 'name', e.target.value)}
                        placeholder="項目名稱"
                        className="flex-1 px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                      />
                      <div className="relative w-32">
                        <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                        <input
                          type="number"
                          value={item.amount}
                          onChange={(e) => handleUpdateCustomExpense(item.id, 'amount', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveCustomExpense(item.id)}
                        className="p-2 text-slate-400 hover:text-red-500 rounded-lg transition cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* 3. 情侶夾錢比例設定 */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-purple-100 text-purple-700 rounded-xl flex items-center justify-center">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-800">3. 情侶夾錢比例設定</h2>
                      <p className="text-xs text-slate-500">可自由修改稱呼及承擔百分比</p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-xl">
                    <input
                      type="checkbox"
                      checked={settings.splitConfig.separateSplits}
                      onChange={(e) => updateSettingField('splitConfig.separateSplits', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>供樓與雜費分開比例</span>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      成員 A 稱呼
                    </label>
                    <input
                      type="text"
                      value={settings.splitConfig.payerAName}
                      onChange={(e) => updateSettingField('splitConfig.payerAName', e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      成員 B 稱呼
                    </label>
                    <input
                      type="text"
                      value={settings.splitConfig.payerBName}
                      onChange={(e) => updateSettingField('splitConfig.payerBName', e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                    />
                  </div>
                </div>

                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-emerald-700">
                      {settings.splitConfig.payerAName}：{calculation.mortgagePctA}%
                    </span>
                    <span className="text-slate-500">
                      {settings.splitConfig.separateSplits ? '按揭供款比例' : '所有開支統一比例'}
                    </span>
                    <span className="text-sky-700">
                      {settings.splitConfig.payerBName}：{calculation.mortgagePctB}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={settings.splitConfig.mortgageSplitA}
                    onChange={(e) => updateSettingField('splitConfig.mortgageSplitA', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />

                  <div className="flex items-center justify-between gap-4 pt-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={settings.splitConfig.mortgageSplitA}
                        onChange={(e) =>
                          updateSettingField(
                            'splitConfig.mortgageSplitA',
                            Math.min(100, Math.max(0, Number(e.target.value)))
                          )
                        }
                        className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center text-sm font-bold text-emerald-700"
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {[50, 60, 70, 80].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateSettingField('splitConfig.mortgageSplitA', preset)}
                          className={`px-2 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            settings.splitConfig.mortgageSplitA === preset
                              ? 'bg-emerald-600 text-white'
                              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                          }`}
                        >
                          {preset}/{100 - preset}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={100 - settings.splitConfig.mortgageSplitA}
                        onChange={(e) =>
                          updateSettingField(
                            'splitConfig.mortgageSplitA',
                            100 - Math.min(100, Math.max(0, Number(e.target.value)))
                          )
                        }
                        className="w-16 px-2 py-1 bg-white border border-slate-200 rounded-lg text-center text-sm font-bold text-sky-700"
                      />
                      <span className="text-xs text-slate-500">%</span>
                    </div>
                  </div>
                </div>

                {settings.splitConfig.separateSplits && (
                  <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-700">
                        {settings.splitConfig.payerAName}：{calculation.expensePctA}%
                      </span>
                      <span className="text-blue-700">管理費、差餉、地租及火險比例</span>
                      <span className="text-sky-700">
                        {settings.splitConfig.payerBName}：{calculation.expensePctB}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={settings.splitConfig.expenseSplitA}
                      onChange={(e) => updateSettingField('splitConfig.expenseSplitA', Number(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {/* 4. Mortgage Link 每日/每月儲蓄計息機 */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-amber-100 text-amber-700 rounded-xl flex items-center justify-center">
                      <PiggyBank className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-800">4. Mortgage Link 儲蓄計息機</h2>
                      <p className="text-xs text-slate-500">
                        享同按息 <strong>{calculation.effectiveAnnualRate.toFixed(2)}%</strong> 活期派息（上限：{formatHKD(calculation.maxMortgageLinkCap, 0)}）
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block">每月合共派息</span>
                    <span className="font-extrabold text-emerald-700 text-base">
                      +{formatHKD(calculation.mlMonthlyInterestTotal, 0)} / 月
                    </span>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <label className="block text-xs font-bold text-slate-700 truncate">
                      {settings.splitConfig.payerAName} 放入存款 ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        step="10000"
                        min="0"
                        value={settings.mortgageLinkConfig?.depositA ?? 0}
                        onChange={(e) =>
                          updateSettingField('mortgageLinkConfig.depositA', Number(e.target.value))
                        }
                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                      <span>每月收息：+{formatHKD(calculation.mlMonthlyInterestA, 0)}</span>
                      <span className="text-emerald-700 font-bold">
                        淨供樓：{formatHKD(calculation.netShareAAfterML, 0)}
                      </span>
                    </div>
                  </div>

                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <label className="block text-xs font-bold text-slate-700 truncate">
                      {settings.splitConfig.payerBName} 放入存款 ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        step="10000"
                        min="0"
                        value={settings.mortgageLinkConfig?.depositB ?? 0}
                        onChange={(e) =>
                          updateSettingField('mortgageLinkConfig.depositB', Number(e.target.value))
                        }
                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-slate-500 pt-0.5">
                      <span>每月收息：+{formatHKD(calculation.mlMonthlyInterestB, 0)}</span>
                      <span className="text-sky-700 font-bold">
                        淨供樓：{formatHKD(calculation.netShareBAfterML, 0)}
                      </span>
                    </div>
                  </div>
                </div>

                {calculation.isOverCap && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-800 flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      兩人合計存款（{formatHKD(calculation.totalRawDeposit, 0)}）已超過貸款額 50% 上限（{formatHKD(calculation.maxMortgageLinkCap, 0)}），超出部分按一般活期計算。
                    </span>
                  </div>
                )}

                <div className="bg-emerald-50/70 border border-emerald-200/80 rounded-2xl p-4 grid grid-cols-3 gap-3 text-center">
                  <div>
                    <span className="text-[11px] text-slate-500 block">每日賺取高息</span>
                    <span className="text-sm sm:text-base font-extrabold text-emerald-700">
                      +{formatHKD(calculation.mlDailyInterestTotal, 1)} / 日
                    </span>
                  </div>
                  <div className="border-x border-emerald-200/70">
                    <span className="text-[11px] text-slate-500 block">每月派息抵銷</span>
                    <span className="text-sm sm:text-base font-extrabold text-emerald-700">
                      +{formatHKD(calculation.mlMonthlyInterestTotal, 0)} / 月
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] text-slate-500 block">扣息後淨總供款</span>
                    <span className="text-sm sm:text-base font-extrabold text-slate-900">
                      {formatHKD(calculation.netTotalOutflowAfterML, 0)} / 月
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 新手必讀教學區 */}
          <section className="bg-white rounded-3xl border border-slate-200 shadow-sm overflow-hidden">
            <button
              type="button"
              onClick={() => setShowGuide(!showGuide)}
              className="w-full px-6 py-4 bg-slate-900 text-white flex items-center justify-between gap-3 text-left cursor-pointer"
            >
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 bg-emerald-500/20 text-emerald-300 rounded-xl flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-sm sm:text-base">
                    新手必讀：H按、鎖息上限（P {settings.primeSpread >= 0 ? `+${settings.primeSpread}` : settings.primeSpread}%）、現金回贈及 Mortgage Link 點睇點計？
                  </h2>
                </div>
              </div>
              {showGuide ? (
                <ChevronUp className="w-5 h-5 text-slate-300 shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-slate-300 shrink-0" />
              )}
            </button>

            {showGuide && (
              <div className="p-6 space-y-4 text-xs text-slate-600 leading-relaxed">
                {hiborSourceNote && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-blue-800 flex items-center gap-2">
                    <Info className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{hiborSourceNote}</span>
                  </div>
                )}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5">
                    <div className="font-bold text-slate-900 text-sm">1. 點睇 H按 + 鎖息上限？</div>
                    <p>
                      系統會同時計算 <strong>1個月 HIBOR ({settings.hibor1M}%) + {settings.hiborSpread}% = {calculation.calculatedHiborRate.toFixed(2)}%</strong> 與 <strong>鎖息上限 ({settings.primeRate}% {settings.primeSpread >= 0 ? `+${settings.primeSpread}` : settings.primeSpread}% = {calculation.calculatedCapRate.toFixed(2)}%)</strong>，自動揀較低者作為生效利率。
                    </p>
                  </div>
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-1.5">
                    <div className="font-bold text-slate-900 text-sm">2. 現金回贈與 Mortgage Link 點計？</div>
                    <p>
                      按基本貸款額 <strong>{formatHKD(calculation.baseLoanAmount, 0)}</strong> 計算，預計合共回贈 <strong>{formatHKD(calculation.totalEstimatedRebate, 0)}</strong>；Mortgage Link 戶口最高可享貸款額 50%（<strong>{formatHKD(calculation.maxMortgageLinkCap, 0)}</strong>）同按息活期存款。
                    </p>
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      )}

      {/* ==========================================
          分頁二：首期與回贈對數
      ========================================== */}
      {activeTab === 'upfront' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          <section className="bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 rounded-3xl p-6 sm:p-8 text-white shadow-xl">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-xs text-emerald-300 font-medium">
                  <Scale className="w-3.5 h-3.5" />
                  <span>收樓首期・印花稅・律師裝修・銀行回贈對數</span>
                </div>
                <div className="text-3xl sm:text-4xl font-extrabold tracking-tight">
                  淨置業總成本：{formatHKD(upfrontSummary.netTotalCost, 0)}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs sm:text-sm text-slate-300 pt-1">
                  <span>
                    總支出：<strong className="text-white">{formatHKD(upfrontSummary.totalExpenses, 0)}</strong>
                  </span>
                  <span>•</span>
                  <span>
                    扣減總回贈：<strong className="text-emerald-300">-{formatHKD(upfrontSummary.totalRebates, 0)}</strong>
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:min-w-[440px]">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-300 truncate">
                    {settings.splitConfig.payerAName}
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>實際淨墊支：</span>
                    <strong className="text-white">{formatHKD(upfrontSummary.actualNetPaidA, 0)}</strong>
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>按比例應付：</span>
                    <strong className="text-white">{formatHKD(upfrontSummary.targetNetShareA, 0)}</strong>
                  </div>
                  <div className="pt-1.5 border-t border-white/10 flex justify-between items-center text-xs">
                    <span>結算差額：</span>
                    <span
                      className={`font-extrabold px-2 py-0.5 rounded-md ${
                        upfrontSummary.balanceA >= 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {upfrontSummary.balanceA >= 0
                        ? `出多咗 +${formatHKD(upfrontSummary.balanceA, 0)}`
                        : `出少咗 ${formatHKD(upfrontSummary.balanceA, 0)}`}
                    </span>
                  </div>
                </div>

                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 space-y-1.5">
                  <div className="text-xs font-bold text-sky-300 truncate">
                    {settings.splitConfig.payerBName}
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>實際淨墊支：</span>
                    <strong className="text-white">{formatHKD(upfrontSummary.actualNetPaidB, 0)}</strong>
                  </div>
                  <div className="flex justify-between text-xs text-slate-300">
                    <span>按比例應付：</span>
                    <strong className="text-white">{formatHKD(upfrontSummary.targetNetShareB, 0)}</strong>
                  </div>
                  <div className="pt-1.5 border-t border-white/10 flex justify-between items-center text-xs">
                    <span>結算差額：</span>
                    <span
                      className={`font-extrabold px-2 py-0.5 rounded-md ${
                        upfrontSummary.balanceB >= 0
                          ? 'bg-emerald-500/20 text-emerald-300'
                          : 'bg-amber-500/20 text-amber-300'
                      }`}
                    >
                      {upfrontSummary.balanceB >= 0
                        ? `出多咗 +${formatHKD(upfrontSummary.balanceB, 0)}`
                        : `出少咗 ${formatHKD(upfrontSummary.balanceB, 0)}`}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <ArrowLeftRight className="w-4 h-4 text-emerald-400 shrink-0" />
                {Math.abs(upfrontSummary.balanceA) < 1 ? (
                  <span className="text-emerald-300 font-bold">雙方出資與回贈分帳已完全扯平！</span>
                ) : upfrontSummary.balanceA > 0 ? (
                  <span>
                    找數建議：<strong className="text-sky-300">{settings.splitConfig.payerBName}</strong> 應補回{' '}
                    <strong className="text-emerald-300 text-base">{formatHKD(upfrontSummary.balanceA, 0)}</strong> 畀{' '}
                    <strong className="text-emerald-300">{settings.splitConfig.payerAName}</strong>
                  </span>
                ) : (
                  <span>
                    找數建議：<strong className="text-emerald-300">{settings.splitConfig.payerAName}</strong> 應補回{' '}
                    <strong className="text-sky-300 text-base">{formatHKD(upfrontSummary.balanceB, 0)}</strong> 畀{' '}
                    <strong className="text-sky-300">{settings.splitConfig.payerBName}</strong>
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleSyncEstimatedRebateToUpfront}
                className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              >
                <Gift className="w-3.5 h-3.5 text-emerald-300" />
                帶入計算機預估回贈 ({formatHKD(calculation.totalEstimatedRebate, 0)})
              </button>
            </div>
          </section>

          <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-bold text-slate-800 text-base sm:text-lg">
                  買樓一次性開支及回贈明細表
                </h2>
                <p className="text-xs text-slate-500">
                  所有修改均自動即時儲存至雲端
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleAddUpfrontItem('expense')}
                  className="px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  新增支出項目
                </button>
                <button
                  type="button"
                  onClick={() => handleAddUpfrontItem('rebate')}
                  className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5" />
                  新增回贈 / 退款
                </button>
              </div>
            </div>

            <div className="space-y-3">
              {(settings.upfrontItems || []).map((item) => {
                const isRebate = item.type === 'rebate';
                return (
                  <div
                    key={item.id}
                    className={`p-4 rounded-2xl border space-y-3 ${
                      isRebate
                        ? 'bg-emerald-50/50 border-emerald-200'
                        : 'bg-slate-50 border-slate-200/80'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                        <span
                          className={`px-2.5 py-1 rounded-lg text-[11px] font-bold shrink-0 ${
                            isRebate
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {isRebate ? '回贈 / 收入' : '買樓支出'}
                        </span>
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => handleUpdateUpfrontItem(item.id, 'name', e.target.value)}
                          className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-800"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => handleRemoveUpfrontItem(item.id)}
                        className="p-1.5 text-slate-400 hover:text-red-500 rounded-lg transition cursor-pointer"
                        title="刪除此項目"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          {isRebate ? '回贈總額 ($)' : '項目總金額 ($)'}
                        </label>
                        <input
                          type="number"
                          value={item.amount}
                          onChange={(e) =>
                            handleUpdateUpfrontItem(item.id, 'amount', Number(e.target.value))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1 truncate">
                          {settings.splitConfig.payerAName} {isRebate ? '代收 ($)' : '實付 ($)'}
                        </label>
                        <input
                          type="number"
                          value={item.paidByA}
                          onChange={(e) =>
                            handleUpdateUpfrontItem(item.id, 'paidByA', Number(e.target.value))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-emerald-700"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1 truncate">
                          {settings.splitConfig.payerBName} {isRebate ? '代收 ($)' : '實付 ($)'}
                        </label>
                        <input
                          type="number"
                          value={item.paidByB}
                          onChange={(e) =>
                            handleUpdateUpfrontItem(item.id, 'paidByB', Number(e.target.value))
                          }
                          className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold text-sky-700"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          應分攤比例 (A / B %)
                        </label>
                        <div className="flex items-center gap-1.5">
                          <input
                            type="number"
                            min="0"
                            max="100"
                            value={item.splitA}
                            onChange={(e) =>
                              handleUpdateUpfrontItem(
                                item.id,
                                'splitA',
                                Math.min(100, Math.max(0, Number(e.target.value)))
                              )
                            }
                            className="w-16 px-2 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-center"
                          />
                          <span className="text-xs text-slate-500">
                            / {100 - (Number(item.splitA) || 0)}%
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </main>
      )}

      {/* ==========================================
          分頁三：每月夾錢記錄
      ========================================== */}
      {activeTab === 'records' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500">累計已記錄總開支 ({cumulativeStats.count}期)</span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatHKD(cumulativeStats.totalRecorded, 0)}
              </div>
              <div className="text-xs text-slate-400 mt-1">
                按揭 {formatHKD(cumulativeStats.totalMortgagePaid, 0)} + 雜費 {formatHKD(cumulativeStats.totalFixedPaid, 0)}
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500">累計已還本金 vs 利息</span>
              <div className="text-2xl font-extrabold text-emerald-700 mt-1">
                {formatHKD(cumulativeStats.totalPrincipalPaid, 0)}
              </div>
              <div className="text-xs text-amber-600 mt-1">
                累計利息支出：{formatHKD(cumulativeStats.totalInterestPaid, 0)}
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 truncate block">
                {settings.splitConfig.payerAName} 累計已過數
              </span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatHKD(cumulativeStats.totalContributedA, 0)}
              </div>
              <div className="text-xs mt-1">
                {cumulativeStats.pendingAmountA > 0 ? (
                  <span className="text-amber-600 font-semibold">
                    待過數：{formatHKD(cumulativeStats.pendingAmountA, 0)}
                  </span>
                ) : (
                  <span className="text-emerald-600">全部期數已清繳</span>
                )}
              </div>
            </div>

            <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm">
              <span className="text-xs font-semibold text-slate-500 truncate block">
                {settings.splitConfig.payerBName} 累計已過數
              </span>
              <div className="text-2xl font-extrabold text-slate-900 mt-1">
                {formatHKD(cumulativeStats.totalContributedB, 0)}
              </div>
              <div className="text-xs mt-1">
                {cumulativeStats.pendingAmountB > 0 ? (
                  <span className="text-amber-600 font-semibold">
                    待過數：{formatHKD(cumulativeStats.pendingAmountB, 0)}
                  </span>
                ) : (
                  <span className="text-emerald-600">全部期數已清繳</span>
                )}
              </div>
            </div>
          </section>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-bold text-slate-800">每月夾錢與過數帳目</h2>
              {availableYears.length > 0 && (
                <select
                  value={filterYear}
                  onChange={(e) => setFilterYear(e.target.value)}
                  className="px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-xs font-semibold text-slate-700"
                >
                  <option value="ALL">全部年份 ({records.length})</option>
                  {availableYears.map((y) => (
                    <option key={y} value={y}>
                      {y} 年
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleExportRecordsCSV}
                className="px-3.5 py-2.5 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-xs sm:text-sm font-bold rounded-xl shadow-xs transition flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4 text-emerald-600" />
                匯出 Excel / CSV
              </button>
              <button
                onClick={openNewRecordModal}
                className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-bold rounded-xl shadow-sm transition flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                記錄新月份供款
              </button>
            </div>
          </div>

          {filteredRecords.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                <CalendarCheck className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-base font-bold text-slate-800">尚未有任何每月供款記錄</h3>
                <p className="text-xs text-slate-500">
                  點擊右上角「記錄新月份供款」，系統會自動帶入按揭金額、雜費及雙方夾錢比例。
                </p>
              </div>
              <button
                onClick={openNewRecordModal}
                className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold rounded-xl transition inline-flex items-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                立即新增第一筆記錄
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRecords.map((rec) => {
                const bothPaid = rec.paidA && rec.paidB;
                return (
                  <div
                    key={rec.id}
                    className={`bg-white rounded-3xl border transition shadow-sm overflow-hidden ${
                      bothPaid ? 'border-emerald-200' : 'border-slate-200'
                    }`}
                  >
                    <div className="p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
                      <div className="space-y-2">
                        <div className="flex items-center gap-3">
                          <span className="text-lg font-extrabold text-slate-900">
                            {rec.year} 年 {rec.month} 月
                          </span>
                          {bothPaid ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-100 text-emerald-700">
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              雙方已過數
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-700">
                              <Clock className="w-3.5 h-3.5" />
                              尚有一方未過數
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                          <span>
                            總開支：<strong className="text-slate-800 text-sm">{formatHKD(rec.totalAmount, 0)}</strong>
                          </span>
                          <span>•</span>
                          <span>按揭供款：{formatHKD(rec.mortgageAmount, 0)}</span>
                          <span>•</span>
                          <span>固定雜費：{formatHKD(rec.fixedExpenseAmount, 0)}</span>
                          {Number(rec.extraAdjustment) !== 0 && (
                            <>
                              <span>•</span>
                              <span className="text-blue-600 font-medium">
                                額外調整：{Number(rec.extraAdjustment) > 0 ? '+' : ''}
                                {formatHKD(rec.extraAdjustment, 0)}
                                {rec.adjustmentNote ? ` (${rec.adjustmentNote})` : ''}
                              </span>
                            </>
                          )}
                        </div>

                        {rec.remarks && (
                          <p className="text-xs text-slate-500 bg-slate-50 px-3 py-1.5 rounded-xl inline-block">
                            備註：{rec.remarks}
                          </p>
                        )}
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        <button
                          onClick={() => handleTogglePaymentStatus(rec, 'paidA')}
                          className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between gap-4 min-w-[200px] cursor-pointer ${
                            rec.paidA
                              ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                              <span>{rec.payerAName}</span>
                              <span className="text-[11px] bg-white px-1.5 py-0.2 rounded border border-slate-200">
                                {rec.mortgagePctA}%
                              </span>
                            </div>
                            <div className="text-base font-extrabold mt-0.5">
                              {formatHKD(rec.shareA, 0)}
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {rec.paidA ? (
                                <span className="text-emerald-700 font-semibold">已過數 ✓</span>
                              ) : (
                                <span className="text-amber-600 font-medium">點擊標記已過數</span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              rec.paidA
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border-2 border-slate-300 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </div>
                        </button>

                        <button
                          onClick={() => handleTogglePaymentStatus(rec, 'paidB')}
                          className={`p-3.5 rounded-2xl border text-left transition flex items-center justify-between gap-4 min-w-[200px] cursor-pointer ${
                            rec.paidB
                              ? 'bg-emerald-50/80 border-emerald-300 text-emerald-950'
                              : 'bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-800'
                          }`}
                        >
                          <div>
                            <div className="text-xs font-semibold text-slate-500 flex items-center gap-1.5">
                              <span>{rec.payerBName}</span>
                              <span className="text-[11px] bg-white px-1.5 py-0.2 rounded border border-slate-200">
                                {100 - Number(rec.mortgagePctA)}%
                              </span>
                            </div>
                            <div className="text-base font-extrabold mt-0.5">
                              {formatHKD(rec.shareB, 0)}
                            </div>
                            <div className="text-[11px] mt-0.5">
                              {rec.paidB ? (
                                <span className="text-emerald-700 font-semibold">已過數 ✓</span>
                              ) : (
                                <span className="text-amber-600 font-medium">點擊標記已過數</span>
                              )}
                            </div>
                          </div>
                          <div
                            className={`w-8 h-8 rounded-full flex items-center justify-center shrink-0 ${
                              rec.paidB
                                ? 'bg-emerald-600 text-white'
                                : 'bg-white border-2 border-slate-300 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </div>
                        </button>

                        {confirmDeleteId === rec.id ? (
                          <div className="flex items-center gap-1 self-end sm:self-center">
                            <button
                              onClick={() => handleDeleteRecord(rec.id)}
                              className="px-2.5 py-1.5 bg-red-600 text-white text-xs font-bold rounded-lg cursor-pointer"
                            >
                              確認刪除
                            </button>
                            <button
                              onClick={() => setConfirmDeleteId(null)}
                              className="px-2 py-1.5 bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg cursor-pointer"
                            >
                              取消
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(rec.id)}
                            className="p-2 text-slate-400 hover:text-red-500 rounded-xl transition self-end sm:self-center cursor-pointer"
                            title="刪除此記錄"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </main>
      )}

      {/* ==========================================
          彈出視窗：新增每月供款記錄 Modal
      ========================================== */}
      {showRecordModal && recordDraft && draftTotals && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-lg w-full shadow-2xl border border-slate-100 overflow-hidden my-8">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">記錄每月供款與夾錢明細</h3>
              </div>
              <button
                onClick={() => setShowRecordModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateRecord} className="p-6 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">年份</label>
                  <input
                    type="number"
                    min="2000"
                    max="2099"
                    value={recordDraft.year}
                    onChange={(e) => setRecordDraft({ ...recordDraft, year: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">月份</label>
                  <select
                    value={recordDraft.month}
                    onChange={(e) => setRecordDraft({ ...recordDraft, month: Number(e.target.value) })}
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-bold"
                  >
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        {m} 月
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    當月按揭供款 ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordDraft.mortgageAmount}
                    onChange={(e) =>
                      setRecordDraft({ ...recordDraft, mortgageAmount: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    固定雜費總計 ($)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={recordDraft.fixedExpenseAmount}
                    onChange={(e) =>
                      setRecordDraft({ ...recordDraft, fixedExpenseAmount: Number(e.target.value) })
                    }
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    本月額外開支調整 ($)
                  </label>
                  <input
                    type="number"
                    step="1"
                    value={recordDraft.extraAdjustment}
                    onChange={(e) =>
                      setRecordDraft({ ...recordDraft, extraAdjustment: Number(e.target.value) })
                    }
                    placeholder="0"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    調整原因 (選填)
                  </label>
                  <input
                    type="text"
                    value={recordDraft.adjustmentNote}
                    onChange={(e) =>
                      setRecordDraft({ ...recordDraft, adjustmentNote: e.target.value })
                    }
                    placeholder="如：冷氣清洗、水電費"
                    className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                  />
                </div>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 space-y-2.5">
                <div className="flex justify-between items-center text-sm font-bold text-emerald-950">
                  <span>本月合共應付總額</span>
                  <span className="text-lg">{formatHKD(draftTotals.total, 0)}</span>
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1 border-t border-emerald-200/70">
                  <label className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-emerald-200 cursor-pointer">
                    <div>
                      <span className="text-xs text-slate-500 block">{recordDraft.payerAName}</span>
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatHKD(draftTotals.shareA, 0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <input
                        type="checkbox"
                        checked={recordDraft.paidA}
                        onChange={(e) => setRecordDraft({ ...recordDraft, paidA: e.target.checked })}
                        className="rounded text-emerald-600"
                      />
                      <span>已過數</span>
                    </div>
                  </label>

                  <label className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-emerald-200 cursor-pointer">
                    <div>
                      <span className="text-xs text-slate-500 block">{recordDraft.payerBName}</span>
                      <span className="text-sm font-extrabold text-slate-900">
                        {formatHKD(draftTotals.shareB, 0)}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 text-xs font-semibold text-emerald-700">
                      <input
                        type="checkbox"
                        checked={recordDraft.paidB}
                        onChange={(e) => setRecordDraft({ ...recordDraft, paidB: e.target.checked })}
                        className="rounded text-emerald-600"
                      />
                      <span>已過數</span>
                    </div>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">備註 (選填)</label>
                <input
                  type="text"
                  value={recordDraft.remarks}
                  onChange={(e) => setRecordDraft({ ...recordDraft, remarks: e.target.value })}
                  placeholder="例如：已從聯名戶口自動轉帳扣數"
                  className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowRecordModal(false)}
                  className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold rounded-xl cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={submittingRecord}
                  className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-sm transition cursor-pointer"
                >
                  {submittingRecord ? '儲存中...' : '確認並儲存記錄'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==========================================
          彈出視窗：更改專屬密碼 Modal
      ========================================== */}
      {showChangePinModal && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full shadow-2xl border border-slate-100 overflow-hidden">
            <div className="bg-slate-900 text-white px-6 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-emerald-400" />
                <h3 className="font-bold text-base">更改專屬解鎖密碼</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowChangePinModal(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveNewPasscode} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                  設定新密碼（至少 4 位數字，預設為 1001）
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  value={newPinInput}
                  onChange={(e) => setNewPinInput(e.target.value)}
                  placeholder="例如：1001"
                  className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-center text-xl font-extrabold tracking-widest text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  required
                />
                <p className="text-[11px] text-slate-400 mt-1.5">
                  儲存後會即時同步至雲端，下次雙方打開帳本時均需輸入新密碼。
                </p>
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setShowChangePinModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-xs transition cursor-pointer"
                >
                  確認更改密碼
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
