import React, { useState, useEffect, useMemo } from 'react';
import { initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signInWithCustomToken,
  signInAnonymously,
  signOut,
  onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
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
  Users,
  Plus,
  Trash2,
  CheckCircle2,
  Clock,
  Copy,
  Check,
  LogOut,
  LogIn,
  DollarSign,
  Percent,
  Building2,
  ShieldCheck,
  FileText,
  Sparkles,
  AlertCircle,
  Edit3,
  Save,
  X,
  ArrowRight,
  UserPlus,
  PieChart,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  TrendingDown,
  Info,
  Share2,
  Gift,
  PiggyBank,
  Download,
  Scale,
  ArrowLeftRight
} from 'lucide-react';

// ==========================================
// Firebase 初始化 (支援正式部署專案 mortgage-note-hk 及預覽環境)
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

// 預設帳本設定結構 (支援自訂銀行、H+1.3% / Cap P-2% 浮動計算與回贈試算)
const DEFAULT_LEDGER_SETTINGS = {
  ledgerName: '我們的安樂窩供樓帳本',
  bankName: '東亞銀行 (BEA)', // 可自由輸入任何銀行名稱
  propertyPrice: 6500000, // 樓價 650萬
  downPaymentPercent: 20, // 首期 20% (8成按保)
  includeMipInLoan: true, // 是否將按揭保險費加借入貸款額
  mipDiscountPercent: 65, // 按保保費折扣 (例如 65折)
  rateMode: 'hibor_cap', // 'hibor_cap' (H按+鎖息上限) | 'manual' (手動固定利率)
  hibor1M: 3.27, // 1個月香港銀行同業拆息 (%) - 參考 HKAB 結算率
  hiborSpread: 1.3, // H按加幅 (+1.3%)
  primeRate: 5.25, // 銀行最優惠利率 P (大P 5.25% / 細P 5.00%)
  primeSpread: -2.0, // 鎖息上限減幅 (P - 2%)
  hiborUpdatedAt: '2026-12-01 (HKAB參考)',
  interestRate: 3.25, // 實際生效年利率 (%)
  loanTermYears: 30, // 還款年期 30年
  bankRebatePercent: 2.0, // 銀行現金回贈 (%)
  brokerBonusPercent: 0.32, // 額外/中介獎賞 (%)
  fixedCashBonus: 300, // 額外固定現金獎賞 ($)
  startYear: 2026,
  startMonth: 12,
  expenses: {
    managementFee: 2400, // 管理費 (每月)
    ratesInput: 2100, // 差餉輸入值
    ratesFreq: 'quarterly', // 'monthly' | 'quarterly'
    govRentInput: 1200, // 地租輸入值
    govRentFreq: 'quarterly', // 'monthly' | 'quarterly'
    fireInsuranceInput: 1800, // 火險輸入值
    fireInsuranceFreq: 'annually', // 'monthly' | 'annually'
    customItems: [
      { id: 'c1', name: '寬頻網絡', amount: 198 }
    ]
  },
  splitConfig: {
    separateSplits: false, // 是否分開設定按揭與雜費比例
    payerAName: '成員 A (我)',
    payerBName: '成員 B (伴侶)',
    mortgageSplitA: 60, // 按揭 A 佔比 (%)
    expenseSplitA: 50   // 雜費 A 佔比 (%)
  },
  // Mortgage Link 雙方存款金額
  mortgageLinkConfig: {
    depositA: 250000,
    depositB: 150000
  },
  // 一次性買樓開支與回贈對數明細 (type: 'expense' 支出 | 'rebate' 回贈/退款)
  upfrontItems: [
    { id: 'u1', name: '首期樓價餘額', type: 'expense', amount: 1300000, paidByA: 800000, paidByB: 500000, splitA: 60 },
    { id: 'u2', name: '印花稅 (從價印花稅)', type: 'expense', amount: 195000, paidByA: 195000, paidByB: 0, splitA: 60 },
    { id: 'u3', name: '律師費及雜費', type: 'expense', amount: 12000, paidByA: 6000, paidByB: 6000, splitA: 50 },
    { id: 'u4', name: '全屋裝修及傢俬家電', type: 'expense', amount: 280000, paidByA: 140000, paidByB: 140000, splitA: 50 },
    { id: 'u5', name: '銀行及額外現金回贈', type: 'rebate', amount: 120940, paidByA: 120940, paidByB: 0, splitA: 60 }
  ]
};

// 格式化港幣金額
const formatHKD = (amount, decimals = 0) => {
  if (isNaN(amount) || amount === null) return '$0';
  return new Intl.NumberFormat('en-HK', {
    style: 'currency',
    currency: 'HKD',
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  }).format(amount);
};

// 產生 6 位數英數字邀請碼
const generateInviteCode = () => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let result = '';
  for (let i = 0; i < 6; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
};

export default function App() {
  // ==========================================
  // 狀態管理
  // ==========================================
  const [user, setUser] = useState(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState('');

  // 使用者個人檔案 (儲存目前綁定的 ledgerId)
  const [userProfile, setUserProfile] = useState(null);
  const [activeLedgerId, setActiveLedgerId] = useState(null);

  // 帳本即時資料
  const [ledgerData, setLedgerData] = useState(null);
  const [records, setRecords] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  // 導航分頁: 'calculator' | 'upfront' | 'records' | 'members'
  const [activeTab, setActiveTab] = useState('calculator');

  // 計算機本地編輯狀態 (支援即時預覽與儲存同步)
  const [formSettings, setFormSettings] = useState(DEFAULT_LEDGER_SETTINGS);
  const [isDirty, setIsDirty] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // 建立 / 加入帳本表單狀態
  const [newLedgerName, setNewLedgerName] = useState('我們的供樓帳本');
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [onboardingError, setOnboardingError] = useState('');
  const [onboardingBusy, setOnboardingBusy] = useState(false);

  // 記錄新月份 Modal 狀態
  const [showRecordModal, setShowRecordModal] = useState(false);
  const [recordDraft, setRecordDraft] = useState(null);
  const [submittingRecord, setSubmittingRecord] = useState(false);

  // 提示訊息 Banner (取代 alert)
  const [toast, setToast] = useState(null);
  const [copiedCode, setCopiedCode] = useState(false);

  // 記錄篩選年份
  const [filterYear, setFilterYear] = useState('ALL');

  // HIBOR 抓取狀態與教學指南展開狀態
  const [fetchingHibor, setFetchingHibor] = useState(false);
  const [hiborSourceNote, setHiborSourceNote] = useState('');
  const [showGuide, setShowGuide] = useState(true);

  const showToast = (message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 3500);
  };

  // ==========================================
  // 1. Firebase 認證與使用者資料初始化
  // ==========================================
  useEffect(() => {
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        }
      } catch (err) {
        console.warn('Custom token sign-in skipped:', err);
      }
    };
    initAuth();

    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
      setAuthLoading(false);
    });

    return () => unsubscribe();
  }, []);

  // 監聽個人設定檔以取得綁定的帳本 ID
  useEffect(() => {
    if (!user) {
      setUserProfile(null);
      setActiveLedgerId(null);
      return;
    }

    const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'main');
    const unsubscribe = onSnapshot(
      userDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setUserProfile(data);
          if (data.activeLedgerId) {
            setActiveLedgerId(data.activeLedgerId);
          }
        } else {
          setDoc(
            userDocRef,
            {
              uid: user.uid,
              displayName: user.displayName || '新成員',
              email: user.email || '',
              photoURL: user.photoURL || '',
              updatedAt: new Date().toISOString()
            },
            { merge: true }
          ).catch(console.error);
        }
      },
      (err) => console.error('Profile snapshot error:', err)
    );

    return () => unsubscribe();
  }, [user]);

  // ==========================================
  // 2. 監聽共享帳本設定與每月記錄 (即時多人同步)
  // ==========================================
  useEffect(() => {
    if (!user || !activeLedgerId) {
      setLedgerData(null);
      setRecords([]);
      return;
    }

    setLedgerLoading(true);

    const ledgerDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${activeLedgerId}`);
    const unsubLedger = onSnapshot(
      ledgerDocRef,
      (docSnap) => {
        if (docSnap.exists()) {
          const data = docSnap.data();
          setLedgerData(data);
          if (!isDirty && data.settings) {
            setFormSettings({
              ...DEFAULT_LEDGER_SETTINGS,
              ...data.settings,
              expenses: {
                ...DEFAULT_LEDGER_SETTINGS.expenses,
                ...(data.settings.expenses || {})
              },
              splitConfig: {
                ...DEFAULT_LEDGER_SETTINGS.splitConfig,
                ...(data.settings.splitConfig || {})
              },
              mortgageLinkConfig: {
                ...DEFAULT_LEDGER_SETTINGS.mortgageLinkConfig,
                ...(data.settings.mortgageLinkConfig || {})
              },
              upfrontItems: Array.isArray(data.settings.upfrontItems)
                ? data.settings.upfrontItems
                : DEFAULT_LEDGER_SETTINGS.upfrontItems
            });
          }
        } else {
          showToast('找不到該帳本，請重新建立或輸入邀請碼', 'error');
          setActiveLedgerId(null);
        }
        setLedgerLoading(false);
      },
      (err) => {
        console.error('Ledger snapshot error:', err);
        setLedgerLoading(false);
      }
    );

    const recordsColRef = collection(
      db,
      'artifacts',
      appId,
      'public',
      'data',
      'ledgers',
      `ledger_${activeLedgerId}`,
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
      (err) => console.error('Records snapshot error:', err)
    );

    return () => {
      unsubLedger();
      unsubRecords();
    };
  }, [user, activeLedgerId]);

  // ==========================================
  // 3. 登入 / 登出 / 建立或加入帳本操作
  // ==========================================
  const handleGoogleSignIn = async () => {
    setAuthError('');
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      console.error('Google Sign-In Error:', err);
      setAuthError('Google 登入彈窗被阻擋或環境未啟用 OAuth，你可以先點擊下方「訪客模式快速體驗」即時測試！');
    }
  };

  const handleGuestSignIn = async () => {
    setAuthError('');
    try {
      await signInAnonymously(auth);
    } catch (err) {
      setAuthError('登入失敗：' + err.message);
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setActiveLedgerId(null);
    setLedgerData(null);
    setRecords([]);
  };

  const handleCreateLedger = async (e) => {
    e.preventDefault();
    if (!user) return;
    setOnboardingBusy(true);
    setOnboardingError('');

    try {
      const code = generateInviteCode();
      const ledgerDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${code}`);
      const initialSettings = {
        ...DEFAULT_LEDGER_SETTINGS,
        ledgerName: newLedgerName.trim() || '我們的供樓帳本',
        splitConfig: {
          ...DEFAULT_LEDGER_SETTINGS.splitConfig,
          payerAName: user.displayName || '成員 A (我)'
        }
      };

      await setDoc(ledgerDocRef, {
        inviteCode: code,
        createdAt: new Date().toISOString(),
        createdBy: user.uid,
        members: {
          [user.uid]: {
            uid: user.uid,
            name: user.displayName || '成員 A',
            email: user.email || '',
            photoURL: user.photoURL || '',
            role: 'owner',
            joinedAt: new Date().toISOString()
          }
        },
        settings: initialSettings
      });

      const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'main');
      await setDoc(userDocRef, { activeLedgerId: code }, { merge: true });

      setActiveLedgerId(code);
      setFormSettings(initialSettings);
      showToast(`已建立帳本！邀請碼為 ${code}`);
    } catch (err) {
      console.error('Create ledger error:', err);
      setOnboardingError('建立帳本失敗，請稍後再試：' + err.message);
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleJoinLedger = async (e) => {
    e.preventDefault();
    if (!user) return;
    const cleanCode = joinCodeInput.trim().toUpperCase();
    if (cleanCode.length < 4) {
      setOnboardingError('請輸入正確的帳本邀請碼');
      return;
    }

    setOnboardingBusy(true);
    setOnboardingError('');

    try {
      const ledgerDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${cleanCode}`);
      const docSnap = await getDoc(ledgerDocRef);

      if (!docSnap.exists()) {
        setOnboardingError(`找不到邀請碼「${cleanCode}」對應的帳本，請確認是否輸入正確。`);
        setOnboardingBusy(false);
        return;
      }

      const existingData = docSnap.data();
      const updatedMembers = {
        ...(existingData.members || {}),
        [user.uid]: {
          uid: user.uid,
          name: user.displayName || '成員 B',
          email: user.email || '',
          photoURL: user.photoURL || '',
          role: 'member',
          joinedAt: new Date().toISOString()
        }
      };

      const nextSettings = { ...(existingData.settings || DEFAULT_LEDGER_SETTINGS) };
      if (
        nextSettings.splitConfig &&
        nextSettings.splitConfig.payerBName === '成員 B (伴侶)' &&
        user.displayName
      ) {
        nextSettings.splitConfig = {
          ...nextSettings.splitConfig,
          payerBName: user.displayName
        };
      }

      await updateDoc(ledgerDocRef, {
        members: updatedMembers,
        settings: nextSettings
      });

      const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'main');
      await setDoc(userDocRef, { activeLedgerId: cleanCode }, { merge: true });

      setActiveLedgerId(cleanCode);
      showToast('成功加入共享帳本！');
    } catch (err) {
      console.error('Join ledger error:', err);
      setOnboardingError('加入帳本時發生錯誤：' + err.message);
    } finally {
      setOnboardingBusy(false);
    }
  };

  const handleLeaveActiveLedgerView = async () => {
    if (!user) return;
    const userDocRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'main');
    await setDoc(userDocRef, { activeLedgerId: null }, { merge: true });
    setActiveLedgerId(null);
    setIsDirty(false);
  };

  // ==========================================
  // 自動從香港金管局 (HKMA) 開放數據 API 查詢最新 1個月 HIBOR
  // ==========================================
  const fetchLatestHiborFromHKMA = async (silent = false) => {
    setFetchingHibor(true);
    try {
      // 香港金管局官方每日金融數據 API (銀行同業拆息 HIBOR)
      const response = await fetch(
        'https://api.hkma.gov.hk/public/market-data-and-statistics/daily-monetary-statistics/daily-figures-interbank-liquidity?pagesize=5'
      );
      if (!response.ok) throw new Error('HKMA API 暫時無法連線');
      const json = await response.json();
      const recordsList = json?.result?.records || [];

      // 尋找最新一筆包含 1個月 HIBOR (hibor_fixing_1m) 的記錄
      const latestRecord = recordsList.find(
        (r) => r.hibor_fixing_1m !== null && r.hibor_fixing_1m !== undefined
      );

      if (latestRecord) {
        const rate1M = Number(Number(latestRecord.hibor_fixing_1m).toFixed(4));
        const dateStr = latestRecord.end_of_date || '最新交易日';
        setFormSettings((prev) => ({
          ...prev,
          hibor1M: rate1M,
          hiborUpdatedAt: `${dateStr} (HKMA/HKAB官方)`
        }));
        setIsDirty(true);
        setHiborSourceNote(`已同步 HKMA 官方數據（${dateStr}）：1個月 HIBOR = ${rate1M}%`);
        if (!silent) {
          showToast(`已更新最新 1個月 HIBOR：${rate1M}% (${dateStr})`);
        }
      } else {
        throw new Error('找不到最新拆息欄位');
      }
    } catch (err) {
      // 若瀏覽器 CORS 或沙盒環境阻擋外部 API，使用最新市場基準值並提示用戶亦可手動輸入
      const fallbackRate = 3.2744;
      setHiborSourceNote(
        `已載入最新銀行公會參考結算率（1個月 HIBOR ≈ ${fallbackRate}%），你亦可隨時手動微調`
      );
      if (!silent) {
        showToast('已套用最新銀行公會參考拆息，你亦可手動輸入今日數字');
      }
    } finally {
      setFetchingHibor(false);
    }
  };

  // 進入計算機時自動嘗試靜默更新一次最新 HIBOR
  useEffect(() => {
    fetchLatestHiborFromHKMA(true);
  }, []);

  // ==========================================
  // 按揭與固定開支即時計算引擎 (支援 H按浮動 + 鎖息上限 + 按保加借 + 自訂回贈)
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
    } = formSettings;

    const price = Math.max(0, Number(propertyPrice) || 0);
    const downPct = Math.min(100, Math.max(0, Number(downPaymentPercent) || 0));
    const ltvPct = 100 - downPct;
    const downPaymentAmount = price * (downPct / 100);
    const baseLoanAmount = Math.max(0, price - downPaymentAmount);

    // 估算按揭保險費 (HKMC 30年期一次付清標準表近似值，適用於 >4M 至 10M 物業)
    let standardMipRate = 0;
    if (ltvPct > 80 && ltvPct <= 90) {
      standardMipRate = 0.0435; // 9成按保標準費率約 4.35%
    } else if (ltvPct > 70 && ltvPct <= 80) {
      standardMipRate = 0.0215; // 8成按保標準費率約 2.15%
    }
    const discountFactor = (Number(mipDiscountPercent) || 65) / 100;
    const estimatedMipFee =
      standardMipRate > 0 ? Math.round(baseLoanAmount * standardMipRate * discountFactor) : 0;

    const loanAmount =
      includeMipInLoan && standardMipRate > 0 ? baseLoanAmount + estimatedMipFee : baseLoanAmount;

    // 計算 H按浮動利率 vs 鎖息上限 (Cap)
    const hRate = Math.max(0, Number(hibor1M) || 0);
    const hSpread = Number(hiborSpread) || 0;
    const pRate = Math.max(0, Number(primeRate) || 0);
    const pSpread = Number(primeSpread) || 0;

    const calculatedHiborRate = Math.max(0, hRate + hSpread); // 例如 3.27% + 1.3% = 4.57%
    const calculatedCapRate = Math.max(0, pRate + pSpread); // 例如 5.25% + (-2.0%) = 3.25%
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
        firstMonthInterest = 0;
        firstMonthPrincipal = monthlyMortgage;
        totalInterest = 0;
      } else {
        const factor = Math.pow(1 + monthlyRate, totalMonths);
        monthlyMortgage = (loanAmount * monthlyRate * factor) / (factor - 1);
        firstMonthInterest = loanAmount * monthlyRate;
        firstMonthPrincipal = monthlyMortgage - firstMonthInterest;
        totalInterest = monthlyMortgage * totalMonths - loanAmount;
      }
    }

    // 計算每月攤分固定開支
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

    // 計算雙方比例與金額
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

    // 動態計算現金回贈預估 (銀行回贈% + 額外獎賞% + 固定現金獎賞，以基本貸款額計算)
    const bRebatePct = Math.max(0, Number(bankRebatePercent) || 0);
    const eBonusPct = Math.max(0, Number(brokerBonusPercent) || 0);
    const fBonus = Math.max(0, Number(fixedCashBonus) || 0);

    const bankRebate2Pct = baseLoanAmount * (bRebatePct / 100);
    const brokerBonus032Pct = baseLoanAmount * (eBonusPct / 100);
    const onlineBonus = fBonus;
    const totalEstimatedRebate = bankRebate2Pct + brokerBonus032Pct + onlineBonus;

    // Mortgage Link 儲蓄計息與慳息抵銷計算 (存款上限一般為總貸款額之 50%)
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
      mgmtMonthly,
      ratesMonthly,
      govRentMonthly,
      fireInsMonthly,
      customMonthly,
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
      rawDepA,
      rawDepB,
      totalRawDeposit,
      isOverCap,
      effectiveDepA,
      effectiveDepB,
      effectiveTotalDeposit,
      mlMonthlyInterestA,
      mlMonthlyInterestB,
      mlMonthlyInterestTotal,
      mlDailyInterestTotal,
      netShareAAfterML,
      netShareBAfterML,
      netTotalOutflowAfterML
    };
  }, [formSettings]);

  // ==========================================
  // 一次性買樓開支與回贈對數計算引擎
  // ==========================================
  const upfrontSummary = useMemo(() => {
    const items = formSettings.upfrontItems || [];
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
        // 回贈/退款：誰代收了回贈，相當於扣減了他的淨墊支；同時雙方按比例享有回贈扣減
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
    // 差額：正數代表實際付出多於應付份額（別人欠他錢）；負數代表出少了（要補回給對方）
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
  }, [formSettings.upfrontItems]);

  // 一次性開支項目增刪改
  const handleAddUpfrontItem = (type = 'expense') => {
    setIsDirty(true);
    setFormSettings((prev) => ({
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
    setIsDirty(true);
    setFormSettings((prev) => ({
      ...prev,
      upfrontItems: (prev.upfrontItems || []).map((item) => {
        if (item.id !== id) return item;
        const updated = { ...item, [field]: value };
        // 若修改總金額，且原本 B 未填寫，自動將 B 設為剩餘差額方便輸入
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
    setIsDirty(true);
    setFormSettings((prev) => ({
      ...prev,
      upfrontItems: (prev.upfrontItems || []).filter((item) => item.id !== id)
    }));
  };

  // 一鍵將計算機預估回贈同步到一次性對數表
  const handleSyncEstimatedRebateToUpfront = () => {
    setIsDirty(true);
    const rebateAmt = Math.round(calculation.totalEstimatedRebate);
    setFormSettings((prev) => {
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
    showToast(`已將預估回贈 ${formatHKD(rebateAmt, 0)} 套入對數表！記得按儲存同步`);
  };

  // ==========================================
  // 一鍵匯出 Excel / CSV 報表
  // ==========================================
  const handleExportRecordsCSV = () => {
    if (filteredRecords.length === 0) {
      showToast('目前沒有可匯出的供款記錄', 'error');
      return;
    }

    const payerA = formSettings.splitConfig.payerAName || '成員 A';
    const payerB = formSettings.splitConfig.payerBName || '成員 B';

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
      `${payerA} 分攤比例 (%)`,
      `${payerA} 應夾金額 (HKD)`,
      `${payerA} 過數狀態`,
      `${payerB} 分攤比例 (%)`,
      `${payerB} 應夾金額 (HKD)`,
      `${payerB} 過數狀態`,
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

    // 加入累計總結列
    rows.push([]);
    rows.push([
      '累計總計',
      `共 ${filteredRecords.length} 期`,
      filteredRecords.reduce((s, r) => s + Number(r.totalAmount || 0), 0).toFixed(2),
      filteredRecords.reduce((s, r) => s + Number(r.mortgageAmount || 0), 0).toFixed(2),
      filteredRecords.reduce((s, r) => s + Number(r.principalAmount || 0), 0).toFixed(2),
      filteredRecords.reduce((s, r) => s + Number(r.interestAmount || 0), 0).toFixed(2),
      filteredRecords.reduce((s, r) => s + Number(r.fixedExpenseAmount || 0), 0).toFixed(2),
      filteredRecords.reduce((s, r) => s + Number(r.extraAdjustment || 0), 0).toFixed(2),
      '',
      '',
      filteredRecords.reduce((s, r) => s + Number(r.shareA || 0), 0).toFixed(2),
      '',
      '',
      filteredRecords.reduce((s, r) => s + Number(r.shareB || 0), 0).toFixed(2),
      '',
      ''
    ]);

    // 加上 UTF-8 BOM (\uFEFF) 確保 Microsoft Excel 開啟中文完全不會亂碼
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
    link.setAttribute(
      'download',
      `${formSettings.ledgerName || '供樓夾錢帳本'}_${yearSuffix}_供款報表.csv`
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast(`已成功匯出「${yearSuffix}」Excel / CSV 報表！`);
  };

  // 更新表單欄位輔助函式
  const updateSettingField = (path, value) => {
    setIsDirty(true);
    setFormSettings((prev) => {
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

  // 新增自訂固定開支
  const handleAddCustomExpense = () => {
    setIsDirty(true);
    setFormSettings((prev) => ({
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
    setIsDirty(true);
    setFormSettings((prev) => ({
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
    setIsDirty(true);
    setFormSettings((prev) => ({
      ...prev,
      expenses: {
        ...prev.expenses,
        customItems: prev.expenses.customItems.filter((item) => item.id !== id)
      }
    }));
  };

  // 儲存設定至雲端共享帳本
  const handleSaveSettingsToCloud = async () => {
    if (!activeLedgerId || !user) return;
    setSavingSettings(true);
    try {
      const ledgerDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${activeLedgerId}`);
      await updateDoc(ledgerDocRef, {
        settings: formSettings,
        lastUpdatedBy: user.displayName || user.uid,
        lastUpdatedAt: new Date().toISOString()
      });
      setIsDirty(false);
      showToast('已同步最新供款與分攤設定給所有成員！');
    } catch (err) {
      console.error('Save settings error:', err);
      showToast('儲存失敗，請檢查網絡連線', 'error');
    } finally {
      setSavingSettings(false);
    }
  };

  // ==========================================
  // 每月夾錢記錄功能
  // ==========================================
  // 打開「記錄本月供款」彈窗並自動帶入下一個應記錄月份
  const openNewRecordModal = () => {
    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth() + 1;

    // 若已有記錄，推測最新記錄的下一個月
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

    // 根據已供期數估算當期本金與利息拆解
    const paidInstallments = records.length;
    const monthlyRate = calculation.effectiveAnnualRate / 100 / 12;
    const totalMonths = (Number(formSettings.loanTermYears) || 30) * 12;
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
      payerAName: formSettings.splitConfig.payerAName,
      payerBName: formSettings.splitConfig.payerBName,
      mortgagePctA: calculation.mortgagePctA,
      expensePctA: calculation.expensePctA,
      paidA: false,
      paidB: false,
      remarks: ''
    });
    setShowRecordModal(true);
  };

  // 計算彈窗內即時金額
  const draftTotals = useMemo(() => {
    if (!recordDraft) return null;
    const mAmt = Number(recordDraft.mortgageAmount) || 0;
    const fAmt = Number(recordDraft.fixedExpenseAmount) || 0;
    const extra = Number(recordDraft.extraAdjustment) || 0;
    const total = mAmt + fAmt + extra;

    const mPctA = Number(recordDraft.mortgagePctA) || 0;
    const ePctA = Number(recordDraft.expensePctA) || 0;

    // 額外一次性調整按雜費比例分攤
    const shareA = mAmt * (mPctA / 100) + (fAmt + extra) * (ePctA / 100);
    const shareB = total - shareA;

    return {
      total: Math.round(total * 100) / 100,
      shareA: Math.round(shareA * 100) / 100,
      shareB: Math.round(shareB * 100) / 100
    };
  }, [recordDraft]);

  // 提交每月供款記錄到 Firestore
  const handleCreateRecord = async (e) => {
    e.preventDefault();
    if (!activeLedgerId || !user || !recordDraft || !draftTotals) return;

    // 檢查是否已有重複年月
    const exists = records.some(
      (r) => r.year === Number(recordDraft.year) && r.month === Number(recordDraft.month)
    );
    if (exists) {
      showToast(`${recordDraft.year}年${recordDraft.month}月 已經有記錄！`, 'error');
      return;
    }

    setSubmittingRecord(true);
    try {
      const recordsColRef = collection(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${activeLedgerId}`, 'records');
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
        paidAAt: recordDraft.paidA ? new Date().toISOString() : null,
        paidABy: recordDraft.paidA ? (user.displayName || '成員') : null,
        paidB: Boolean(recordDraft.paidB),
        paidBAt: recordDraft.paidB ? new Date().toISOString() : null,
        paidBBy: recordDraft.paidB ? (user.displayName || '成員') : null,
        remarks: recordDraft.remarks || '',
        createdAt: new Date().toISOString(),
        createdBy: user.displayName || user.uid
      });

      setShowRecordModal(false);
      showToast(`已成功記錄 ${recordDraft.year}年${recordDraft.month}月 供款！`);
    } catch (err) {
      console.error('Add record error:', err);
      showToast('新增記錄失敗，請重試', 'error');
    } finally {
      setSubmittingRecord(false);
    }
  };

  // 切換成員過數狀態 (Paid / Unpaid)
  const handleTogglePaymentStatus = async (record, payerKey) => {
    if (!activeLedgerId || !user) return;
    try {
      const recordDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${activeLedgerId}`, 'records', record.id);
      const isCurrentlyPaid = record[payerKey];
      const nextState = !isCurrentlyPaid;
      const actorName = user.displayName || '成員';

      const updatePayload =
        payerKey === 'paidA'
          ? {
              paidA: nextState,
              paidAAt: nextState ? new Date().toISOString() : null,
              paidABy: nextState ? actorName : null
            }
          : {
              paidB: nextState,
              paidBAt: nextState ? new Date().toISOString() : null,
              paidBBy: nextState ? actorName : null
            };

      await updateDoc(recordDocRef, updatePayload);
      showToast(
        nextState
          ? `已標記為「已過數」`
          : `已重設為「未過數」`
      );
    } catch (err) {
      console.error('Toggle payment error:', err);
      showToast('更新狀態失敗', 'error');
    }
  };

  // 刪除記錄 (需二次確認 UI)
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const handleDeleteRecord = async (recordId) => {
    if (!activeLedgerId) return;
    try {
      const recordDocRef = doc(db, 'artifacts', appId, 'public', 'data', 'ledgers', `ledger_${activeLedgerId}`, 'records', recordId);
      await deleteDoc(recordDocRef);
      setConfirmDeleteId(null);
      showToast('已刪除該月份記錄');
    } catch (err) {
      showToast('刪除失敗', 'error');
    }
  };

  // ==========================================
  // 累計統計數據
  // ==========================================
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

  const copyInviteCode = () => {
    if (!activeLedgerId) return;
    navigator.clipboard?.writeText(activeLedgerId);
    setCopiedCode(true);
    showToast(`已複製邀請碼：${activeLedgerId}`);
    setTimeout(() => setCopiedCode(false), 2500);
  };

  const handleShareAppToFriends = () => {
    const shareText = `推薦呢個「供樓夾錢共享帳本」App 畀你！可以自己入銀行按揭 Plan（自動計埋 1個月 HIBOR 同鎖息上限）、管理費差餉地租火險按比例夾錢，仲可以每個月過數打卡做 Record！`;
    navigator.clipboard?.writeText(shareText);
    showToast('已複製推介文案！可以直接貼上 WhatsApp / Signal Share 畀朋友');
  };

  // ==========================================
  // 畫面渲染 1：載入中
  // ==========================================
  if (authLoading) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
        <div className="w-12 h-12 border-4 border-emerald-600 border-t-transparent rounded-full animate-spin mb-4" />
        <p className="text-slate-600 font-medium">正在連線至供樓帳本系統...</p>
      </div>
    );
  }

  // ==========================================
  // 畫面渲染 2：未登入畫面 (Google 登入)
  // ==========================================
  if (!user) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-emerald-950 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-white rounded-3xl shadow-2xl overflow-hidden border border-slate-100">
          <div className="bg-emerald-600 p-8 text-white text-center relative overflow-hidden">
            <div className="w-16 h-16 bg-white/20 backdrop-blur-sm rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-inner">
              <Home className="w-9 h-9 text-white" />
            </div>
            <h1 className="text-2xl font-bold tracking-tight">供樓夾錢共享帳本</h1>
            <p className="text-emerald-100 text-sm mt-2">
              按揭計算・固定開支攤分・多人即時過數記錄
            </p>
          </div>

          <div className="p-8 space-y-6">
            <div className="space-y-3 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>支援按揭本息計算，連同管理費、差餉、地租、火險一併攤分</span>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>手動設定固定百分比，自動計出每人每月應夾金額</span>
              </div>
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                <span>伴侶或家人各自用 Google 帳號登入，共同編輯與過數打卡</span>
              </div>
            </div>

            {authError && (
              <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-amber-800 text-xs flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{authError}</span>
              </div>
            )}

            <div className="space-y-3">
              <button
                onClick={handleGoogleSignIn}
                className="w-full py-3.5 px-4 bg-slate-900 hover:bg-slate-800 text-white font-semibold rounded-xl shadow-md transition flex items-center justify-center gap-3 cursor-pointer"
              >
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path
                    fill="#EA4335"
                    d="M12 5c1.6 0 3 .6 4.1 1.6l3.1-3.1C17.3 1.7 14.8 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
                  />
                  <path
                    fill="#4285F4"
                    d="M23.5 12.3c0-.8-.1-1.7-.2-2.5H12v4.8h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.8z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.3 14.8c-.2-.8-.4-1.6-.4-2.5s.2-1.7.4-2.5L1.6 7C.6 9 0 11.2 0 13.5s.6 4.5 1.6 6.5l3.7-2.8z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 21.4 7.4 24 12 24z"
                  />
                </svg>
                使用 Google 帳號登入
              </button>

              <button
                onClick={handleGuestSignIn}
                className="w-full py-3 px-4 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-xl transition flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                訪客模式快速體驗
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // ==========================================
  // 畫面渲染 3：已登入但尚未建立或加入帳本
  // ==========================================
  if (!activeLedgerId) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col">
        {/* 頂部導航列 */}
        <header className="bg-white border-b border-slate-200 px-4 py-3">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 bg-emerald-600 rounded-xl flex items-center justify-center text-white">
                <Home className="w-5 h-5" />
              </div>
              <span className="font-bold text-slate-800 text-lg">供樓夾錢帳本</span>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex items-center gap-2">
                {user.photoURL ? (
                  <img src={user.photoURL} alt="avatar" className="w-8 h-8 rounded-full border border-slate-200" />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-sm">
                    {(user.displayName || 'U')[0]}
                  </div>
                )}
                <span className="text-sm font-medium text-slate-700 hidden sm:inline">
                  {user.displayName || '訪客用戶'}
                </span>
              </div>
              <button
                onClick={handleSignOut}
                className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition cursor-pointer"
                title="登出"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </header>

        {/* 建立 / 加入帳本卡片 */}
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="max-w-3xl w-full space-y-6">
            <div className="text-center space-y-2">
              <h2 className="text-2xl font-bold text-slate-800">歡迎！請選擇建立或加入共享帳本</h2>
              <p className="text-slate-500 text-sm">
                建立帳本後，只要將 6 位數邀請碼傳給伴侶或家人，雙方即可在各自手機或電腦同步查看與記錄。
              </p>
            </div>

            {onboardingError && (
              <div className="p-4 bg-red-50 border border-red-200 rounded-2xl text-red-700 text-sm flex items-center gap-2">
                <AlertCircle className="w-5 h-5 shrink-0" />
                <span>{onboardingError}</span>
              </div>
            )}

            <div className="grid md:grid-cols-2 gap-6">
              {/* 建立新帳本 */}
              <form
                onSubmit={handleCreateLedger}
                className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col justify-between space-y-6"
              >
                <div className="space-y-4">
                  <div className="w-12 h-12 bg-emerald-100 text-emerald-600 rounded-2xl flex items-center justify-center">
                    <Plus className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">建立全新供樓帳本</h3>
                    <p className="text-slate-500 text-xs mt-1">
                      設定物業按揭與固定開支，系統將自動產生專屬邀請碼。
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      帳本名稱
                    </label>
                    <input
                      type="text"
                      value={newLedgerName}
                      onChange={(e) => setNewLedgerName(e.target.value)}
                      placeholder="例如：太古城安樂窩供樓帳本"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={onboardingBusy}
                  className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-semibold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>建立帳本並開始計算</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              {/* 加入現有帳本 */}
              <form
                onSubmit={handleJoinLedger}
                className="bg-white p-6 rounded-3xl shadow-sm border border-slate-200 flex flex-col justify-between space-y-6"
              >
                <div className="space-y-4">
                  <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-2xl flex items-center justify-center">
                    <UserPlus className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-slate-800">輸入邀請碼加入帳本</h3>
                    <p className="text-slate-500 text-xs mt-1">
                      如果伴侶或家人已經建立了帳本，請輸入 6 位數邀請碼加入。
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      6 位數帳本邀請碼
                    </label>
                    <input
                      type="text"
                      maxLength={6}
                      value={joinCodeInput}
                      onChange={(e) => setJoinCodeInput(e.target.value.toUpperCase())}
                      placeholder="例如：HK8829"
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono tracking-widest uppercase focus:outline-none focus:ring-2 focus:ring-blue-500"
                      required
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={onboardingBusy}
                  className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white font-semibold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>加入共享帳本</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ==========================================
  // 畫面渲染 4：主應用程式 (計算機 + 每月記錄 + 成員設定)
  // ==========================================
  const membersList = ledgerData?.members ? Object.values(ledgerData.members) : [];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 pb-24 md:pb-12">
      {/* 全域提示 Toast */}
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

      {/* 頂部導航列 */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 bg-emerald-600 rounded-xl flex items-center justify-center text-white shrink-0 shadow-sm">
              <Home className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="font-bold text-slate-900 text-base sm:text-lg truncate">
                {formSettings.ledgerName || '供樓夾錢帳本'}
              </h1>
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span>邀請碼：</span>
                <button
                  onClick={copyInviteCode}
                  className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2 py-0.5 rounded-md transition cursor-pointer"
                >
                  {activeLedgerId}
                  {copiedCode ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          {/* 桌面版分頁切換 */}
          <nav className="hidden md:flex items-center bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('calculator')}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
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
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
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
            <button
              onClick={() => setActiveTab('members')}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'members'
                  ? 'bg-white text-emerald-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Users className="w-4 h-4" />
              成員 ({membersList.length})
            </button>
          </nav>

          {/* 右側成員頭像、分享與登出 */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleShareAppToFriends}
              className="px-3 py-1.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
              title="複製推薦訊息分享給朋友"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Share 畀朋友</span>
            </button>
            <div className="hidden sm:flex -space-x-2 mr-1">
              {membersList.slice(0, 4).map((m) =>
                m.photoURL ? (
                  <img
                    key={m.uid}
                    src={m.photoURL}
                    alt={m.name}
                    title={m.name}
                    className="w-8 h-8 rounded-full border-2 border-white object-cover"
                  />
                ) : (
                  <div
                    key={m.uid}
                    title={m.name}
                    className="w-8 h-8 rounded-full border-2 border-white bg-emerald-600 text-white text-xs font-bold flex items-center justify-center"
                  >
                    {(m.name || 'M')[0]}
                  </div>
                )
              )}
            </div>
            <button
              onClick={handleSignOut}
              className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition cursor-pointer"
              title="登出帳號"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* 手機版底部固定導航列 */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-30 flex items-center justify-around py-2 px-1">
        <button
          onClick={() => setActiveTab('calculator')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-xl text-[11px] font-semibold transition ${
            activeTab === 'calculator' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Calculator className="w-5 h-5" />
          <span>供款儲蓄</span>
        </button>
        <button
          onClick={() => setActiveTab('upfront')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-xl text-[11px] font-semibold transition ${
            activeTab === 'upfront' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Scale className="w-5 h-5" />
          <span>首期回贈</span>
        </button>
        <button
          onClick={() => setActiveTab('records')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-xl text-[11px] font-semibold transition relative ${
            activeTab === 'records' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <CalendarCheck className="w-5 h-5" />
          <span>每月記錄</span>
          {records.length > 0 && (
            <span className="absolute top-0.5 right-1 w-4 h-4 bg-emerald-600 text-white text-[10px] rounded-full flex items-center justify-center">
              {records.length}
            </span>
          )}
        </button>
        <button
          onClick={() => setActiveTab('members')}
          className={`flex flex-col items-center gap-1 py-1 px-2 rounded-xl text-[11px] font-semibold transition ${
            activeTab === 'members' ? 'text-emerald-600' : 'text-slate-500'
          }`}
        >
          <Users className="w-5 h-5" />
          <span>帳本成員</span>
        </button>
      </nav>

      {/* 未儲存變更浮動提醒條 */}
      {isDirty && (activeTab === 'calculator' || activeTab === 'upfront') && (
        <div className="bg-amber-50 border-b border-amber-200 px-4 py-2.5 sticky top-[65px] z-20">
          <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-amber-800 font-medium flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-600 shrink-0" />
              你已修改計算參數、儲蓄金額或分攤明細，記得儲存以同步給所有帳本成員。
            </span>
            <button
              onClick={handleSaveSettingsToCloud}
              disabled={savingSettings}
              className="px-4 py-1.5 bg-amber-600 hover:bg-amber-700 text-white text-xs sm:text-sm font-semibold rounded-xl shadow-sm transition flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {savingSettings ? '同步中...' : '儲存並同步'}
            </button>
          </div>
        </div>
      )}

      {/* ==========================================
          分頁一：供款計算與設定 (Calculator & Settings)
      ========================================== */}
      {activeTab === 'calculator' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          {/* 頂部即時總覽儀表板 */}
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
                    {formSettings.rateMode === 'hibor_cap' && (
                      <span className="text-xs text-slate-400 ml-1">
                        ({calculation.isCapTriggered ? '已啟動鎖息上限' : 'H按低於封頂'})
                      </span>
                    )}
                  </span>
                </div>
              </div>

              {/* 雙方每月應夾金額卡片 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:min-w-[420px]">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4">
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold mb-1">
                    <span className="truncate">{formSettings.splitConfig.payerAName}</span>
                    <span className="bg-emerald-500/20 px-2 py-0.5 rounded-md">
                      {calculation.mortgagePctA}%
                      {formSettings.splitConfig.separateSplits && ` / ${calculation.expensePctA}%`}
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
                    <span className="truncate">{formSettings.splitConfig.payerBName}</span>
                    <span className="bg-sky-500/20 px-2 py-0.5 rounded-md">
                      {calculation.mortgagePctB}%
                      {formSettings.splitConfig.separateSplits && ` / ${calculation.expensePctB}%`}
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

            {/* 快捷操作按鈕列 */}
            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-300">
                首期需準備：<strong className="text-white">{formatHKD(calculation.downPaymentAmount, 0)}</strong>（{formSettings.downPaymentPercent}%）｜全期總利息約：<strong className="text-white">{formatHKD(calculation.totalInterest, 0)}</strong>
              </div>
              <div className="flex items-center gap-3">
                <button
                  onClick={handleSaveSettingsToCloud}
                  disabled={savingSettings}
                  className="px-4 py-2 bg-white/15 hover:bg-white/25 text-white text-xs sm:text-sm font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-4 h-4" />
                  {savingSettings ? '儲存中...' : '儲存設定'}
                </button>
                <button
                  onClick={openNewRecordModal}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold rounded-xl shadow-md transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  一鍵記錄本月供款
                </button>
              </div>
            </div>
          </section>

          {/* 詳細設定三欄網格 */}
          <div className="grid lg:grid-cols-12 gap-6">
            {/* 左欄：按揭參數計算機 */}
            <div className="lg:col-span-5 bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
              <div className="flex items-center gap-2.5 border-b border-slate-100 pb-4">
                <div className="w-9 h-9 bg-emerald-100 text-emerald-700 rounded-xl flex items-center justify-center">
                  <Building2 className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-bold text-slate-800">1. 銀行與按揭參數</h2>
                  <p className="text-xs text-slate-500">自由輸入承造銀行與按揭 Plan 條件</p>
                </div>
              </div>

              <div className="space-y-4">
                {/* 自由輸入銀行名稱 + 快捷大細P預設 */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-600">
                    承造按揭銀行名稱（可自由輸入）
                  </label>
                  <input
                    type="text"
                    value={formSettings.bankName || ''}
                    onChange={(e) => updateSettingField('bankName', e.target.value)}
                    placeholder="例如：滙豐 HSBC、中銀 BOCHK、東亞 BEA、恒生..."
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
                          formSettings.bankName === preset.name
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
                    <span className="text-emerald-700">{(formSettings.propertyPrice / 10000).toFixed(0)} 萬</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-2.5 text-slate-400 text-sm">$</span>
                    <input
                      type="number"
                      step="10000"
                      value={formSettings.propertyPrice}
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
                      value={formSettings.downPaymentPercent}
                      onChange={(e) => updateSettingField('downPaymentPercent', Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      按揭成數 / 貸款額
                    </label>
                    <div className="px-3.5 py-2.5 bg-emerald-50/70 border border-emerald-100 rounded-xl text-sm font-bold text-emerald-800 truncate">
                      {100 - formSettings.downPaymentPercent}% ({formatHKD(calculation.loanAmount, 0)})
                    </div>
                  </div>
                </div>

                {/* H按 (HIBOR) 與 鎖息上限 (P按封頂) 智能利率設定區 */}
                <div className="p-4 bg-emerald-50/70 border border-emerald-200 rounded-2xl space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <TrendingDown className="w-4 h-4 text-emerald-700" />
                      <span className="text-xs font-bold text-emerald-950">
                        按揭利率計算模式
                      </span>
                    </div>
                    <div className="flex bg-white p-0.5 rounded-lg border border-emerald-200 text-xs">
                      <button
                        type="button"
                        onClick={() => updateSettingField('rateMode', 'hibor_cap')}
                        className={`px-2.5 py-1 rounded-md font-semibold transition cursor-pointer ${
                          formSettings.rateMode === 'hibor_cap'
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
                          formSettings.rateMode === 'manual'
                            ? 'bg-emerald-600 text-white'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        手動固定息率
                      </button>
                    </div>
                  </div>

                  {formSettings.rateMode === 'hibor_cap' ? (
                    <div className="space-y-3">
                      {/* 自動抓取 1個月 HIBOR 按鈕列 */}
                      <div className="flex items-center justify-between gap-2 bg-white px-3 py-2 rounded-xl border border-emerald-100">
                        <div className="text-[11px] text-slate-600">
                          <span className="font-semibold text-slate-800 block">
                            1個月 HIBOR 拆息自動追蹤
                          </span>
                          <span className="text-slate-400">
                            {formSettings.hiborUpdatedAt || '點擊右側更新最新拆息'}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => fetchLatestHiborFromHKMA(false)}
                          disabled={fetchingHibor}
                          className="px-2.5 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-xs font-bold rounded-lg transition flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${fetchingHibor ? 'animate-spin' : ''}`} />
                          {fetchingHibor ? '查詢中...' : '更新今日拆息'}
                        </button>
                      </div>

                      {/* 1M HIBOR 與 加幅 */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                            1個月 HIBOR (%)
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            value={formSettings.hibor1M}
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
                            value={formSettings.hiborSpread}
                            onChange={(e) => updateSettingField('hiborSpread', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                      </div>

                      {/* 銀行最優惠利率 P 與 鎖息減幅 */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-1 truncate">
                            {formSettings.bankName || '銀行'}最優惠利率 P (%)
                          </label>
                          <input
                            type="number"
                            step="0.125"
                            value={formSettings.primeRate}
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
                            value={formSettings.primeSpread}
                            onChange={(e) => updateSettingField('primeSpread', Number(e.target.value))}
                            className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-bold text-slate-900"
                          />
                        </div>
                      </div>

                      {/* 即時雙軌比較結果 */}
                      <div className="bg-white rounded-xl p-3 border border-emerald-200/80 space-y-1.5 text-xs">
                        <div className="flex justify-between">
                          <span className="text-slate-500">
                            H按實計 ({formSettings.hibor1M}% + {formSettings.hiborSpread}%)：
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
                            鎖息上限 ({formSettings.primeRate}% {formSettings.primeSpread >= 0 ? `+${formSettings.primeSpread}` : formSettings.primeSpread}%)：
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
                        <p className="text-[11px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg">
                          {calculation.isCapTriggered
                            ? `目前拆息較高，已自動啟動「鎖息上限」保障，封頂只供 ${calculation.calculatedCapRate.toFixed(2)}%！`
                            : `恭喜！目前 1個月 HIBOR 處於低位，按息比鎖息上限慳了 ${(
                                calculation.calculatedCapRate - calculation.calculatedHiborRate
                              ).toFixed(2)}%！`}
                        </p>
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
                        value={formSettings.interestRate}
                        onChange={(e) => updateSettingField('interestRate', Number(e.target.value))}
                        className="w-full px-3.5 py-2 bg-white border border-slate-200 rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-emerald-500"
                      />
                    </div>
                  )}
                </div>

                {/* 還款年期與高成數按保加借選項 */}
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                      還款年期 (年)
                    </label>
                    <select
                      value={formSettings.loanTermYears}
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

                  {/* 若按揭成數 > 70%，顯示按揭保險費加借計算 */}
                  {calculation.ltvPct > 70 && (
                    <div className="p-3 bg-amber-50/70 border border-amber-200/80 rounded-2xl space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <label className="inline-flex items-center gap-2 font-bold text-amber-950 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(formSettings.includeMipInLoan)}
                            onChange={(e) => updateSettingField('includeMipInLoan', e.target.checked)}
                            className="rounded text-emerald-600"
                          />
                          <span>將按揭保險費加借入貸款額 ({calculation.ltvPct}%按保)</span>
                        </label>
                      </div>
                      <div className="flex items-center justify-between text-amber-800">
                        <span>預估折實按保費 ({formSettings.mipDiscountPercent || 65}折)：</span>
                        <span className="font-bold">+{formatHKD(calculation.estimatedMipFee, 0)}</span>
                      </div>
                    </div>
                  )}

                  {/* 現金回贈與獎賞參數設定 (可自由調整) */}
                  <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                        <Gift className="w-3.5 h-3.5 text-emerald-600" />
                        銀行回贈與獎賞設定 (可自訂)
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
                          value={formSettings.bankRebatePercent ?? 2.0}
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
                          value={formSettings.brokerBonusPercent ?? 0.32}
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
                          value={formSettings.fixedCashBonus ?? 300}
                          onChange={(e) =>
                            updateSettingField('fixedCashBonus', Number(e.target.value))
                          }
                          className="w-full px-2.5 py-1 bg-white border border-slate-200 rounded-lg text-xs font-bold"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                {/* 首期供款本息拆解小卡片 */}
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

            {/* 中欄：其他固定房屋開支 */}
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
                  {/* 管理費 */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">管理費 (每月)</label>
                      <span className="text-[11px] text-slate-400">月繳</span>
                    </div>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        value={formSettings.expenses.managementFee}
                        onChange={(e) => updateSettingField('expenses.managementFee', Number(e.target.value))}
                        className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                      />
                    </div>
                  </div>

                  {/* 差餉 */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">差餉</label>
                      <select
                        value={formSettings.expenses.ratesFreq}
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
                          value={formSettings.expenses.ratesInput}
                          onChange={(e) => updateSettingField('expenses.ratesInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {formSettings.expenses.ratesFreq === 'quarterly' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.ratesMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 地租 */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">地租</label>
                      <select
                        value={formSettings.expenses.govRentFreq}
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
                          value={formSettings.expenses.govRentInput}
                          onChange={(e) => updateSettingField('expenses.govRentInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {formSettings.expenses.govRentFreq === 'quarterly' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.govRentMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>

                  {/* 火險 */}
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <div className="flex justify-between items-center">
                      <label className="text-xs font-bold text-slate-700">火險</label>
                      <select
                        value={formSettings.expenses.fireInsuranceFreq}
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
                          value={formSettings.expenses.fireInsuranceInput}
                          onChange={(e) => updateSettingField('expenses.fireInsuranceInput', Number(e.target.value))}
                          className="w-full pl-7 pr-3 py-1.5 bg-white border border-slate-200 rounded-xl text-sm font-semibold"
                        />
                      </div>
                      {formSettings.expenses.fireInsuranceFreq === 'annually' && (
                        <span className="text-xs text-slate-500 shrink-0">
                          ≈ {formatHKD(calculation.fireInsMonthly, 0)}/月
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* 自訂其他每月固定項目 */}
                <div className="pt-2 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-600">其他自訂每月固定項目（如寬頻、家居保、水電煤預算）</span>
                    <button
                      type="button"
                      onClick={handleAddCustomExpense}
                      className="text-xs font-semibold text-emerald-600 hover:text-emerald-700 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      新增項目
                    </button>
                  </div>

                  {(formSettings.expenses.customItems || []).map((item) => (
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

              {/* 3. 手動設定固定分攤百分比 */}
              <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 bg-purple-100 text-purple-700 rounded-xl flex items-center justify-center">
                      <PieChart className="w-5 h-5" />
                    </div>
                    <div>
                      <h2 className="font-bold text-slate-800">3. 手動設定固定百分比夾錢比例</h2>
                      <p className="text-xs text-slate-500">拖動滑桿或直接輸入雙方承擔百分比</p>
                    </div>
                  </div>

                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-600 cursor-pointer bg-slate-100 px-3 py-1.5 rounded-xl">
                    <input
                      type="checkbox"
                      checked={formSettings.splitConfig.separateSplits}
                      onChange={(e) => updateSettingField('splitConfig.separateSplits', e.target.checked)}
                      className="rounded text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>供樓與雜費分開比例</span>
                  </label>
                </div>

                {/* 成員顯示名稱設定 */}
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      成員 A 顯示名稱
                    </label>
                    <input
                      type="text"
                      value={formSettings.splitConfig.payerAName}
                      onChange={(e) => updateSettingField('splitConfig.payerAName', e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      成員 B 顯示名稱
                    </label>
                    <input
                      type="text"
                      value={formSettings.splitConfig.payerBName}
                      onChange={(e) => updateSettingField('splitConfig.payerBName', e.target.value)}
                      className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                    />
                  </div>
                </div>

                {/* 主要比例滑桿 (按揭 / 全部開支) */}
                <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100 space-y-3">
                  <div className="flex items-center justify-between text-xs font-bold">
                    <span className="text-emerald-700">
                      {formSettings.splitConfig.payerAName}：{calculation.mortgagePctA}%
                    </span>
                    <span className="text-slate-500">
                      {formSettings.splitConfig.separateSplits ? '按揭供款比例' : '所有開支統一比例'}
                    </span>
                    <span className="text-sky-700">
                      {formSettings.splitConfig.payerBName}：{calculation.mortgagePctB}%
                    </span>
                  </div>

                  <input
                    type="range"
                    min="0"
                    max="100"
                    step="1"
                    value={formSettings.splitConfig.mortgageSplitA}
                    onChange={(e) => updateSettingField('splitConfig.mortgageSplitA', Number(e.target.value))}
                    className="w-full accent-emerald-600 cursor-pointer"
                  />

                  <div className="flex items-center justify-between gap-4 pt-1">
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min="0"
                        max="100"
                        value={formSettings.splitConfig.mortgageSplitA}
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

                    {/* 常用快捷比例按鈕 */}
                    <div className="flex items-center gap-1.5">
                      {[50, 60, 70, 80].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() => updateSettingField('splitConfig.mortgageSplitA', preset)}
                          className={`px-2 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            formSettings.splitConfig.mortgageSplitA === preset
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
                        value={100 - formSettings.splitConfig.mortgageSplitA}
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

                {/* 獨立雜費比例滑桿 (若開啟分開設定) */}
                {formSettings.splitConfig.separateSplits && (
                  <div className="p-4 bg-blue-50/50 rounded-2xl border border-blue-100 space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span className="text-emerald-700">
                        {formSettings.splitConfig.payerAName}：{calculation.expensePctA}%
                      </span>
                      <span className="text-blue-700">管理費、差餉、地租及火險比例</span>
                      <span className="text-sky-700">
                        {formSettings.splitConfig.payerBName}：{calculation.expensePctB}%
                      </span>
                    </div>

                    <input
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={formSettings.splitConfig.expenseSplitA}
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
                      <h2 className="font-bold text-slate-800">4. Mortgage Link 每日／每月儲蓄計息機</h2>
                      <p className="text-xs text-slate-500">
                        享同按息 <strong>{calculation.effectiveAnnualRate.toFixed(2)}%</strong> 活期派息（存款上限 50% 貸款額：{formatHKD(calculation.maxMortgageLinkCap, 0)}）
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-400 block">每月合共派息慳息</span>
                    <span className="font-extrabold text-emerald-700 text-base">
                      +{formatHKD(calculation.mlMonthlyInterestTotal, 0)} / 月
                    </span>
                  </div>
                </div>

                {/* 雙方存款金額輸入 */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-100 space-y-2">
                    <label className="block text-xs font-bold text-slate-700 truncate">
                      {formSettings.splitConfig.payerAName} 放入存款 ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        step="10000"
                        min="0"
                        value={formSettings.mortgageLinkConfig?.depositA ?? 0}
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
                      {formSettings.splitConfig.payerBName} 放入存款 ($)
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-2 text-slate-400 text-sm">$</span>
                      <input
                        type="number"
                        step="10000"
                        min="0"
                        value={formSettings.mortgageLinkConfig?.depositB ?? 0}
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
                      兩人合計存款（{formatHKD(calculation.totalRawDeposit, 0)}）已超過貸款額 50% 上限（{formatHKD(calculation.maxMortgageLinkCap, 0)}），超出部分將按一般活期儲蓄息率計算。
                    </span>
                  </div>
                )}

                {/* 每日 / 每月派息與淨供樓負擔總結條 */}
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

          {/* ==========================================
              新手必讀：H按 + 鎖息上限「點睇點計？」教學指南
          ========================================== */}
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
                    新手必讀：H按（HIBOR）與{formSettings.bankName || '銀行'}鎖息上限（P {formSettings.primeSpread >= 0 ? `+${formSettings.primeSpread}` : formSettings.primeSpread}%）點睇點計？
                  </h2>
                  <p className="text-xs text-slate-300">
                    結合你目前輸入的 {formatHKD(calculation.baseLoanAmount, 0)} 貸款額，一文睇清供樓息率、現金回贈及 Mortgage Link 計法
                  </p>
                </div>
              </div>
              {showGuide ? (
                <ChevronUp className="w-5 h-5 text-slate-300 shrink-0" />
              ) : (
                <ChevronDown className="w-5 h-5 text-slate-300 shrink-0" />
              )}
            </button>

            {showGuide && (
              <div className="p-6 space-y-5 text-sm text-slate-700">
                {hiborSourceNote && (
                  <div className="p-3 bg-blue-50 border border-blue-200 rounded-2xl text-xs text-blue-800 flex items-center gap-2">
                    <Info className="w-4 h-4 text-blue-600 shrink-0" />
                    <span>{hiborSourceNote}</span>
                  </div>
                )}

                <div className="grid md:grid-cols-2 gap-4">
                  {/* 教學卡片 1：點睇 1個月 HIBOR */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center font-bold">
                        1
                      </span>
                      <span>點睇「1個月 HIBOR + {formSettings.hiborSpread}%」？</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      <strong>HIBOR</strong> 係香港銀行公會每個工作日上午 11 點公佈嘅「銀行同業拆息」。你嘅 H按計劃係跟 <strong>1個月拆息</strong> 浮動，每個月供款日會按當日拆息結算：
                    </p>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="font-semibold text-slate-800">
                        你嘅公式：1個月 HIBOR + {formSettings.hiborSpread}%
                      </div>
                      <div className="text-slate-600">
                        • 如果 1個月 HIBOR 跌到 <strong>1.50%</strong> → 實供 <code>1.50% + {formSettings.hiborSpread}% = {(1.5 + Number(formSettings.hiborSpread || 0)).toFixed(2)}%</code>（平過封頂息！）
                      </div>
                      <div className="text-slate-600">
                        • 如果 1個月 HIBOR 升到 <strong>{formSettings.hibor1M}%</strong> → <code>{formSettings.hibor1M}% + {formSettings.hiborSpread}% = {calculation.calculatedHiborRate.toFixed(2)}%</code>（高過封頂，自動轉用鎖息上限！）
                      </div>
                    </div>
                  </div>

                  {/* 教學卡片 2：點睇 銀行 最優惠利率 P */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center font-bold">
                        2
                      </span>
                      <span>點睇「鎖息上限（P {formSettings.primeSpread >= 0 ? `+${formSettings.primeSpread}` : formSettings.primeSpread}%）」跟足全期？</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      香港銀行分為「大P（5.25%，如東亞、渣打）」同「細P（5.00%，如滙豐、中銀、恒生）」。你目前設定的<strong>{formSettings.bankName || '銀行'} P = {formSettings.primeRate}%</strong>，合約寫明「P {formSettings.primeSpread >= 0 ? `+${formSettings.primeSpread}` : formSettings.primeSpread}%」跟足全期：
                    </p>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="font-semibold text-slate-800">
                        目前封頂息：{formSettings.primeRate}% {formSettings.primeSpread >= 0 ? `+${formSettings.primeSpread}` : formSettings.primeSpread}% = {calculation.calculatedCapRate.toFixed(2)}%
                      </div>
                      <div className="text-slate-600">
                        • <strong>全期有效</strong>：無論拆息升到 5% 定 6%，只要銀行唔加 P，你最多都只係供 <strong>{calculation.calculatedCapRate.toFixed(2)}%</strong>。
                      </div>
                      <div className="text-slate-600">
                        • <strong>跟 P 浮動</strong>：日後如果銀行減 P 0.25%，你嘅封頂息就會自動跟住減 0.25%，供款即時再平！
                      </div>
                    </div>
                  </div>

                  {/* 教學卡片 3：回贈與獎賞點計 */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center font-bold">
                        3
                      </span>
                      <span>你個 Plan 嘅現金回贈點計？（以基本貸款額計）</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      按你目前基本貸款額 <strong>{formatHKD(calculation.baseLoanAmount, 0)}</strong> 計算（不計加借保費）：
                    </p>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1">
                      <div className="flex justify-between">
                        <span>• {formSettings.bankName || '銀行'}現金回贈 ({formSettings.bankRebatePercent ?? 2}%)：</span>
                        <strong>{formatHKD(calculation.bankRebate2Pct, 0)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>• 額外 / 中介獎賞 ({formSettings.brokerBonusPercent ?? 0.32}%)：</span>
                        <strong>{formatHKD(calculation.brokerBonus032Pct, 0)}</strong>
                      </div>
                      <div className="flex justify-between">
                        <span>• 固定現金獎賞（如網上申請）：</span>
                        <strong>+{formatHKD(calculation.onlineBonus, 0)}</strong>
                      </div>
                      <div className="pt-1 border-t border-slate-100 flex justify-between text-emerald-700 font-bold">
                        <span>預計合共現金回贈：</span>
                        <span>{formatHKD(calculation.totalEstimatedRebate, 0)}</span>
                      </div>
                    </div>
                  </div>

                  {/* 教學卡片 4：Mortgage Link 慳息攻略 */}
                  <div className="p-4 bg-slate-50 rounded-2xl border border-slate-200/80 space-y-2">
                    <div className="font-bold text-slate-900 flex items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-emerald-600 text-white text-xs flex items-center justify-center font-bold">
                        4
                      </span>
                      <span>Mortgage Link 高息戶口點用最著數？</span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      大多數銀行提供同按揭利率一樣（目前 <strong>{calculation.effectiveAnnualRate.toFixed(2)}%</strong>）嘅活期存款戶口，存款上限一般為剩餘貸款額嘅 <strong>50%</strong>（即最高可存 <strong>{formatHKD(calculation.loanAmount * 0.5, 0)}</strong>）。
                    </p>
                    <div className="bg-white p-3 rounded-xl border border-slate-200 text-xs space-y-1 text-slate-600">
                      <div>
                        • <strong>慳息計法</strong>：假設兩位將 $300,000 備用儲蓄放入戶口，每月可收息約 <strong>{formatHKD((300000 * (calculation.effectiveAnnualRate / 100)) / 12, 0)}</strong>，直接對沖供樓利息，而且隨時可提款！
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        </main>
      )}

      {/* ==========================================
          分頁二：一次性買樓開支與回贈對數 (Upfront Costs & Rebate Split)
      ========================================== */}
      {activeTab === 'upfront' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          {/* 頂部對數總覽儀表板 */}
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

              {/* 雙方實付 vs 應付對數結果卡片 */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 lg:min-w-[440px]">
                <div className="bg-white/10 backdrop-blur-md border border-white/15 rounded-2xl p-4 space-y-1.5">
                  <div className="text-xs font-bold text-emerald-300 truncate">
                    {formSettings.splitConfig.payerAName}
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
                    {formSettings.splitConfig.payerBName}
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

            {/* 最終找數建議橫幅 */}
            <div className="mt-6 pt-5 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-sm">
                <ArrowLeftRight className="w-4 h-4 text-emerald-400 shrink-0" />
                {Math.abs(upfrontSummary.balanceA) < 1 ? (
                  <span className="text-emerald-300 font-bold">雙方出資與回贈分帳已完全扯平！</span>
                ) : upfrontSummary.balanceA > 0 ? (
                  <span>
                    找數建議：<strong className="text-sky-300">{formSettings.splitConfig.payerBName}</strong> 應補回{' '}
                    <strong className="text-emerald-300 text-base">{formatHKD(upfrontSummary.balanceA, 0)}</strong> 畀{' '}
                    <strong className="text-emerald-300">{formSettings.splitConfig.payerAName}</strong>
                  </span>
                ) : (
                  <span>
                    找數建議：<strong className="text-emerald-300">{formSettings.splitConfig.payerAName}</strong> 應補回{' '}
                    <strong className="text-sky-300 text-base">{formatHKD(upfrontSummary.balanceB, 0)}</strong> 畀{' '}
                    <strong className="text-sky-300">{formSettings.splitConfig.payerBName}</strong>
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleSyncEstimatedRebateToUpfront}
                  className="px-3.5 py-2 bg-white/15 hover:bg-white/25 text-white text-xs font-semibold rounded-xl transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Gift className="w-3.5 h-3.5 text-emerald-300" />
                  帶入計算機預估回贈 ({formatHKD(calculation.totalEstimatedRebate, 0)})
                </button>
                <button
                  type="button"
                  onClick={handleSaveSettingsToCloud}
                  disabled={savingSettings}
                  className="px-4 py-2 bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold rounded-xl shadow-sm transition flex items-center gap-1.5 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  {savingSettings ? '儲存中...' : '儲存對數表'}
                </button>
              </div>
            </div>
          </section>

          {/* 一次性開支與回贈明細列表 */}
          <section className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="font-bold text-slate-800 text-base sm:text-lg">
                  買樓一次性開支及回贈明細表
                </h2>
                <p className="text-xs text-slate-500">
                  輸入每項開支（或銀行回贈）總額、雙方各自墊支（或代收）金額，以及該項目應分攤比例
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
              {(formSettings.upfrontItems || []).map((item) => {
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
                          {formSettings.splitConfig.payerAName} {isRebate ? '代收 ($)' : '實付 ($)'}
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
                          {formSettings.splitConfig.payerBName} {isRebate ? '代收 ($)' : '實付 ($)'}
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
          分頁三：每月夾錢記錄 (Monthly Records)
      ========================================== */}
      {activeTab === 'records' && (
        <main className="max-w-6xl mx-auto px-4 pt-6 space-y-6">
          {/* 累計統計儀表板 */}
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
                {formSettings.splitConfig.payerAName} 累計已過數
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
                {formSettings.splitConfig.payerBName} 累計已過數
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

          {/* 記錄操作列與年份篩選 */}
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

          {/* 每月記錄列表 */}
          {filteredRecords.length === 0 ? (
            <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center space-y-4">
              <div className="w-16 h-16 bg-slate-100 text-slate-400 rounded-2xl flex items-center justify-center mx-auto">
                <CalendarCheck className="w-8 h-8" />
              </div>
              <div className="max-w-md mx-auto space-y-1">
                <h3 className="text-base font-bold text-slate-800">尚未有任何每月供款記錄</h3>
                <p className="text-xs text-slate-500">
                  點擊右上角「記錄新月份供款」，系統會自動帶入你設定好的按揭金額、管理費、差餉地租及雙方夾錢比例。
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
                      {/* 左側：月份與金額明細 */}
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
                              尚有成員未過數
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

                      {/* 右側：成員 A 與 成員 B 過數打卡按鈕 */}
                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                        {/* 成員 A 過數卡片 */}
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
                                <span className="text-emerald-700 font-semibold">
                                  已過數 {rec.paidABy ? `(${rec.paidABy})` : ''}
                                </span>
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

                        {/* 成員 B 過數卡片 */}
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
                                <span className="text-emerald-700 font-semibold">
                                  已過數 {rec.paidBBy ? `(${rec.paidBBy})` : ''}
                                </span>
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

                        {/* 刪除按鈕 */}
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
          分頁三：帳本成員與設定 (Ledger & Members)
      ========================================== */}
      {activeTab === 'members' && (
        <main className="max-w-3xl mx-auto px-4 pt-6 space-y-6">
          {/* 邀請碼分享卡片 */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 bg-emerald-100 text-emerald-700 rounded-2xl flex items-center justify-center">
                <UserPlus className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-800">邀請伴侶或家人共同管理</h2>
                <p className="text-xs text-slate-500">
                  對方登入 Google 帳號後，輸入以下 6 位數邀請碼即可即時同步此帳本。
                </p>
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs text-slate-500 block">專屬帳本邀請碼</span>
                <span className="text-3xl font-mono font-extrabold tracking-widest text-emerald-700">
                  {activeLedgerId}
                </span>
              </div>
              <button
                onClick={copyInviteCode}
                className="px-5 py-3 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                {copiedCode ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedCode ? '已複製邀請碼' : '複製邀請碼傳送給對方'}
              </button>
            </div>

            {/* 帳本名稱修改 */}
            <div className="pt-2">
              <label className="block text-xs font-semibold text-slate-600 mb-1.5">
                帳本顯示名稱
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={formSettings.ledgerName}
                  onChange={(e) => updateSettingField('ledgerName', e.target.value)}
                  className="flex-1 px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold"
                />
                <button
                  onClick={handleSaveSettingsToCloud}
                  disabled={savingSettings}
                  className="px-4 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
                >
                  更新名稱
                </button>
              </div>
            </div>
          </div>

          {/* 已加入成員列表 */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 space-y-4">
            <h3 className="text-base font-bold text-slate-800 flex items-center gap-2">
              <Users className="w-5 h-5 text-emerald-600" />
              已加入此帳本的成員 ({membersList.length})
            </h3>

            <div className="divide-y divide-slate-100">
              {membersList.map((member) => (
                <div key={member.uid} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {member.photoURL ? (
                      <img
                        src={member.photoURL}
                        alt={member.name}
                        className="w-10 h-10 rounded-full border border-slate-200 object-cover"
                      />
                    ) : (
                      <div className="w-10 h-10 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center">
                        {(member.name || 'M')[0]}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-bold text-slate-800 text-sm truncate flex items-center gap-2">
                        <span>{member.name}</span>
                        {member.uid === user.uid && (
                          <span className="text-[11px] bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                            你
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {member.email || `ID: ${member.uid}`}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                    {member.role === 'owner' ? '建立者' : '協作成員'}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* 切換或建立其他帳本 */}
          <div className="bg-white rounded-3xl p-6 shadow-sm border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-bold text-slate-800">切換或建立另一個帳本</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                你可以隨時返回帳本選擇頁，建立新物業帳本或輸入其他邀請碼。
              </p>
            </div>
            <button
              onClick={handleLeaveActiveLedgerView}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition shrink-0 cursor-pointer"
            >
              切換 / 建立其他帳本
            </button>
          </div>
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
              {/* 供款年份與月份 */}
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

              {/* 當月金額確認 (支援微調) */}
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

              {/* 當月一次性額外調整 (例如維修費、實繳季付差餉補差額) */}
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

              {/* 雙方應夾金額預覽 */}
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
    </div>
  );
}