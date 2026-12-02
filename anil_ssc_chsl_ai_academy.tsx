import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  LayoutDashboard, BookOpen, Bot, ClipboardCheck, Flame, CalendarClock,
  Calculator, TrendingUp, Sun, Moon, Languages, Menu, X, ChevronLeft,
  ChevronRight, CheckCircle2, Circle, Clock, Award, Target, Sparkles,
  Search, Bookmark, BookmarkCheck, Play, Pause, RotateCcw, Plus, Trash2,
  Send, AlertCircle, Check, HelpCircle, Filter, ArrowRight, Brain,
  BookMarked, FileText, Globe, Layers, ShieldCheck, Zap, RefreshCw, Eye,
  FileUp, Upload, Download, ZoomIn, ZoomOut, FileSearch, AlertTriangle, Lock
} from 'lucide-react';
import {
  ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid,
  LineChart, Line, AreaChart, Area, Legend
} from 'recharts';
import { initializeApp } from 'firebase/app';
import {
  getAuth, signInAnonymously, signInWithCustomToken, onAuthStateChanged
} from 'firebase/auth';
import {
  getFirestore, doc, setDoc, onSnapshot
} from 'firebase/firestore';

// ============================================================================
// 1. FIREBASE INITIALIZATION (Safe & Strict Path Compliance)
// ============================================================================
let app = null;
let auth = null;
let db = null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'anil-ssc-chsl-ai-academy';

try {
  if (typeof __firebase_config !== 'undefined' && __firebase_config) {
    const firebaseConfig = JSON.parse(__firebase_config);
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (err) {
  console.warn('Firebase initialization skipped (running in offline/preview mode):', err);
}

// ============================================================================
// 2. GEMINI API HELPER WITH EXPONENTIAL BACKOFF
// ============================================================================
async function callGeminiAPI({ prompt, systemInstruction, responseSchema = null }) {
  const apiKey = ""; // Provided automatically at runtime
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  const payload = {
    contents: [{ parts: [{ text: prompt }] }],
    ...(systemInstruction ? { systemInstruction: { parts: [{ text: systemInstruction }] } } : {}),
    ...(responseSchema ? {
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema
      }
    } : {})
  };

  const maxRetries = 4;
  let delay = 1000;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        if (attempt < maxRetries && (response.status === 429 || response.status >= 500)) {
          await new Promise(res => setTimeout(res, delay));
          delay *= 2;
          continue;
        }
        throw new Error(`API Error: ${response.status}`);
      }

      const result = await response.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      if (!text) throw new Error('Empty response from AI');
      return responseSchema ? JSON.parse(text) : text;
    } catch (err) {
      if (attempt < maxRetries) {
        await new Promise(res => setTimeout(res, delay));
        delay *= 2;
      } else {
        throw err;
      }
    }
  }
}

// ============================================================================
// 3. BILINGUAL UI DICTIONARY (English + Hindi)
// ============================================================================
const UI_TEXT = {
  en: {
    brand: "ANIL SSC CHSL AI ACADEMY",
    tagline: "Your Personal AI Teacher for SSC CHSL Success",
    nav: {
      dashboard: "Dashboard",
      subjects: "4 Main Subjects",
      aiTeacher: "AI Personal Teacher",
      pdfGen: "AI PDF Generator",
      mockTest: "Tier-I Mock Test",
      dailyPractice: "Daily Practice",
      planner: "Smart Study Planner",
      formulaBook: "Maths Formula Book",
      progress: "Progress Tracker"
    },
    welcome: "Welcome back, Aspirant!",
    prepOverall: "Overall SSC CHSL Readiness",
    dailyTarget: "Daily Study Target",
    totalHours: "Total Study Hours",
    streak: "Daily Study Streak",
    testsAccuracy: "Tests & Accuracy",
    subjectProgress: "Subject-Wise Progress",
    upcomingTasks: "Today's Study Tasks",
    quickLaunch: "Quick Launch",
    startMock: "Start 100-Q Mock Test",
    askAi: "Ask AI Teacher",
    openFormulas: "Maths Formula Book",
    todayDrill: "Today's Daily Drill",
    days: "Days",
    hrs: "hrs",
    mins: "mins",
    completed: "Completed",
    pending: "Pending"
  },
  hi: {
    brand: "अनिल SSC CHSL AI एकेडमी",
    tagline: "SSC CHSL सफलता के लिए आपका पर्सनल AI टीचर",
    nav: {
      dashboard: "डैशबोर्ड",
      subjects: "4 मुख्य विषय",
      aiTeacher: "AI पर्सनल टीचर",
      pdfGen: "AI PDF जनरेटर",
      mockTest: "टियर-I मॉक टेस्ट",
      dailyPractice: "दैनिक अभ्यास",
      planner: "स्मार्ट स्टडी प्लानर",
      formulaBook: "गणित फॉर्मूला बुक",
      progress: "प्रोग्रेस ट्रैकर"
    },
    welcome: "वापसी पर स्वागत है, अभ्यर्थी!",
    prepOverall: "कुल SSC CHSL तैयारी",
    dailyTarget: "दैनिक अध्ययन लक्ष्य",
    totalHours: "कुल अध्ययन घंटे",
    streak: "दैनिक स्ट्रीक",
    testsAccuracy: "टेस्ट और सटीकता",
    subjectProgress: "विषय-वार प्रगति",
    upcomingTasks: "आज के अध्ययन कार्य",
    quickLaunch: "त्वरित शुरुआत",
    startMock: "100 प्रश्न मॉक टेस्ट",
    askAi: "AI टीचर से पूछें",
    openFormulas: "गणित फॉर्मूला बुक",
    todayDrill: "आज का दैनिक अभ्यास",
    days: "दिन",
    hrs: "घंटे",
    mins: "मिनट",
    completed: "पूर्ण",
    pending: "शेष"
  }
};

// ============================================================================
// 4. CURRICULUM DATA: ALL 4 SUBJECTS & 54 TOPICS
// ============================================================================
const SUBJECTS_CONFIG = {
  maths: {
    id: 'maths',
    nameEn: 'Mathematics (Quantitative Aptitude)',
    nameHi: 'गणित (मात्रात्मक योग्यता)',
    shortName: 'Maths',
    color: 'blue',
    topics: [
      'Number System', 'Simplification', 'Percentage', 'Profit and Loss',
      'Discount', 'Ratio and Proportion', 'Average', 'Partnership',
      'Mixture and Allegation', 'Time and Work', 'Pipe and Cistern',
      'Speed, Time and Distance', 'Simple and Compound Interest', 'Algebra',
      'Geometry', 'Mensuration', 'Trigonometry', 'Data Interpretation'
    ]
  },
  reasoning: {
    id: 'reasoning',
    nameEn: 'General Intelligence & Reasoning',
    nameHi: 'सामान्य बुद्धिमत्ता और तर्कशक्ति',
    shortName: 'Reasoning',
    color: 'purple',
    topics: [
      'Analogy', 'Classification', 'Number Series', 'Alphabet Series',
      'Coding-Decoding', 'Blood Relations', 'Direction Test', 'Ranking',
      'Syllogism', 'Venn Diagram', 'Non-Verbal Reasoning', 'Figure Series'
    ]
  },
  english: {
    id: 'english',
    nameEn: 'English Comprehension',
    nameHi: 'अंग्रेजी भाषा और बोध',
    shortName: 'English',
    color: 'emerald',
    topics: [
      'Grammar', 'Tenses', 'Articles', 'Prepositions',
      'Subject-Verb Agreement', 'Active and Passive Voice',
      'Direct and Indirect Speech', 'Vocabulary', 'Synonyms and Antonyms',
      'One Word Substitution', 'Idioms and Phrases',
      'Reading Comprehension', 'Error Detection'
    ]
  },
  ga: {
    id: 'ga',
    nameEn: 'General Awareness',
    nameHi: 'सामान्य जागरूकता',
    shortName: 'GA / GK',
    color: 'amber',
    topics: [
      'Indian History', 'Indian Geography', 'Indian Polity',
      'Indian Constitution', 'Indian Economy', 'General Science',
      'Physics', 'Chemistry', 'Biology', 'Static GK', 'Current Affairs'
    ]
  }
};

// ============================================================================
// 5. MATHS FORMULA BOOK (ALL 18 TOPICS)
// ============================================================================
const FORMULA_BOOK_DATA = [
  {
    id: 'f1', topic: 'Number System', title: 'Sum of First n Natural Numbers',
    formula: 'S = n(n + 1) / 2  |  Sum of Squares = n(n+1)(2n+1)/6',
    hindiExp: 'प्रथम n प्राकृत संख्याओं का योग निकालने के लिए n को (n+1) से गुणा करके 2 से भाग दें।',
    trick: 'Unit Digit Trick: Power को 4 से भाग दें; शेषफल 0 होने पर घात 4 मानें।',
    example: 'Find sum of 1 to 50: 50 × 51 / 2 = 1275.'
  },
  {
    id: 'f2', topic: 'Simplification', title: 'VBODMAS & Algebraic Identities',
    formula: '(a+b)² + (a-b)² = 2(a²+b²)  |  (a+b)² - (a-b)² = 4ab',
    hindiExp: 'सरलीकरण में हमेशा पहले बार (Vinculum), फिर कोष्ठक (Bracket), का (Of), भाग, गुणा, जोड़, घटाव हल करें।',
    trick: 'यदि [(a+b)² + (a-b)²] / (a²+b²) दिया हो, तो उत्तर हमेशा सीधा 2 होता है!',
    example: '[(89+11)² + (89-11)²] / (89² + 11²) = 2.'
  },
  {
    id: 'f3', topic: 'Percentage', title: 'Successive Percentage Change',
    formula: 'Net % Change = x + y + (xy / 100)',
    hindiExp: 'यदि किसी मान में पहले x% और फिर y% की वृद्धि या कमी हो, तो कुल प्रतिशत परिवर्तन इस सूत्र से निकलता है।',
    trick: '1/6 = 16.66%, 1/7 = 14.28%, 1/8 = 12.5%, 1/12 = 8.33% याद रखें — गणना 5 सेकंड में होगी।',
    example: 'Price +20% then -10%: 20 - 10 + (20×-10)/100 = +8% net increase.'
  },
  {
    id: 'f4', topic: 'Profit and Loss', title: 'Profit %, Loss % & Dishonest Seller',
    formula: 'Profit % = (SP - CP)/CP × 100  |  False Weight Gain % = [Error / (True - Error)] × 100',
    hindiExp: 'लाभ या हानि हमेशा क्रय मूल्य (CP) पर गिनी जाती है। बेईमान दुकानदार के लिए कम तौले गए भार से भाग दें।',
    trick: 'यदि 15 वस्तुओं का CP = 12 वस्तुओं का SP, तो Profit% = (15-12)/12 × 100 = 25%.',
    example: 'Seller uses 800g instead of 1000g: Gain% = (200/800)×100 = 25%.'
  },
  {
    id: 'f5', topic: 'Discount', title: 'MP to CP Direct Ratio & Equivalent Discount',
    formula: 'CP / MP = (100 - Discount%) / (100 + Profit%)',
    hindiExp: 'अंकित मूल्य (MP) और क्रय मूल्य (CP) का सीधा अनुपात निकालने का यह सबसे तेज SSC सूत्र है।',
    trick: 'दो क्रमिक छूट d1, d2 के लिए एकल छूट = d1 + d2 - (d1×d2)/100.',
    example: '20% discount & 20% profit => CP/MP = 80/120 = 2/3.'
  },
  {
    id: 'f6', topic: 'Ratio and Proportion', title: 'Mean, Third & Fourth Proportional',
    formula: 'Mean = √(ab)  |  Third = b²/a  |  Fourth = (b×c)/a',
    hindiExp: 'मध्यानुपाती दो संख्याओं के गुणनफल का वर्गमूल होता है। तृतीयानुपाती b²/a होता है।',
    trick: 'A:B = 2:3 और B:C = 4:5 हो, तो उल्टा N (Inverted N) गुणा करें: 8 : 12 : 15.',
    example: 'Mean proportional of 9 and 16 = √(9×16) = 12.'
  },
  {
    id: 'f7', topic: 'Average', title: 'Average Speed & Replacement',
    formula: 'Avg = Sum / Count  |  New Value = Old Avg ± (Change × Total Count)',
    hindiExp: 'जब कोई व्यक्ति समूह में आता या जाता है, तो नया मान = पुराना औसत ± (औसत में बदलाव × कुल संख्या)।',
    trick: 'लगातार विषम संख्याओं का औसत = बीच वाली संख्या (या पहली + अंतिम / 2)।',
    example: 'Avg of 10 boys increases by 1.5 when 40kg boy is replaced: New boy = 40 + (10×1.5) = 55 kg.'
  },
  {
    id: 'f8', topic: 'Partnership', title: 'Profit Sharing Ratio',
    formula: 'Profit Ratio = (Investment₁ × Time₁) : (Investment₂ × Time₂)',
    hindiExp: 'साझेदारी में लाभ का बंटवारा हमेशा निवेश की गई पूंजी और समय के गुणनफल के अनुपात में होता है।',
    trick: 'यदि समय समान हो, तो लाभ सीधे पूंजी के अनुपात में बंटता है।',
    example: 'A invests ₹4000 for 6m, B ₹6000 for 4m => Ratio = 24000:24000 = 1:1.'
  },
  {
    id: 'f9', topic: 'Mixture and Allegation', title: 'Rule of Alligation & Replacement',
    formula: 'Qty Cheaper / Qty Dearer = (Dearer - Mean) / (Mean - Cheaper)',
    hindiExp: 'मिश्रण नियम से दो अलग-अलग दरों वाली वस्तुओं को मिलाकर औसत दर पाने का अनुपात सीधे निकलता है।',
    trick: 'बार-बार निकालने पर शेष मात्रा = Initial × (1 - x/Initial)ⁿ.',
    example: 'Mix ₹40/kg and ₹60/kg rice to get ₹48/kg => Ratio = (60-48):(48-40) = 12:8 = 3:2.'
  },
  {
    id: 'f10', topic: 'Time and Work', title: 'MDH Formula & LCM Method',
    formula: '(M₁ × D₁ × H₁) / W₁ = (M₂ × D₂ × H₂) / W₂',
    hindiExp: 'कुल कार्य हमेशा दिए गए दिनों का LCM मानकर हल करें; इससे भिन्न (fraction) से बचा जा सकता है।',
    trick: 'A x दिन में और B y दिन में करे, तो दोनों मिलकर (xy)/(x+y) दिन में करेंगे।',
    example: 'A=12d, B=15d => LCM=60, Eff=5+4=9 => Together = 60/9 = 6.67 days.'
  },
  {
    id: 'f11', topic: 'Pipe and Cistern', title: 'Inlet & Outlet Net Efficiency',
    formula: 'Net Rate = (Inlet Rate) - (Outlet Rate)',
    hindiExp: 'टंकी भरने वाले नल की क्षमता धनात्मक (+) और खाली करने वाले नल की क्षमता ऋणात्मक (-) लें।',
    trick: 'यदि भरने में x घंटे और रिसाव के साथ y घंटे लगें, तो रिसाव अकेले xy/(y-x) घंटे में खाली करेगा।',
    example: 'Inlet=10h, Outlet=15h => LCM=30, Net=3-2=1 => Full in 30 hours.'
  },
  {
    id: 'f12', topic: 'Speed, Time and Distance', title: 'Relative Speed & Unit Conversion',
    formula: 'km/h to m/s = × (5/18)  |  Avg Speed (equal dist) = 2xy / (x + y)',
    hindiExp: 'समान दिशा में सापेक्ष चाल घटती है (S₁ - S₂) और विपरीत दिशा में जुड़ती है (S₁ + S₂)।',
    trick: 'ट्रेन जब खंभे को पार करे तो दूरी = ट्रेन की लंबाई; प्लेटफॉर्म पार करे तो दूरी = ट्रेन + प्लेटफॉर्म।',
    example: 'Go at 40 km/h, return at 60 km/h => Avg speed = (2×40×60)/100 = 48 km/h.'
  },
  {
    id: 'f13', topic: 'Simple and Compound Interest', title: '2-Year & 3-Year CI - SI Difference',
    formula: '2 Yr Diff = P(R/100)²  |  3 Yr Diff = P(R/100)² × (300 + R)/100',
    hindiExp: '2 वर्ष और 3 वर्ष के चक्रवृद्धि ब्याज (CI) और साधारण ब्याज (SI) का अंतर SSC CHSL का सबसे पसंदीदा प्रश्न है।',
    trick: '2 साल के लिए Effective CI % = 2R + R²/100 (जैसे 10% पर 21%)।',
    example: 'P=₹10000, R=10%, 2yr CI-SI = 10000 × (10/100)² = ₹100.'
  },
  {
    id: 'f14', topic: 'Algebra', title: 'Reciprocal Power Shortcuts',
    formula: 'If x + 1/x = k => x² + 1/x² = k² - 2  |  x³ + 1/x³ = k³ - 3k',
    hindiExp: 'यदि x + 1/x = k दिया हो, तो वर्ग करने पर k² - 2 और घन करने पर k³ - 3k सीधे उत्तर देता है।',
    trick: 'यदि x + 1/x = 2 हो, तो हमेशा x = 1 रखें। यदि x + 1/x = -2 हो, तो x = -1 रखें।',
    example: 'If x + 1/x = 5, then x² + 1/x² = 25 - 2 = 23 and x³ + 1/x³ = 125 - 15 = 110.'
  },
  {
    id: 'f15', topic: 'Geometry', title: 'Triangle Centers & Circle Theorems',
    formula: 'Angle at Center = 2 × Angle at Circumference  |  Interior Angle of n-gon = (n-2)×180°/n',
    hindiExp: 'वृत्त के केंद्र पर बना कोण परिधि पर बने कोण का दोगुना होता है। चक्रीय चतुर्भुज के सम्मुख कोणों का योग 180° होता है।',
    trick: 'Pythagorean Triplets याद रखें: (3,4,5), (5,12,13), (8,15,17), (7,24,25), (9,40,41)।',
    example: 'Sum of interior angles of Hexagon (n=6) = (6-2)×180° = 720°.'
  },
  {
    id: 'f16', topic: 'Mensuration', title: '2D & 3D Volume / Surface Area',
    formula: 'Cylinder Vol = πr²h | Cone Vol = ⅓πr²h | Sphere Vol = ⁴⁄₃πr³',
    hindiExp: 'यदि किसी 3D आकृति को पिघलाकर दूसरी आकृति बनाई जाए, तो दोनों का आयतन (Volume) हमेशा बराबर होता है।',
    trick: 'Radius = 7 होने पर Circle का Area = 154 और Circumference = 44 होता है। इसे बेस मानकर स्केल करें!',
    example: 'Radius = 14 (2×7) => Area = 154 × 2² = 616 cm².'
  },
  {
    id: 'f17', topic: 'Trigonometry', title: 'Core Identities & Complementary Angles',
    formula: 'sin²θ + cos²θ = 1 | sec²θ - tan²θ = 1 | cosec²θ - cot²θ = 1',
    hindiExp: 'यदि A + B = 90° हो, तो sinA = cosB, tanA·tanB = 1 और secA = cosecB होता है।',
    trick: 'Value Putting Trick: sin/cos के प्रश्नों में θ = 0° या 90°, और tan/cot में θ = 45° रखकर 5 सेकंड में हल करें।',
    example: 'Find tan15° × tan75°: Since 15+75=90°, answer is 1.'
  },
  {
    id: 'f18', topic: 'Data Interpretation', title: 'Pie Chart & Percentage Comparison',
    formula: '1% = 3.6° (Pie Chart)  |  % More = [(A - B) / B] × 100',
    hindiExp: 'पाई चार्ट में पूरा वृत्त 360° या 100% के बराबर होता है। डिग्री को प्रतिशत में बदलने के लिए 3.6 से भाग दें।',
    trick: 'लगभग मान (Approximation) का उपयोग करें और विकल्पों के बीच अंतर देखकर जल्दी उत्तर चुनें।',
    example: '72° in a pie chart = 72 / 3.6 = 20%.'
  }
];

// ============================================================================
// 6. RICH QUESTION BANK GENERATOR (100-Q TIER-I MOCK + TOPIC + DAILY DRILLS)
// ============================================================================
const CURATED_QUESTIONS = {
  maths: [
    {
      topic: 'Percentage',
      q: 'If the price of sugar increases by 25%, by what percentage must a family reduce its consumption so that the expenditure remains the same?',
      qHi: 'यदि चीनी की कीमत में 25% की वृद्धि होती है, तो परिवार को खपत कितने प्रतिशत कम करनी चाहिए ताकि खर्च समान रहे?',
      options: ['20%', '25%', '16.67%', '15%'],
      ans: 0,
      expEn: 'Reduction % = [R / (100 + R)] × 100 = (25 / 125) × 100 = 20%.',
      expHi: 'कमी % = [25 / (100 + 25)] × 100 = (25 / 125) × 100 = 20%।'
    },
    {
      topic: 'Algebra',
      q: 'If x + 1/x = 6, then what is the value of x² + 1/x²?',
      qHi: 'यदि x + 1/x = 6 है, तो x² + 1/x² का मान क्या होगा?',
      options: ['36', '34', '38', '32'],
      ans: 1,
      expEn: 'Using shortcut: x² + 1/x² = k² - 2 = 6² - 2 = 36 - 2 = 34.',
      expHi: 'शॉर्ट ट्रिक: x² + 1/x² = k² - 2 = 6² - 2 = 36 - 2 = 34।'
    },
    {
      topic: 'Time and Work',
      q: 'A can complete a piece of work in 12 days and B can complete it in 18 days. In how many days will they complete it working together?',
      qHi: 'A किसी कार्य को 12 दिन में और B उसे 18 दिन में पूरा कर सकता है। दोनों मिलकर उसे कितने दिन में पूरा करेंगे?',
      options: ['7.2 days', '6.5 days', '8 days', '7.5 days'],
      ans: 0,
      expEn: 'Total work = LCM(12, 18) = 36 units. Eff(A)=3, Eff(B)=2. Together = 36 / (3+2) = 7.2 days.',
      expHi: 'कुल कार्य = LCM(12, 18) = 36। A की क्षमता = 3, B की क्षमता = 2। कुल समय = 36 / 5 = 7.2 दिन।'
    },
    {
      topic: 'Profit and Loss',
      q: 'A shopkeeper sells an article for ₹720 and earns a profit of 20%. What is the cost price of the article?',
      qHi: 'एक दुकानदार एक वस्तु को ₹720 में बेचकर 20% लाभ कमाता है। वस्तु का क्रय मूल्य क्या है?',
      options: ['₹580', '₹600', '₹620', '₹640'],
      ans: 1,
      expEn: '120% of CP = 720 => CP = (720 / 120) × 100 = ₹600.',
      expHi: 'CP का 120% = 720 => CP = (720 / 120) × 100 = ₹600।'
    },
    {
      topic: 'Trigonometry',
      q: 'What is the value of sin²35° + sin²55° + tan45°?',
      qHi: 'sin²35° + sin²55° + tan45° का मान क्या है?',
      options: ['1', '2', '0', '3'],
      ans: 1,
      expEn: 'sin55° = cos35°. So sin²35° + cos²35° = 1. Adding tan45° (=1) gives 1 + 1 = 2.',
      expHi: 'sin55° = cos35° होता है। अतः sin²35° + cos²35° = 1। इसमें tan45° (=1) जोड़ने पर 1 + 1 = 2 प्राप्त होगा।'
    },
    {
      topic: 'Simple and Compound Interest',
      q: 'Find the difference between Compound Interest and Simple Interest on ₹8,000 for 2 years at 5% per annum.',
      qHi: '₹8,000 पर 5% वार्षिक दर से 2 वर्ष के चक्रवृद्धि ब्याज और साधारण ब्याज का अंतर ज्ञात करें।',
      options: ['₹15', '₹20', '₹25', '₹40'],
      ans: 1,
      expEn: '2-year CI - SI = P(R/100)² = 8000 × (5/100)² = 8000 × (1/400) = ₹20.',
      expHi: '2 वर्ष का अंतर = P(R/100)² = 8000 × (5/100)² = 8000 / 400 = ₹20।'
    },
    {
      topic: 'Speed, Time and Distance',
      q: 'A train 150 m long is running at 54 km/h. How long will it take to cross an electric pole?',
      qHi: '150 मीटर लंबी एक ट्रेन 54 किमी/घंटा की चाल से चल रही है। एक बिजली के खंभे को पार करने में उसे कितना समय लगेगा?',
      options: ['8 sec', '10 sec', '12 sec', '15 sec'],
      ans: 1,
      expEn: 'Speed = 54 × (5/18) = 15 m/s. Time = Distance / Speed = 150 / 15 = 10 seconds.',
      expHi: 'चाल = 54 × (5/18) = 15 मी/से। समय = दूरी / चाल = 150 / 15 = 10 सेकंड।'
    },
    {
      topic: 'Ratio and Proportion',
      q: 'If A : B = 3 : 4 and B : C = 5 : 6, then find A : C.',
      qHi: 'यदि A : B = 3 : 4 और B : C = 5 : 6 है, तो A : C ज्ञात कीजिए।',
      options: ['5 : 8', '3 : 6', '5 : 6', '15 : 20'],
      ans: 0,
      expEn: 'A/C = (A/B) × (B/C) = (3/4) × (5/6) = 15/24 = 5/8.',
      expHi: 'A/C = (3/4) × (5/6) = 15/24 = 5 : 8।'
    },
    {
      topic: 'Mensuration',
      q: 'The radius of a circle is 14 cm. What is its area? (Take π = 22/7)',
      qHi: 'एक वृत्त की त्रिज्या 14 सेमी है। इसका क्षेत्रफल क्या है? (π = 22/7 लें)',
      options: ['616 cm²', '154 cm²', '308 cm²', '440 cm²'],
      ans: 0,
      expEn: 'Area = πr² = (22/7) × 14 × 14 = 22 × 28 = 616 cm².',
      expHi: 'क्षेत्रफल = πr² = (22/7) × 14 × 14 = 616 वर्ग सेमी।'
    },
    {
      topic: 'Average',
      q: 'The average of 5 consecutive odd numbers is 27. What is the largest of these numbers?',
      qHi: '5 लगातार विषम संख्याओं का औसत 27 है। इनमें सबसे बड़ी संख्या कौन सी है?',
      options: ['29', '31', '33', '25'],
      ans: 1,
      expEn: 'Middle (3rd) number is 27. The 5 odd numbers are 23, 25, 27, 29, 31. Largest = 31.',
      expHi: 'बीच की संख्या 27 है। संख्याएं होंगी: 23, 25, 27, 29, 31। सबसे बड़ी संख्या = 31।'
    }
  ],
  reasoning: [
    {
      topic: 'Number Series',
      q: 'Find the next number in the series: 7, 14, 28, 56, ?',
      qHi: 'श्रृंखला में अगली संख्या ज्ञात करें: 7, 14, 28, 56, ?',
      options: ['102', '112', '120', '98'],
      ans: 1,
      expEn: 'Each term is multiplied by 2: 56 × 2 = 112.',
      expHi: 'प्रत्येक पद को 2 से गुणा किया गया है: 56 × 2 = 112।'
    },
    {
      topic: 'Coding-Decoding',
      q: 'If "DELHI" is coded as "EFMIJ", how is "PATNA" coded?',
      qHi: 'यदि "DELHI" को "EFMIJ" लिखा जाता है, तो "PATNA" को कैसे लिखा जाएगा?',
      options: ['QBUOB', 'QBUOA', 'RBUOB', 'QCVOB'],
      ans: 0,
      expEn: 'Each letter is shifted +1 forward: P→Q, A→B, T→U, N→O, A→B => QBUOB.',
      expHi: 'प्रत्येक अक्षर में +1 जोड़ा गया है: P→Q, A→B, T→U, N→O, A→B => QBUOB।'
    },
    {
      topic: 'Analogy',
      q: 'Doctor : Hospital :: Teacher : ?',
      qHi: 'डॉक्टर : अस्पताल :: शिक्षक : ?',
      options: ['Book', 'School', 'Student', 'Chalk'],
      ans: 1,
      expEn: 'A Doctor works in a Hospital; similarly, a Teacher works in a School.',
      expHi: 'डॉक्टर अस्पताल में काम करता है; इसी प्रकार शिक्षक स्कूल में पढ़ाता है।'
    },
    {
      topic: 'Blood Relations',
      q: 'Pointing to a photograph, Rohan said, "She is the daughter of my grandfather\'s only son." How is the girl related to Rohan?',
      qHi: 'एक तस्वीर की ओर इशारा करते हुए रोहन ने कहा, "वह मेरे दादा के इकलौते बेटे की बेटी है।" लड़की रोहन से कैसे संबंधित है?',
      options: ['Cousin', 'Sister', 'Mother', 'Aunt'],
      ans: 1,
      expEn: 'Grandfather\'s only son = Rohan\'s father. Father\'s daughter = Rohan\'s Sister.',
      expHi: 'दादा का इकलौता बेटा = रोहन के पिता। पिता की बेटी = रोहन की बहन।'
    },
    {
      topic: 'Direction Test',
      q: 'A man walks 3 km North, then turns right and walks 4 km East. How far is he from the starting point?',
      qHi: 'एक व्यक्ति 3 किमी उत्तर चलता है, फिर दाएं मुड़कर 4 किमी पूर्व चलता है। वह प्रारंभिक बिंदु से कितनी दूर है?',
      options: ['5 km', '7 km', '6 km', '4.5 km'],
      ans: 0,
      expEn: 'Using Pythagoras theorem: √(3² + 4²) = √(9 + 16) = √25 = 5 km.',
      expHi: 'पाइथागोरस प्रमेय से: √(3² + 4²) = √25 = 5 किमी।'
    },
    {
      topic: 'Syllogism',
      q: 'Statements: All pens are books. Some books are pencils. Conclusion: I. Some pencils are books. II. All pens are pencils.',
      qHi: 'कथन: सभी पेन किताबें हैं। कुछ किताबें पेंसिल हैं। निष्कर्ष: I. कुछ पेंसिल किताबें हैं। II. सभी पेन पेंसिल हैं।',
      options: ['Only I follows', 'Only II follows', 'Both follow', 'Neither follows'],
      ans: 0,
      expEn: 'If some books are pencils, then definitely some pencils are books (I follows). II is not certain.',
      expHi: 'यदि कुछ किताबें पेंसिल हैं, तो निश्चित रूप से कुछ पेंसिल किताबें हैं (केवल निष्कर्ष I अनुसरण करता है)।'
    },
    {
      topic: 'Ranking',
      q: 'In a row of 40 students, Amit is 15th from the left. What is his position from the right end?',
      qHi: '40 छात्रों की एक पंक्ति में अमित बाएं से 15वें स्थान पर है। दाएं छोर से उसका स्थान क्या है?',
      options: ['25th', '26th', '24th', '27th'],
      ans: 1,
      expEn: 'Position from right = Total - Left + 1 = 40 - 15 + 1 = 26th.',
      expHi: 'दाएं से स्थान = कुल - बायां + 1 = 40 - 15 + 1 = 26वां।'
    },
    {
      topic: 'Classification',
      q: 'Find the odd one out: 27, 64, 125, 144',
      qHi: 'विषम संख्या चुनें: 27, 64, 125, 144',
      options: ['27', '64', '125', '144'],
      ans: 3,
      expEn: '27 (3³), 64 (4³), and 125 (5³) are perfect cubes, while 144 (12²) is a perfect square.',
      expHi: '27, 64 और 125 पूर्ण घन (cubes) हैं, जबकि 144 पूर्ण वर्ग (12²) है।'
    }
  ],
  english: [
    {
      topic: 'Error Detection',
      q: 'Identify the grammatical error: "Neither the teacher nor the students (A) / was present (B) / in the auditorium yesterday (C) / No error (D)."',
      qHi: 'व्याकरण की त्रुटि पहचानें: "Neither the teacher nor the students / was present / in the auditorium yesterday."',
      options: ['Part A', 'Part B (use "were present")', 'Part C', 'No error'],
      ans: 1,
      expEn: 'With "Neither...nor", the verb agrees with the nearer subject ("students" is plural, so use "were").',
      expHi: '"Neither...nor" में क्रिया पास वाले कर्ता (students - बहुवचन) के अनुसार होती है, इसलिए "was" की जगह "were" होगा।'
    },
    {
      topic: 'Synonyms and Antonyms',
      q: 'Choose the correct SYNONYM of the word: "ABUNDANT"',
      qHi: '"ABUNDANT" शब्द का सही पर्यायवाची (Synonym) चुनें:',
      options: ['Scarce', 'Plentiful', 'Rare', 'Empty'],
      ans: 1,
      expEn: 'Abundant means existing in large quantities; Plentiful is its exact synonym.',
      expHi: 'Abundant का अर्थ "प्रचुर मात्रा में" होता है, जिसका सही पर्यायवाची Plentiful है।'
    },
    {
      topic: 'One Word Substitution',
      q: 'A person who knows many languages is called:',
      qHi: 'वह व्यक्ति जो कई भाषाएं जानता हो, कहलाता है:',
      options: ['Polyglot', 'Optimist', 'Fatalist', 'Bilingual'],
      ans: 0,
      expEn: 'Polyglot = one who knows/uses several languages. Bilingual = knows two languages.',
      expHi: 'Polyglot का अर्थ बहुभाषी (कई भाषाएं जानने वाला) होता है।'
    },
    {
      topic: 'Idioms and Phrases',
      q: 'What is the meaning of the idiom "To burn the midnight oil"?',
      qHi: 'मुहावरे "To burn the midnight oil" का अर्थ क्या है?',
      options: ['To waste money', 'To work or study late into the night', 'To start a fire', 'To sleep early'],
      ans: 1,
      expEn: 'Burning the midnight oil means studying or working very hard late at night.',
      expHi: 'इसका अर्थ है देर रात तक कड़ी मेहनत या पढ़ाई करना।'
    },
    {
      topic: 'Active and Passive Voice',
      q: 'Change to Passive Voice: "She wrote a letter."',
      qHi: 'Passive Voice में बदलें: "She wrote a letter."',
      options: ['A letter is written by her.', 'A letter was written by her.', 'A letter has been written by her.', 'A letter were written by her.'],
      ans: 1,
      expEn: 'Simple Past Active (V2) changes to Passive as: Object + was/were + V3 + by + Subject.',
      expHi: 'Simple Past (wrote) को Passive में "was/were + V3" (was written) में बदलते हैं।'
    },
    {
      topic: 'Prepositions',
      q: 'Fill in the blank: "He is senior ___ me by two years."',
      qHi: 'रिक्त स्थान भरें: "He is senior ___ me by two years."',
      options: ['than', 'to', 'from', 'with'],
      ans: 1,
      expEn: 'Adjectives ending in -ior (senior, junior, superior, inferior, prior) always take "to", never "than".',
      expHi: 'Senior, junior, superior, inferior के साथ हमेशा "to" का प्रयोग होता है, "than" का नहीं।'
    },
    {
      topic: 'Articles',
      q: 'Fill in the blank: "He is ___ honest officer."',
      qHi: 'रिक्त स्थान भरें: "He is ___ honest officer."',
      options: ['a', 'an', 'the', 'no article'],
      ans: 1,
      expEn: '"Honest" starts with a silent "h" and a vowel sound ("onest"), so "an" is used.',
      expHi: '"Honest" का उच्चारण स्वर ध्वनि (ऑनेस्ट) से होता है, इसलिए "an" का प्रयोग होगा।'
    }
  ],
  ga: [
    {
      topic: 'Indian Constitution',
      q: 'Which Article of the Indian Constitution abolishes Untouchability?',
      qHi: 'भारतीय संविधान का कौन सा अनुच्छेद अस्पृश्यता (छुआछूत) को समाप्त करता है?',
      options: ['Article 14', 'Article 17', 'Article 19', 'Article 21'],
      ans: 1,
      expEn: 'Article 17 under Fundamental Rights (Right to Equality) abolishes untouchability.',
      expHi: 'मौलिक अधिकारों के अंतर्गत अनुच्छेद 17 अस्पृश्यता का अंत करता है।'
    },
    {
      topic: 'Indian History',
      q: 'Who was the founder of the Maurya Empire in ancient India?',
      qHi: 'प्राचीन भारत में मौर्य साम्राज्य के संस्थापक कौन थे?',
      options: ['Ashoka', 'Bindusara', 'Chandragupta Maurya', 'Samudragupta'],
      ans: 2,
      expEn: 'Chandragupta Maurya founded the Maurya Empire in 322 BCE with the help of Chanakya.',
      expHi: 'चंद्रगुप्त मौर्य ने चाणक्य की सहायता से 322 ईसा पूर्व में मौर्य साम्राज्य की स्थापना की थी।'
    },
    {
      topic: 'Indian Geography',
      q: 'Which is the longest river flowing entirely within India?',
      qHi: 'पूरी तरह से भारत के भीतर बहने वाली सबसे लंबी नदी कौन सी है?',
      options: ['Ganga', 'Godavari', 'Yamuna', 'Narmada'],
      ans: 0,
      expEn: 'The Ganga (2,525 km) is the longest river of India. Godavari is the longest river of Peninsular India.',
      expHi: 'गंगा (2,525 किमी) भारत की सबसे लंबी नदी है। गोदावरी प्रायद्वीपीय भारत की सबसे लंबी नदी है।'
    },
    {
      topic: 'Biology',
      q: 'Which organelle is known as the "Powerhouse of the Cell"?',
      qHi: 'किस कोशिकांग को "कोशिका का पावरहाउस" कहा जाता है?',
      options: ['Ribosome', 'Nucleus', 'Mitochondria', 'Golgi Body'],
      ans: 2,
      expEn: 'Mitochondria generate ATP (energy currency of the cell) through cellular respiration.',
      expHi: 'माइटोकॉन्ड्रिया कोशिकीय श्वसन द्वारा ATP (ऊर्जा) उत्पन्न करता है, इसलिए इसे पावरहाउस कहते हैं।'
    },
    {
      topic: 'Physics',
      q: 'What is the SI unit of Electric Current?',
      qHi: 'विद्युत धारा (Electric Current) का SI मात्रक क्या है?',
      options: ['Volt', 'Ohm', 'Ampere', 'Watt'],
      ans: 2,
      expEn: 'Ampere (A) is the SI unit of electric current. Volt is potential difference, Ohm is resistance.',
      expHi: 'विद्युत धारा का SI मात्रक एम्पियर (Ampere) है।'
    },
    {
      topic: 'Indian Polity',
      q: 'Who is the ex-officio Chairman of the Rajya Sabha?',
      qHi: 'राज्यसभा का पदेन सभापति कौन होता है?',
      options: ['President of India', 'Prime Minister', 'Vice President of India', 'Speaker of Lok Sabha'],
      ans: 2,
      expEn: 'Under Article 64, the Vice President of India is the ex-officio Chairman of the Rajya Sabha.',
      expHi: 'अनुच्छेद 64 के अनुसार भारत के उपराष्ट्रपति राज्यसभा के पदेन सभापति होते हैं।'
    },
    {
      topic: 'Static GK',
      q: 'Kaziranga National Park, famous for One-Horned Rhinoceros, is located in which state?',
      qHi: 'एक सींग वाले गैंडे के लिए प्रसिद्ध काजीरंगा राष्ट्रीय उद्यान किस राज्य में स्थित है?',
      options: ['West Bengal', 'Assam', 'Odisha', 'Bihar'],
      ans: 1,
      expEn: 'Kaziranga National Park is a UNESCO World Heritage Site located in Assam.',
      expHi: 'काजीरंगा राष्ट्रीय उद्यान असम राज्य में स्थित है और यह यूनेस्को विश्व धरोहर स्थल है।'
    }
  ]
};

// Deterministic generator to produce a full 100-question SSC CHSL Tier-I Mock Test (25 per subject)
function generateFullMockTest100() {
  const sections = ['maths', 'reasoning', 'english', 'ga'];
  const allQuestions = [];
  let qNum = 1;

  sections.forEach((sec) => {
    const basePool = CURATED_QUESTIONS[sec];
    for (let i = 0; i < 25; i++) {
      const template = basePool[i % basePool.length];
      if (i < basePool.length) {
        allQuestions.push({
          id: `mock-q-${qNum}`,
          number: qNum,
          subject: sec,
          ...template
        });
      } else {
        // Generate dynamic numeric/pattern variations for remaining questions so all 100 are distinct
        if (sec === 'maths') {
          const a = 10 + (i * 3) % 20;
          const b = 5 + (i * 2) % 15;
          const ansVal = a + b + (a * b) / 100;
          const rounded = Number(ansVal.toFixed(2));
          allQuestions.push({
            id: `mock-q-${qNum}`,
            number: qNum,
            subject: 'maths',
            topic: SUBJECTS_CONFIG.maths.topics[i % 18],
            q: `If a value is successively increased by ${a}% and ${b}%, what is the net percentage increase?`,
            qHi: `यदि किसी संख्या में क्रमशः ${a}% और ${b}% की वृद्धि की जाए, तो कुल प्रतिशत वृद्धि क्या होगी?`,
            options: [`${rounded}%`, `${(rounded + 2).toFixed(2)}%`, `${(a + b)}%`, `${(rounded - 1.5).toFixed(2)}%`],
            ans: 0,
            expEn: `Net % = ${a} + ${b} + (${a}×${b})/100 = ${rounded}%.`,
            expHi: `कुल % = ${a} + ${b} + (${a}×${b})/100 = ${rounded}%।`
          });
        } else if (sec === 'reasoning') {
          const start = 3 + i;
          const diff = 4 + (i % 5);
          const n1 = start, n2 = start + diff, n3 = start + 2 * diff, n4 = start + 3 * diff, ansN = start + 4 * diff;
          allQuestions.push({
            id: `mock-q-${qNum}`,
            number: qNum,
            subject: 'reasoning',
            topic: SUBJECTS_CONFIG.reasoning.topics[i % 12],
            q: `Find the missing number in the series: ${n1}, ${n2}, ${n3}, ${n4}, ?`,
            qHi: `दी गई श्रृंखला में लुप्त संख्या ज्ञात करें: ${n1}, ${n2}, ${n3}, ${n4}, ?`,
            options: [`${ansN - 2}`, `${ansN}`, `${ansN + 2}`, `${ansN + 4}`],
            ans: 1,
            expEn: `Constant difference of +${diff}: ${n4} + ${diff} = ${ansN}.`,
            expHi: `प्रत्येक पद में +${diff} जोड़ा गया है: ${n4} + ${diff} = ${ansN}।`
          });
        } else {
          allQuestions.push({
            id: `mock-q-${qNum}`,
            number: qNum,
            subject: sec,
            ...template,
            q: `[Set ${Math.floor(i / basePool.length) + 1}] ${template.q}`,
            qHi: `[सेट ${Math.floor(i / basePool.length) + 1}] ${template.qHi}`
          });
        }
      }
      qNum++;
    }
  });
  return allQuestions;
}

function generateDailyPack(subject, count) {
  const pool = generateFullMockTest100().filter(q => q.subject === subject);
  const res = [];
  for (let i = 0; i < count; i++) {
    const item = pool[i % pool.length];
    res.push({ ...item, id: `daily-${subject}-${i + 1}`, number: i + 1 });
  }
  return res;
}

// ============================================================================
// 7. DEFAULT INITIAL USER STATE
// ============================================================================
const DEFAULT_STUDY_PLAN = [
  { id: 'p1', subject: 'Mathematics', task: 'Percentage & Profit-Loss (30 MCQs)', time: '06:00 AM - 08:00 AM', durationMins: 120, completed: false },
  { id: 'p2', subject: 'Reasoning', task: 'Number Series & Coding-Decoding', time: '09:00 AM - 10:00 AM', durationMins: 60, completed: true },
  { id: 'p3', subject: 'English', task: 'Grammar Rules + 20 Vocabulary Words', time: '02:00 PM - 03:00 PM', durationMins: 60, completed: false },
  { id: 'p4', subject: 'General Awareness', task: 'Indian Polity & Current Affairs', time: '05:00 PM - 06:00 PM', durationMins: 60, completed: false },
  { id: 'p5', subject: 'Mock Test & Revision', task: 'Tier-I Mini Mock + Wrong Answer Analysis', time: '08:00 PM - 09:00 PM', durationMins: 60, completed: false }
];

const DEFAULT_USER_DATA = {
  studentName: 'Anil Aspirant',
  targetExam: 'SSC CHSL Tier-I 2026',
  dailyTargetMins: 360, // 6 hours
  todayStudiedMins: 145,
  totalStudyHours: 84.5,
  streakDays: 12,
  completedTopics: [
    'Number System', 'Percentage', 'Analogy', 'Number Series',
    'Grammar', 'Tenses', 'Indian History', 'Indian Constitution'
  ],
  bookmarkedFormulas: ['f3', 'f13', 'f14', 'f17'],
  studyPlan: DEFAULT_STUDY_PLAN,
  mockHistory: [
    { id: 'm1', date: '2026-11-24', score: 128.5, maxScore: 200, correct: 68, incorrect: 15, unattempted: 17, accuracy: 81.9, timeTaken: '56m', subjectScores: { maths: 32, reasoning: 38, english: 34, ga: 24.5 } },
    { id: 'm2', date: '2026-11-27', score: 141.0, maxScore: 200, correct: 74, incorrect: 14, unattempted: 12, accuracy: 84.1, timeTaken: '54m', subjectScores: { maths: 36, reasoning: 40, english: 37, ga: 28 } },
    { id: 'm3', date: '2026-11-30', score: 152.5, maxScore: 200, correct: 79, incorrect: 11, unattempted: 10, accuracy: 87.8, timeTaken: '52m', subjectScores: { maths: 40, reasoning: 42, english: 39, ga: 31.5 } }
  ],
  weeklyStudyHours: [
    { day: 'Mon', hours: 5.5 },
    { day: 'Tue', hours: 6.0 },
    { day: 'Wed', hours: 4.5 },
    { day: 'Thu', hours: 6.5 },
    { day: 'Fri', hours: 5.8 },
    { day: 'Sat', hours: 7.0 },
    { day: 'Sun', hours: 4.2 }
  ],
  topicStats: {
    'Trigonometry': { correct: 3, wrong: 6 },
    'Geometry': { correct: 4, wrong: 5 },
    'Error Detection': { correct: 5, wrong: 5 },
    'Percentage': { correct: 14, wrong: 2 },
    'Number Series': { correct: 15, wrong: 1 },
    'Indian Constitution': { correct: 12, wrong: 2 }
  },
  pdfQuestionBank: []
};

// ============================================================================
// 7B. DYNAMIC CDN SCRIPT LOADER (PDF.js, Tesseract.js OCR, jsPDF)
// ============================================================================
const loadedScriptsCache = {};
function loadExternalScript(src) {
  if (loadedScriptsCache[src]) return loadedScriptsCache[src];
  loadedScriptsCache[src] = new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load library: ${src}`));
    document.head.appendChild(script);
  });
  return loadedScriptsCache[src];
}

// ============================================================================
// 8. MAIN APPLICATION COMPONENT
// ============================================================================
export default function App() {
  const [darkMode, setDarkMode] = useState(true);
  const [lang, setLang] = useState('en'); // 'en' | 'hi'
  const [activeTab, setActiveTab] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Firebase Auth & Sync State
  const [user, setUser] = useState(null);
  const [userData, setUserData] = useState(DEFAULT_USER_DATA);
  const [syncStatus, setSyncStatus] = useState('local'); // 'local' | 'synced' | 'syncing'
  const [toastMsg, setToastMsg] = useState(null);

  // Deep-link states for cross-section actions
  const [aiPrefillPrompt, setAiPrefillPrompt] = useState('');
  const [selectedSubjectHub, setSelectedSubjectHub] = useState('maths');
  const [selectedTopicHub, setSelectedTopicHub] = useState('Percentage');

  const t = UI_TEXT[lang];

  const showToast = (msg) => {
    setToastMsg(msg);
    setTimeout(() => setToastMsg(null), 3200);
  };

  // 1. Firebase Auth Init (Rule 3: Auth FIRST)
  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (err) {
        console.warn('Auth fallback to guest:', err);
      }
    };
    initAuth();
    const unsub = onAuthStateChanged(auth, (u) => setUser(u));
    return () => unsub();
  }, []);

  // 2. Firestore Listener (Rule 1 & 3: Strict path & guarded by user)
  useEffect(() => {
    if (!user || !db) return;
    const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'academy', 'profile');
    const unsub = onSnapshot(
      docRef,
      (snap) => {
        if (snap.exists()) {
          setUserData(prev => ({ ...prev, ...snap.data() }));
          setSyncStatus('synced');
        } else {
          setDoc(docRef, DEFAULT_USER_DATA).catch(() => {});
        }
      },
      (err) => {
        console.warn('Firestore snapshot error:', err);
        setSyncStatus('local');
      }
    );
    return () => unsub();
  }, [user]);

  // Helper to update state & persist to Firestore
  const updateUserData = (updater) => {
    setUserData(prev => {
      const next = typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      if (user && db) {
        setSyncStatus('syncing');
        const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'academy', 'profile');
        setDoc(docRef, next, { merge: true })
          .then(() => setSyncStatus('synced'))
          .catch(() => setSyncStatus('local'));
      }
      return next;
    });
  };

  // Derived Progress Metrics
  const subjectProgress = useMemo(() => {
    const res = {};
    Object.values(SUBJECTS_CONFIG).forEach(sub => {
      const done = sub.topics.filter(tp => userData.completedTopics.includes(tp)).length;
      res[sub.id] = Math.round((done / sub.topics.length) * 100);
    });
    return res;
  }, [userData.completedTopics]);

  const overallPrepPercent = useMemo(() => {
    const vals = Object.values(subjectProgress);
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }, [subjectProgress]);

  const avgAccuracy = useMemo(() => {
    if (!userData.mockHistory.length) return 0;
    const sum = userData.mockHistory.reduce((acc, m) => acc + m.accuracy, 0);
    return (sum / userData.mockHistory.length).toFixed(1);
  }, [userData.mockHistory]);

  const navItems = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    { id: 'subjects', label: t.nav.subjects, icon: BookOpen },
    { id: 'aiTeacher', label: t.nav.aiTeacher, icon: Bot, badge: 'AI' },
    { id: 'pdfGen', label: t.nav.pdfGen, icon: FileUp, badge: 'NEW' },
    { id: 'mockTest', label: t.nav.mockTest, icon: ClipboardCheck, badge: '100Q' },
    { id: 'dailyPractice', label: t.nav.dailyPractice, icon: Flame },
    { id: 'planner', label: t.nav.planner, icon: CalendarClock },
    { id: 'formulaBook', label: t.nav.formulaBook, icon: Calculator },
    { id: 'progress', label: t.nav.progress, icon: TrendingUp }
  ];

  const handleNavigate = (tabId) => {
    setActiveTab(tabId);
    setMobileMenuOpen(false);
  };

  const handleAskAiWithPrompt = (promptText) => {
    setAiPrefillPrompt(promptText);
    handleNavigate('aiTeacher');
  };

  const handlePracticeTopic = (subjectId, topicName) => {
    setSelectedSubjectHub(subjectId);
    setSelectedTopicHub(topicName);
    handleNavigate('subjects');
  };

  return (
    <div className={darkMode ? 'dark' : ''}>
      <div className="min-h-screen flex bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200 font-sans">
        
        {/* Mobile Drawer Backdrop */}
        {mobileMenuOpen && (
          <div
            className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}

        {/* Sidebar Navigation */}
        <aside
          className={`fixed lg:sticky top-0 left-0 z-50 h-screen flex flex-col border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 transition-all duration-300 ${
            mobileMenuOpen ? 'translate-x-0 w-72' : '-translate-x-full lg:translate-x-0'
          } ${sidebarOpen ? 'lg:w-72' : 'lg:w-20'}`}
        >
          {/* Brand Logo */}
          <div className="h-16 flex items-center justify-between px-4 border-b border-slate-200 dark:border-slate-800">
            <div className="flex items-center gap-3 overflow-hidden">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-indigo-600 to-blue-500 flex items-center justify-center text-white font-bold shadow-lg shadow-indigo-500/30 shrink-0">
                <Brain className="w-6 h-6" />
              </div>
              {sidebarOpen && (
                <div className="min-w-0">
                  <h1 className="font-extrabold text-sm tracking-tight truncate bg-gradient-to-r from-indigo-600 to-blue-500 dark:from-indigo-400 dark:to-cyan-400 bg-clip-text text-transparent">
                    ANIL SSC CHSL
                  </h1>
                  <p className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 tracking-wider uppercase truncate">
                    AI ACADEMY
                  </p>
                </div>
              )}
            </div>
            <button
              onClick={() => setSidebarOpen(!sidebarOpen)}
              className="hidden lg:flex p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              title="Toggle Sidebar"
            >
              {sidebarOpen ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMobileMenuOpen(false)}
              className="lg:hidden p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Nav Links */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1.5">
            {navItems.map(item => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                    isActive
                      ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                  }`}
                >
                  <Icon className="w-5 h-5 shrink-0" />
                  {sidebarOpen && (
                    <span className="flex-1 text-left truncate">{item.label}</span>
                  )}
                  {sidebarOpen && item.badge && (
                    <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-600 dark:text-indigo-300'
                    }`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Bottom Profile & Sync Status */}
          {sidebarOpen && (
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70 flex items-center gap-3">
                <div className="w-9 h-9 rounded-full bg-gradient-to-tr from-amber-500 to-orange-500 flex items-center justify-center text-white font-bold text-sm shrink-0">
                  {userData.studentName.charAt(0)}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-bold truncate">{userData.studentName}</p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                    <span className={`w-2 h-2 rounded-full ${syncStatus === 'synced' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {syncStatus === 'synced' ? 'Cloud Synced' : 'Guest Session'}
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>

        {/* Main Content Area */}
        <div className="flex-1 flex flex-col min-w-0">
          {/* Top Header */}
          <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between border-b border-slate-200 dark:border-slate-800 bg-white/85 dark:bg-slate-900/85 backdrop-blur-md">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div>
                <h2 className="text-base sm:text-lg font-bold leading-tight">
                  {navItems.find(n => n.id === activeTab)?.label}
                </h2>
                <p className="hidden sm:block text-xs text-slate-500 dark:text-slate-400">
                  {t.tagline}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-3">
              {/* Streak Pill */}
              <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-orange-500/10 text-orange-600 dark:text-orange-400 text-xs font-bold border border-orange-500/20">
                <Flame className="w-4 h-4 fill-orange-500 text-orange-500" />
                {userData.streakDays} {t.days}
              </div>

              {/* Language Switch */}
              <button
                onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold transition"
              >
                <Languages className="w-4 h-4 text-indigo-500" />
                <span>{lang === 'en' ? 'हिंदी' : 'English'}</span>
              </button>

              {/* Theme Toggle */}
              <button
                onClick={() => setDarkMode(!darkMode)}
                className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                aria-label="Toggle theme"
              >
                {darkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-600" />}
              </button>
            </div>
          </header>

          {/* Toast Notification */}
          {toastMsg && (
            <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-indigo-600 text-white text-sm font-medium shadow-xl flex items-center gap-2 animate-bounce">
              <CheckCircle2 className="w-4 h-4" />
              {toastMsg}
            </div>
          )}

          {/* Page Body */}
          <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
            {activeTab === 'dashboard' && (
              <DashboardView
                t={t}
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                subjectProgress={subjectProgress}
                overallPrepPercent={overallPrepPercent}
                avgAccuracy={avgAccuracy}
                onNavigate={handleNavigate}
                showToast={showToast}
              />
            )}

            {activeTab === 'subjects' && (
              <SubjectsHubView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                initialSubject={selectedSubjectHub}
                initialTopic={selectedTopicHub}
                onAskAi={handleAskAiWithPrompt}
                showToast={showToast}
              />
            )}

            {activeTab === 'aiTeacher' && (
              <AiTeacherView
                lang={lang}
                userData={userData}
                prefillPrompt={aiPrefillPrompt}
                clearPrefill={() => setAiPrefillPrompt('')}
              />
            )}

            {activeTab === 'pdfGen' && (
              <PdfQuestionGeneratorView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                showToast={showToast}
              />
            )}

            {activeTab === 'mockTest' && (
              <MockTestView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                showToast={showToast}
              />
            )}

            {activeTab === 'dailyPractice' && (
              <DailyPracticeView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                showToast={showToast}
              />
            )}

            {activeTab === 'planner' && (
              <StudyPlannerView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                showToast={showToast}
              />
            )}

            {activeTab === 'formulaBook' && (
              <FormulaBookView
                lang={lang}
                userData={userData}
                updateUserData={updateUserData}
                showToast={showToast}
              />
            )}

            {activeTab === 'progress' && (
              <ProgressTrackerView
                lang={lang}
                userData={userData}
                onPracticeTopic={handlePracticeTopic}
                onAskAi={handleAskAiWithPrompt}
              />
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 1: MAIN DASHBOARD
// ============================================================================
function DashboardView({
  t, lang, userData, updateUserData, subjectProgress,
  overallPrepPercent, avgAccuracy, onNavigate, showToast
}) {
  const dailyPct = Math.min(100, Math.round((userData.todayStudiedMins / userData.dailyTargetMins) * 100));

  const toggleTask = (id) => {
    updateUserData(prev => ({
      ...prev,
      studyPlan: prev.studyPlan.map(item =>
        item.id === id ? { ...item, completed: !item.completed } : item
      )
    }));
    showToast(lang === 'hi' ? 'कार्य स्थिति अपडेट की गई!' : 'Study task updated!');
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner with Overall Readiness */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-indigo-600 via-blue-600 to-cyan-600 p-6 text-white shadow-xl">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/15 text-xs font-semibold backdrop-blur-sm">
              <Sparkles className="w-3.5 h-3.5" /> {userData.targetExam}
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              {t.welcome}
            </h2>
            <p className="text-sm text-indigo-100 max-w-xl">
              {lang === 'hi'
                ? 'आपकी तैयारी सही दिशा में है। आज के 30 गणित प्रश्न और 1 मॉक टेस्ट पूरा करके अपनी स्ट्रीक बनाए रखें।'
                : 'Your SSC CHSL preparation is on track. Complete today’s Daily 30 Maths drill and review weak chapters to boost your Tier-I score.'}
            </p>
          </div>

          {/* Circular Overall Readiness */}
          <div className="flex items-center gap-4 bg-white/10 backdrop-blur-md p-4 rounded-2xl border border-white/20 shrink-0">
            <div className="relative w-20 h-20 flex items-center justify-center">
              <svg className="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" stroke="rgba(255,255,255,0.2)" strokeWidth="7" fill="none" />
                <circle
                  cx="40" cy="40" r="34" stroke="#ffffff" strokeWidth="7" fill="none"
                  strokeDasharray={2 * Math.PI * 34}
                  strokeDashoffset={2 * Math.PI * 34 * (1 - overallPrepPercent / 100)}
                  strokeLinecap="round"
                />
              </svg>
              <span className="absolute text-lg font-extrabold">{overallPrepPercent}%</span>
            </div>
            <div>
              <p className="text-xs text-indigo-100 font-medium">{t.prepOverall}</p>
              <p className="text-sm font-bold mt-0.5">
                {userData.completedTopics.length} / 54 {lang === 'hi' ? 'टॉपिक्स पूर्ण' : 'Topics Done'}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.dailyTarget}</span>
            <Target className="w-5 h-5 text-indigo-500" />
          </div>
          <p className="text-2xl font-extrabold mt-2">
            {(userData.todayStudiedMins / 60).toFixed(1)} / {(userData.dailyTargetMins / 60).toFixed(0)} {t.hrs}
          </p>
          <div className="w-full h-2 bg-slate-100 dark:bg-slate-800 rounded-full mt-3 overflow-hidden">
            <div className="h-full bg-indigo-600 rounded-full transition-all" style={{ width: `${dailyPct}%` }} />
          </div>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.totalHours}</span>
            <Clock className="w-5 h-5 text-blue-500" />
          </div>
          <p className="text-2xl font-extrabold mt-2">{userData.totalStudyHours} {t.hrs}</p>
          <p className="text-xs text-emerald-500 font-semibold mt-2">+6.5 {t.hrs} this week</p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.streak}</span>
            <Flame className="w-5 h-5 text-orange-500 fill-orange-500" />
          </div>
          <p className="text-2xl font-extrabold mt-2">{userData.streakDays} {t.days}</p>
          <p className="text-xs text-orange-500 font-semibold mt-2">
            {lang === 'hi' ? 'शानदार निरंतरता!' : 'Keep the fire burning!'}
          </p>
        </div>

        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">{t.testsAccuracy}</span>
            <Award className="w-5 h-5 text-emerald-500" />
          </div>
          <p className="text-2xl font-extrabold mt-2">{userData.mockHistory.length} Tests • {avgAccuracy}%</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-2">
            Best: {Math.max(...userData.mockHistory.map(m => m.score), 0)} / 200
          </p>
        </div>
      </div>

      {/* Quick Launch Cards */}
      <div>
        <h3 className="text-sm font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">
          {t.quickLaunch}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { id: 'pdfGen', title: lang === 'hi' ? 'AI PDF प्रश्न जनरेटर' : 'AI PDF to Questions', sub: 'Upload PDF • OCR • Mock Test', icon: FileUp, grad: 'from-pink-600 to-rose-500' },
            { id: 'dailyPractice', title: t.todayDrill, sub: '30 Maths + 20 Reas/Eng/GK', icon: Flame, grad: 'from-orange-500 to-rose-500' },
            { id: 'mockTest', title: t.startMock, sub: '100 Qs • 60 Mins • -0.50 Neg', icon: ClipboardCheck, grad: 'from-indigo-600 to-blue-600' },
            { id: 'aiTeacher', title: t.askAi, sub: 'Hindi / English Step-by-Step', icon: Bot, grad: 'from-emerald-500 to-teal-600' },
            { id: 'formulaBook', title: t.openFormulas, sub: '18 Maths Topics + Short Tricks', icon: Calculator, grad: 'from-purple-600 to-fuchsia-600' }
          ].map(card => {
            const Icon = card.icon;
            return (
              <button
                key={card.id}
                onClick={() => onNavigate(card.id)}
                className="group text-left p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-500 transition-all shadow-sm hover:shadow-md flex items-center gap-4"
              >
                <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${card.grad} flex items-center justify-center text-white shrink-0 group-hover:scale-105 transition-transform`}>
                  <Icon className="w-6 h-6" />
                </div>
                <div className="min-w-0">
                  <p className="font-bold text-sm truncate">{card.title}</p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">{card.sub}</p>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Subject Progress & Upcoming Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Subject-wise Progress */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-5">
            <h3 className="font-bold text-base">{t.subjectProgress}</h3>
            <button
              onClick={() => onNavigate('subjects')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
            >
              {lang === 'hi' ? 'सभी विषय देखें' : 'Explore All'} <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="space-y-4">
            {Object.values(SUBJECTS_CONFIG).map(sub => {
              const pct = subjectProgress[sub.id] || 0;
              const barColor = {
                blue: 'bg-blue-500',
                purple: 'bg-purple-500',
                emerald: 'bg-emerald-500',
                amber: 'bg-amber-500'
              }[sub.color];
              return (
                <div key={sub.id}>
                  <div className="flex justify-between text-sm font-semibold mb-1.5">
                    <span>{lang === 'hi' ? sub.nameHi : sub.nameEn}</span>
                    <span>{pct}%</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                    <div className={`h-full ${barColor} rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Upcoming Study Tasks */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-base">{t.upcomingTasks}</h3>
            <button
              onClick={() => onNavigate('planner')}
              className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
            >
              {lang === 'hi' ? 'प्लानर खोलें' : 'Edit Planner'}
            </button>
          </div>
          <div className="space-y-2.5">
            {userData.studyPlan.map(task => (
              <div
                key={task.id}
                onClick={() => toggleTask(task.id)}
                className={`p-3 rounded-xl border cursor-pointer transition flex items-center gap-3 ${
                  task.completed
                    ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-900/50'
                    : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
                }`}
              >
                {task.completed
                  ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                  : <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                }
                <div className="flex-1 min-w-0">
                  <p className={`text-sm font-semibold truncate ${task.completed ? 'line-through text-slate-400' : ''}`}>
                    {task.subject}: {task.task}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{task.time}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 2: FOUR MAIN SUBJECTS LEARNING HUB
// ============================================================================
function SubjectsHubView({
  lang, userData, updateUserData, initialSubject, initialTopic, onAskAi, showToast
}) {
  const [activeSubject, setActiveSubject] = useState(initialSubject || 'maths');
  const [selectedTopic, setSelectedTopic] = useState(initialTopic || SUBJECTS_CONFIG[initialSubject || 'maths'].topics[0]);
  const [mode, setMode] = useState('lesson'); // 'lesson' | 'practice'
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const subjectObj = SUBJECTS_CONFIG[activeSubject];
  const isCompleted = userData.completedTopics.includes(selectedTopic);

  // Get relevant questions for the selected subject/topic
  const topicQuestions = useMemo(() => {
    const pool = CURATED_QUESTIONS[activeSubject] || [];
    const exact = pool.filter(q => q.topic === selectedTopic);
    return exact.length >= 3 ? exact : pool.slice(0, 5);
  }, [activeSubject, selectedTopic]);

  const toggleTopicComplete = () => {
    updateUserData(prev => {
      const exists = prev.completedTopics.includes(selectedTopic);
      return {
        ...prev,
        completedTopics: exists
          ? prev.completedTopics.filter(t => t !== selectedTopic)
          : [...prev.completedTopics, selectedTopic]
      };
    });
    showToast(isCompleted ? 'Topic marked incomplete' : 'Topic marked completed!');
  };

  const handleSubjectSwitch = (subId) => {
    setActiveSubject(subId);
    setSelectedTopic(SUBJECTS_CONFIG[subId].topics[0]);
    setMode('lesson');
    setQuizAnswers({});
    setQuizSubmitted(false);
  };

  const relatedFormula = FORMULA_BOOK_DATA.find(f => f.topic === selectedTopic);

  return (
    <div className="space-y-6">
      {/* Subject Selector Tabs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {Object.values(SUBJECTS_CONFIG).map(sub => {
          const active = activeSubject === sub.id;
          return (
            <button
              key={sub.id}
              onClick={() => handleSubjectSwitch(sub.id)}
              className={`p-3.5 rounded-2xl border text-left transition-all ${
                active
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-lg shadow-indigo-600/20'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-indigo-400'
              }`}
            >
              <p className="font-bold text-sm truncate">{lang === 'hi' ? sub.nameHi : sub.shortName}</p>
              <p className={`text-xs mt-0.5 ${active ? 'text-indigo-100' : 'text-slate-500 dark:text-slate-400'}`}>
                {sub.topics.length} {lang === 'hi' ? 'टॉपिक्स' : 'Topics'}
              </p>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Topic List */}
        <div className="lg:col-span-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 max-h-[650px] overflow-y-auto">
          <h3 className="font-bold text-sm uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3 px-2">
            {lang === 'hi' ? subjectObj.nameHi : subjectObj.nameEn}
          </h3>
          <div className="space-y-1">
            {subjectObj.topics.map((topic, idx) => {
              const done = userData.completedTopics.includes(topic);
              const active = selectedTopic === topic;
              return (
                <button
                  key={topic}
                  onClick={() => {
                    setSelectedTopic(topic);
                    setMode('lesson');
                    setQuizAnswers({});
                    setQuizSubmitted(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-sm font-medium transition ${
                    active
                      ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 font-bold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="truncate">{idx + 1}. {topic}</span>
                  {done && <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Topic Content Area */}
        <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-4">
            <div>
              <span className="text-xs font-bold uppercase text-indigo-500">{subjectObj.shortName}</span>
              <h2 className="text-xl font-extrabold mt-0.5">{selectedTopic}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={toggleTopicComplete}
                className={`px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
                  isCompleted
                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/30'
                    : 'border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                {isCompleted ? (lang === 'hi' ? 'पूर्ण' : 'Completed') : (lang === 'hi' ? 'पूर्ण चिह्नित करें' : 'Mark Complete')}
              </button>
              <button
                onClick={() => onAskAi(`Explain "${selectedTopic}" for SSC CHSL Tier-I in simple Hindi and English with 2 short tricks and 2 solved examples.`)}
                className="px-3 py-1.5 rounded-xl text-xs font-bold bg-indigo-600 text-white hover:bg-indigo-700 flex items-center gap-1.5"
              >
                <Bot className="w-4 h-4" /> {lang === 'hi' ? 'AI टीचर से समझें' : 'Learn with AI'}
              </button>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="flex gap-2">
            <button
              onClick={() => setMode('lesson')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                mode === 'lesson' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {lang === 'hi' ? 'कॉन्सेप्ट और शॉर्ट ट्रिक्स' : 'Lesson & Short Tricks'}
            </button>
            <button
              onClick={() => setMode('practice')}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
                mode === 'practice' ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {lang === 'hi' ? 'टॉपिक-वाइज MCQ अभ्यास' : 'Topic-Wise MCQ Practice'}
            </button>
          </div>

          {mode === 'lesson' ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <h4 className="font-bold text-sm text-indigo-600 dark:text-indigo-400 mb-2">
                  1. Beginner to Advanced Concept ({selectedTopic})
                </h4>
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {relatedFormula
                    ? relatedFormula.hindiExp
                    : `In SSC CHSL Tier-I, ${selectedTopic} carries 1 to 2 high-scoring questions. Focus on recognizing standard patterns, eliminating wrong options quickly, and practicing timed sets.`}
                </p>
              </div>

              {relatedFormula && (
                <div className="p-4 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-900/50 space-y-2">
                  <h4 className="font-bold text-sm text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                    <Zap className="w-4 h-4" /> Key Formula & Exam Short Trick
                  </h4>
                  <p className="font-mono text-sm font-bold bg-white dark:bg-slate-900 p-2.5 rounded-lg border border-indigo-100 dark:border-slate-800">
                    {relatedFormula.formula}
                  </p>
                  <p className="text-sm text-slate-700 dark:text-slate-300">
                    <strong>Trick:</strong> {relatedFormula.trick}
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    <strong>Example:</strong> {relatedFormula.example}
                  </p>
                </div>
              )}

              <div className="p-4 rounded-xl bg-amber-50/70 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40">
                <h4 className="font-bold text-sm text-amber-700 dark:text-amber-400 mb-1">
                  SSC CHSL Exam Strategy
                </h4>
                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  {lang === 'hi'
                    ? `इस अध्याय से हर शिफ्ट में 1-2 प्रश्न पूछे जाते हैं। पहले बेसिक समझें, फिर 30 सेकंड प्रति प्रश्न के लक्ष्य के साथ अभ्यास करें।`
                    : `Aim to solve ${selectedTopic} questions in under 35 seconds. Use option elimination and review any wrong answers immediately.`}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              {topicQuestions.map((q, idx) => {
                const chosen = quizAnswers[idx];
                return (
                  <div key={idx} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 space-y-3">
                    <p className="font-semibold text-sm">
                      Q{idx + 1}. {lang === 'hi' ? q.qHi : q.q}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {q.options.map((opt, oIdx) => {
                        let btnCls = 'border-slate-200 dark:border-slate-700 hover:border-indigo-400';
                        if (quizSubmitted) {
                          if (oIdx === q.ans) btnCls = 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold';
                          else if (chosen === oIdx) btnCls = 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400';
                        } else if (chosen === oIdx) {
                          btnCls = 'bg-indigo-600 text-white border-indigo-600';
                        }
                        return (
                          <button
                            key={oIdx}
                            disabled={quizSubmitted}
                            onClick={() => setQuizAnswers(prev => ({ ...prev, [idx]: oIdx }))}
                            className={`p-2.5 rounded-xl border text-left text-xs font-medium transition ${btnCls}`}
                          >
                            {String.fromCharCode(65 + oIdx)}. {opt}
                          </button>
                        );
                      })}
                    </div>
                    {quizSubmitted && (
                      <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/70 text-xs space-y-1">
                        <p className="font-bold text-emerald-600 dark:text-emerald-400">
                          {lang === 'hi' ? 'व्याख्या (Hindi):' : 'Step-by-Step Solution:'}
                        </p>
                        <p>{lang === 'hi' ? q.expHi : q.expEn}</p>
                      </div>
                    )}
                  </div>
                );
              })}

              <div className="flex items-center gap-3">
                {!quizSubmitted ? (
                  <button
                    onClick={() => setQuizSubmitted(true)}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold"
                  >
                    {lang === 'hi' ? 'उत्तर जांचें' : 'Submit & Analyze'}
                  </button>
                ) : (
                  <button
                    onClick={() => { setQuizAnswers({}); setQuizSubmitted(false); }}
                    className="px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm font-bold"
                  >
                    {lang === 'hi' ? 'पुनः प्रयास करें' : 'Retry Practice'}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 3: AI PERSONAL TEACHER (POWERED BY GEMINI)
// ============================================================================
function AiTeacherView({ lang, userData, prefillPrompt, clearPrefill }) {
  const [aiLang, setAiLang] = useState('Hinglish'); // 'Hindi' | 'English' | 'Hinglish'
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    {
      role: 'ai',
      text: lang === 'hi'
        ? 'नमस्ते! मैं आपका **ANIL SSC CHSL AI टीचर** हूँ। आप मुझसे गणित के कठिन सवाल हल करवा सकते हैं, शॉर्ट ट्रिक्स सीख सकते हैं, या अपने कमजोर टॉपिक्स के लिए स्टडी प्लान बनवा सकते हैं।'
        : 'Namaste! I am your **ANIL SSC CHSL AI Teacher**. Ask me to solve any Maths problem step-by-step, share exam short tricks in Hindi/English, generate fresh MCQs, or analyze your weak topics!'
    }
  ]);

  const chatEndRef = useRef(null);

  useEffect(() => {
    if (prefillPrompt) {
      setInput(prefillPrompt);
      clearPrefill();
    }
  }, [prefillPrompt, clearPrefill]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const quickPrompts = [
    'Solve a Maths problem step-by-step: A train crosses a 200m platform in 20s at 72 km/h. Find train length.',
    'Give 5 Trigonometry short tricks in Hindi for SSC CHSL',
    'Analyze my weak topics and suggest a 7-day improvement plan',
    'Generate 5 SSC CHSL Error Detection questions with answers',
    'Create a 30-day SSC CHSL Tier-I revision plan'
  ];

  const sendMessage = async (customText = null) => {
    const query = (customText ?? input).trim();
    if (!query || loading) return;

    setMessages(prev => [...prev, { role: 'user', text: query }]);
    setInput('');
    setLoading(true);

    const weakTopics = Object.entries(userData.topicStats || {})
      .filter(([, s]) => s.wrong >= s.correct)
      .map(([k]) => k)
      .join(', ');

    const systemInstruction = `You are "Anil Sir AI", an expert, warm, and encouraging SSC CHSL Tier-I & Tier-II mentor at ANIL SSC CHSL AI ACADEMY.
Respond primarily in ${aiLang} (clear, student-friendly, structured with bullet points and step-by-step solutions).
Student context: Completed ${userData.completedTopics.length}/54 topics, Avg Mock Accuracy: ${userData.mockHistory.length ? userData.mockHistory[userData.mockHistory.length - 1].accuracy : 80}%, Weak topics: ${weakTopics || 'Trigonometry, Geometry, Error Detection'}.
Always include an exam shortcut/trick whenever solving Maths or Reasoning questions.`;

    try {
      const reply = await callGeminiAPI({ prompt: query, systemInstruction });
      setMessages(prev => [...prev, { role: 'ai', text: reply }]);
    } catch (err) {
      setMessages(prev => [
        ...prev,
        { role: 'ai', text: '⚠️ Unable to reach AI Teacher right now. Please check your connection and try again.' }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8.5rem)] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-900/80">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 flex items-center justify-center text-white">
            <Bot className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-bold text-sm">ANIL AI Personal Teacher</h3>
            <p className="text-xs text-emerald-500 font-medium">● Online • Gemini AI Powered</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 bg-slate-200/70 dark:bg-slate-800 p-1 rounded-xl">
          {['Hindi', 'Hinglish', 'English'].map(l => (
            <button
              key={l}
              onClick={() => setAiLang(l)}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition ${
                aiLang === l ? 'bg-indigo-600 text-white' : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.map((m, idx) => (
          <div key={idx} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] sm:max-w-[75%] p-4 rounded-2xl text-sm whitespace-pre-wrap leading-relaxed ${
                m.role === 'user'
                  ? 'bg-indigo-600 text-white rounded-br-none'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-100 rounded-bl-none'
              }`}
            >
              {m.text}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex justify-start">
            <div className="px-4 py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin text-indigo-500" />
              AI Teacher is preparing your explanation...
            </div>
          </div>
        )}
        <div ref={chatEndRef} />
      </div>

      {/* Quick Prompts */}
      <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto">
        {quickPrompts.map((qp, i) => (
          <button
            key={i}
            onClick={() => sendMessage(qp)}
            className="shrink-0 px-3 py-1.5 rounded-full text-xs font-medium bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900 hover:bg-indigo-100 transition"
          >
            {qp.length > 42 ? qp.slice(0, 42) + '...' : qp}
          </button>
        ))}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => { e.preventDefault(); sendMessage(); }}
        className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={lang === 'hi' ? 'अपना सवाल पूछें (जैसे: Profit & Loss की ट्रिक बताएं)...' : 'Ask any SSC CHSL question, Maths problem, or study plan...'}
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

// ============================================================================
// SECTION 4: SSC CHSL TIER-I MOCK TEST SYSTEM (100 Qs, 60 MINS, TCS iON STYLE)
// ============================================================================
function MockTestView({ lang, userData, updateUserData, showToast }) {
  const [stage, setStage] = useState('intro'); // 'intro' | 'exam' | 'result'
  const [questions, setQuestions] = useState([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [answers, setAnswers] = useState({});
  const [marked, setMarked] = useState({});
  const [visited, setVisited] = useState({ 0: true });
  const [timeLeft, setTimeLeft] = useState(60 * 60); // 60 mins
  const [showSubmitModal, setShowSubmitModal] = useState(false);
  const [resultData, setResultData] = useState(null);
  const [solutionFilter, setSolutionFilter] = useState('all');

  const startExam = () => {
    const qBank = generateFullMockTest100();
    setQuestions(qBank);
    setCurrentIdx(0);
    setAnswers({});
    setMarked({});
    setVisited({ 0: true });
    setTimeLeft(60 * 60);
    setStage('exam');
  };

  const submitExam = () => {
    let correct = 0, incorrect = 0, unattempted = 0;
    const subScores = { maths: 0, reasoning: 0, english: 0, ga: 0 };

    questions.forEach((q, idx) => {
      const ans = answers[idx];
      if (ans === undefined) {
        unattempted++;
      } else if (ans === q.ans) {
        correct++;
        subScores[q.subject] += 2;
      } else {
        incorrect++;
        subScores[q.subject] -= 0.5;
      }
    });

    const totalMarks = Number((correct * 2 - incorrect * 0.5).toFixed(2));
    const attempted = correct + incorrect;
    const accuracy = attempted ? Number(((correct / attempted) * 100).toFixed(1)) : 0;
    const minsUsed = Math.max(1, Math.round((3600 - timeLeft) / 60));

    const attemptRecord = {
      id: `mock-${Date.now()}`,
      date: new Date().toISOString().split('T')[0],
      score: totalMarks,
      maxScore: 200,
      correct,
      incorrect,
      unattempted,
      accuracy,
      timeTaken: `${minsUsed}m`,
      subjectScores: subScores
    };

    setResultData(attemptRecord);
    setShowSubmitModal(false);
    setStage('result');

    updateUserData(prev => ({
      ...prev,
      mockHistory: [...prev.mockHistory, attemptRecord]
    }));
    showToast('Mock Test submitted & saved to Progress Tracker!');
  };

  // Countdown timer
  useEffect(() => {
    if (stage !== 'exam') return;
    if (timeLeft <= 0) {
      submitExam();
      return;
    }
    const timer = setInterval(() => setTimeLeft(t => t - 1), 1000);
    return () => clearInterval(timer);
  }, [stage, timeLeft]);

  const formatTime = (sec) => {
    const m = Math.floor(sec / 60).toString().padStart(2, '0');
    const s = (sec % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  if (stage === 'intro') {
    return (
      <div className="max-w-3xl mx-auto p-6 sm:p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
        <div className="text-center space-y-2">
          <span className="px-3 py-1 rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
            TCS iON Realistic Exam Interface
          </span>
          <h2 className="text-2xl font-extrabold">SSC CHSL Tier-I Full Mock Test</h2>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            100 Questions • 60 Minutes • 200 Marks • Official Marking Scheme
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
          {[
            { name: 'Maths', qs: '25 Qs', marks: '50 Marks' },
            { name: 'Reasoning', qs: '25 Qs', marks: '50 Marks' },
            { name: 'English', qs: '25 Qs', marks: '50 Marks' },
            { name: 'GA / GK', qs: '25 Qs', marks: '50 Marks' }
          ].map(s => (
            <div key={s.name} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
              <p className="font-bold text-sm">{s.name}</p>
              <p className="text-xs text-indigo-500 font-semibold">{s.qs}</p>
              <p className="text-[11px] text-slate-500">{s.marks}</p>
            </div>
          ))}
        </div>

        <ul className="text-xs sm:text-sm space-y-2 text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-xl">
          <li>• <strong>+2.00 marks</strong> for every correct answer.</li>
          <li>• <strong>-0.50 negative marking</strong> for every wrong answer.</li>
          <li>• Auto-submission when the 60-minute timer reaches 00:00.</li>
          <li>• Use Question Palette to jump across sections or Mark for Review.</li>
        </ul>

        <button
          onClick={startExam}
          className="w-full py-3.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-base shadow-lg shadow-indigo-600/25 transition"
        >
          Start SSC CHSL Tier-I Mock Test Now
        </button>
      </div>
    );
  }

  if (stage === 'result' && resultData) {
    const chartData = [
      { name: 'Maths', score: resultData.subjectScores.maths },
      { name: 'Reasoning', score: resultData.subjectScores.reasoning },
      { name: 'English', score: resultData.subjectScores.english },
      { name: 'GA / GK', score: resultData.subjectScores.ga }
    ];

    const filteredQs = questions.filter((q, idx) => {
      const a = answers[idx];
      if (solutionFilter === 'correct') return a === q.ans;
      if (solutionFilter === 'incorrect') return a !== undefined && a !== q.ans;
      if (solutionFilter === 'unattempted') return a === undefined;
      return true;
    });

    return (
      <div className="space-y-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-extrabold">Mock Test Result & Analysis</h2>
            <p className="text-xs text-slate-500">Time Taken: {resultData.timeTaken} • Date: {resultData.date}</p>
          </div>
          <button
            onClick={() => setStage('intro')}
            className="px-4 py-2 rounded-xl bg-indigo-600 text-white text-sm font-bold"
          >
            Take Another Mock Test
          </button>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: 'Total Marks', val: `${resultData.score} / 200`, cls: 'text-indigo-600 dark:text-indigo-400' },
            { label: 'Correct', val: resultData.correct, cls: 'text-emerald-500' },
            { label: 'Incorrect', val: resultData.incorrect, cls: 'text-rose-500' },
            { label: 'Unattempted', val: resultData.unattempted, cls: 'text-slate-500' },
            { label: 'Accuracy', val: `${resultData.accuracy}%`, cls: 'text-amber-500' }
          ].map(k => (
            <div key={k.label} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
              <p className="text-xs text-slate-500 font-semibold">{k.label}</p>
              <p className={`text-2xl font-extrabold mt-1 ${k.cls}`}>{k.val}</p>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-4">Subject-Wise Score Breakdown (Out of 50)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="name" />
                <YAxis domain={[0, 50]} />
                <Tooltip />
                <Bar dataKey="score" fill="#6366f1" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Detailed Solutions */}
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-bold text-base">Detailed Solutions ({filteredQs.length})</h3>
            <div className="flex gap-2">
              {['all', 'correct', 'incorrect', 'unattempted'].map(f => (
                <button
                  key={f}
                  onClick={() => setSolutionFilter(f)}
                  className={`px-3 py-1 rounded-lg text-xs font-bold capitalize ${
                    solutionFilter === f ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
                  }`}
                >
                  {f}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 max-h-[500px] overflow-y-auto pr-2">
            {filteredQs.slice(0, 30).map((q) => {
              const origIdx = q.number - 1;
              const userAns = answers[origIdx];
              return (
                <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-sm space-y-2">
                  <p className="font-bold">Q{q.number} [{q.subject.toUpperCase()}]: {lang === 'hi' ? q.qHi : q.q}</p>
                  <p className="text-xs">
                    Your Answer: <strong className={userAns === q.ans ? 'text-emerald-500' : 'text-rose-500'}>
                      {userAns !== undefined ? q.options[userAns] : 'Unattempted'}
                    </strong> | Correct: <strong className="text-emerald-600 dark:text-emerald-400">{q.options[q.ans]}</strong>
                  </p>
                  <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-lg">
                    <strong>Solution:</strong> {lang === 'hi' ? q.expHi : q.expEn}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  // EXAM INTERFACE
  const q = questions[currentIdx];
  const jumpTo = (idx) => {
    setCurrentIdx(idx);
    setVisited(prev => ({ ...prev, [idx]: true }));
  };

  const sectionOffsets = [
    { id: 'maths', label: 'Maths (1-25)', start: 0 },
    { id: 'reasoning', label: 'Reasoning (26-50)', start: 25 },
    { id: 'english', label: 'English (51-75)', start: 50 },
    { id: 'ga', label: 'GA / GK (76-100)', start: 75 }
  ];

  const answeredCount = Object.keys(answers).length;
  const markedCount = Object.values(marked).filter(Boolean).length;

  return (
    <div className="space-y-4">
      {/* Exam Top Bar */}
      <div className="p-3 sm:p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {sectionOffsets.map(sec => (
            <button
              key={sec.id}
              onClick={() => jumpTo(sec.start)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition ${
                q.subject === sec.id ? 'bg-indigo-600 text-white' : 'bg-slate-100 dark:bg-slate-800'
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3">
          <div className={`px-3 py-1.5 rounded-xl font-mono font-extrabold text-sm flex items-center gap-1.5 ${
            timeLeft < 300 ? 'bg-rose-500/15 text-rose-500 animate-pulse' : 'bg-indigo-500/10 text-indigo-600 dark:text-indigo-400'
          }`}>
            <Clock className="w-4 h-4" /> {formatTime(timeLeft)}
          </div>
          <button
            onClick={() => setShowSubmitModal(true)}
            className="px-4 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            Submit Test
          </button>
        </div>
      </div>

      {/* Main Exam Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Question Area */}
        <div className="lg:col-span-8 p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col justify-between min-h-[420px]">
          <div className="space-y-5">
            <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
              <span className="font-extrabold text-sm">Question {q.number} of 100</span>
              <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">+2.0 / -0.50</span>
            </div>
            <p className="text-base font-semibold leading-relaxed">
              {lang === 'hi' ? q.qHi : q.q}
            </p>
            <div className="space-y-2.5">
              {q.options.map((opt, oIdx) => {
                const selected = answers[currentIdx] === oIdx;
                return (
                  <button
                    key={oIdx}
                    onClick={() => setAnswers(prev => ({ ...prev, [currentIdx]: oIdx }))}
                    className={`w-full p-3.5 rounded-xl border text-left text-sm font-medium transition flex items-center gap-3 ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                    }`}
                  >
                    <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                      selected ? 'bg-white text-indigo-600' : 'bg-slate-100 dark:bg-slate-800'
                    }`}>
                      {String.fromCharCode(65 + oIdx)}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-6 mt-6 border-t border-slate-200 dark:border-slate-800">
            <div className="flex gap-2">
              <button
                onClick={() => {
                  setMarked(prev => ({ ...prev, [currentIdx]: !prev[currentIdx] }));
                  if (currentIdx < 99) jumpTo(currentIdx + 1);
                }}
                className="px-3 py-2 rounded-xl bg-purple-600/15 text-purple-600 dark:text-purple-300 text-xs font-bold"
              >
                Mark for Review & Next
              </button>
              <button
                onClick={() => setAnswers(prev => { const n = { ...prev }; delete n[currentIdx]; return n; })}
                className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
              >
                Clear Response
              </button>
            </div>
            <div className="flex gap-2">
              <button
                disabled={currentIdx === 0}
                onClick={() => jumpTo(currentIdx - 1)}
                className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 disabled:opacity-40 text-xs font-bold"
              >
                Previous
              </button>
              <button
                onClick={() => currentIdx < 99 ? jumpTo(currentIdx + 1) : setShowSubmitModal(true)}
                className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                {currentIdx < 99 ? 'Save & Next' : 'Finish & Submit'}
              </button>
            </div>
          </div>
        </div>

        {/* TCS iON Question Palette */}
        <div className="lg:col-span-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h4 className="font-bold text-sm">Question Palette</h4>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-semibold">
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-emerald-500" /> Answered ({answeredCount})</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-purple-500" /> Marked ({markedCount})</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-rose-500" /> Not Answered</div>
            <div className="flex items-center gap-1.5"><span className="w-3 h-3 rounded bg-slate-300 dark:bg-slate-700" /> Not Visited</div>
          </div>
          <div className="grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-1.5 max-h-[320px] overflow-y-auto pr-1">
            {questions.map((_, idx) => {
              const isAns = answers[idx] !== undefined;
              const isMrk = marked[idx];
              const isVis = visited[idx];
              let cls = 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';
              if (isAns && isMrk) cls = 'bg-purple-600 text-white ring-2 ring-emerald-400';
              else if (isMrk) cls = 'bg-purple-500 text-white';
              else if (isAns) cls = 'bg-emerald-500 text-white';
              else if (isVis) cls = 'bg-rose-500 text-white';

              return (
                <button
                  key={idx}
                  onClick={() => jumpTo(idx)}
                  className={`h-8 rounded-lg text-xs font-bold transition ${cls} ${currentIdx === idx ? 'ring-2 ring-indigo-500 scale-105' : ''}`}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Custom Submit Confirmation Modal (No browser confirm()) */}
      {showSubmitModal && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4 shadow-2xl">
            <h3 className="text-lg font-extrabold">Submit SSC CHSL Mock Test?</h3>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              You have answered <strong>{answeredCount} / 100</strong> questions with <strong>{formatTime(timeLeft)}</strong> remaining.
            </p>
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setShowSubmitModal(false)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold"
              >
                Resume Exam
              </button>
              <button
                onClick={submitExam}
                className="px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold"
              >
                Confirm Submit
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SECTION 5: DAILY PRACTICE DRILLS (30 MATHS, 20 REAS, 20 ENG, 20 GK)
// ============================================================================
function DailyPracticeView({ lang, showToast }) {
  const packs = [
    { id: 'maths', title: 'Daily 30 Maths MCQs', count: 30, color: 'from-blue-600 to-indigo-600' },
    { id: 'reasoning', title: 'Daily 20 Reasoning MCQs', count: 20, color: 'from-purple-600 to-fuchsia-600' },
    { id: 'english', title: 'Daily 20 English Questions', count: 20, color: 'from-emerald-500 to-teal-600' },
    { id: 'ga', title: 'Daily 20 GK Questions', count: 20, color: 'from-amber-500 to-orange-600' }
  ];

  const [activePack, setActivePack] = useState(packs[0]);
  const [questions, setQuestions] = useState(() => generateDailyPack('maths', 30));
  const [idx, setIdx] = useState(0);
  const [selected, setSelected] = useState({});
  const [aiLoading, setAiLoading] = useState(false);

  const switchPack = (pack) => {
    setActivePack(pack);
    setQuestions(generateDailyPack(pack.id, pack.count));
    setIdx(0);
    setSelected({});
  };

  const generateAiFresh = async () => {
    setAiLoading(true);
    try {
      const schema = {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            topic: { type: 'STRING' },
            q: { type: 'STRING' },
            qHi: { type: 'STRING' },
            options: { type: 'ARRAY', items: { type: 'STRING' } },
            ans: { type: 'INTEGER' },
            expEn: { type: 'STRING' },
            expHi: { type: 'STRING' }
          },
          required: ['topic', 'q', 'qHi', 'options', 'ans', 'expEn', 'expHi']
        }
      };
      const fresh = await callGeminiAPI({
        prompt: `Generate 5 fresh, realistic SSC CHSL Tier-I MCQs for ${activePack.title}. Provide both English (q, expEn) and Hindi (qHi, expHi), 4 options, and 0-based ans index.`,
        responseSchema: schema
      });
      if (Array.isArray(fresh) && fresh.length > 0) {
        setQuestions(fresh.map((item, i) => ({ ...item, id: `ai-daily-${i}`, number: i + 1 })));
        setIdx(0);
        setSelected({});
        showToast('5 Fresh AI Questions Generated!');
      }
    } catch {
      showToast('Could not generate AI questions right now.');
    } finally {
      setAiLoading(false);
    }
  };

  const q = questions[idx];
  const chosen = selected[idx];
  const correctCount = Object.entries(selected).filter(([i, a]) => questions[i]?.ans === a).length;
  const attemptedCount = Object.keys(selected).length;

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {packs.map(p => (
          <button
            key={p.id}
            onClick={() => switchPack(p)}
            className={`p-4 rounded-2xl text-left text-white bg-gradient-to-br ${p.color} transition-all ${
              activePack.id === p.id ? 'ring-4 ring-indigo-400/50 scale-[1.02]' : 'opacity-80 hover:opacity-100'
            }`}
          >
            <p className="font-extrabold text-sm">{p.title}</p>
            <p className="text-xs opacity-90 mt-1">{p.count} Questions</p>
          </button>
        ))}
      </div>

      {/* Live Score Bar + AI Fresh Button */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4 text-sm font-bold">
          <span>Q {idx + 1} / {questions.length}</span>
          <span className="text-emerald-500">Correct: {correctCount}</span>
          <span className="text-indigo-500">
            Accuracy: {attemptedCount ? Math.round((correctCount / attemptedCount) * 100) : 0}%
          </span>
        </div>
        <button
          onClick={generateAiFresh}
          disabled={aiLoading}
          className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
        >
          <Sparkles className="w-4 h-4" />
          {aiLoading ? 'Generating...' : 'AI Generate Fresh Questions'}
        </button>
      </div>

      {/* Question Card */}
      {q && (
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
          <div className="flex items-center justify-between">
            <span className="px-2.5 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
              {q.topic}
            </span>
          </div>
          <p className="text-base font-bold leading-relaxed">{lang === 'hi' ? q.qHi : q.q}</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {q.options.map((opt, oIdx) => {
              let cls = 'border-slate-200 dark:border-slate-700 hover:border-indigo-400';
              if (chosen !== undefined) {
                if (oIdx === q.ans) cls = 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300 font-bold';
                else if (oIdx === chosen) cls = 'bg-rose-500/15 border-rose-500 text-rose-600 dark:text-rose-400';
              }
              return (
                <button
                  key={oIdx}
                  disabled={chosen !== undefined}
                  onClick={() => setSelected(prev => ({ ...prev, [idx]: oIdx }))}
                  className={`p-3.5 rounded-xl border text-left text-sm font-medium transition ${cls}`}
                >
                  {String.fromCharCode(65 + oIdx)}. {opt}
                </button>
              );
            })}
          </div>

          {chosen !== undefined && (
            <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-1 text-sm">
              <p className={`font-bold ${chosen === q.ans ? 'text-emerald-500' : 'text-rose-500'}`}>
                {chosen === q.ans ? '✓ Correct Answer!' : '✗ Incorrect Answer'}
              </p>
              <p className="text-slate-700 dark:text-slate-300">{lang === 'hi' ? q.expHi : q.expEn}</p>
            </div>
          )}

          <div className="flex justify-between pt-2">
            <button
              disabled={idx === 0}
              onClick={() => setIdx(i => i - 1)}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-sm font-bold"
            >
              Previous
            </button>
            <button
              disabled={idx === questions.length - 1}
              onClick={() => setIdx(i => i + 1)}
              className="px-5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 text-white text-sm font-bold"
            >
              Next Question
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================================
// SECTION 6: SMART STUDY PLANNER + BUILT-IN STUDY TIMER
// ============================================================================
function StudyPlannerView({ lang, userData, updateUserData, showToast }) {
  const [newSubject, setNewSubject] = useState('Mathematics');
  const [newTask, setNewTask] = useState('');
  const [newTime, setNewTime] = useState('07:00 PM - 08:00 PM');

  // Study Timer State
  const [timerRunning, setTimerRunning] = useState(false);
  const [seconds, setSeconds] = useState(0);

  useEffect(() => {
    if (!timerRunning) return;
    const id = setInterval(() => setSeconds(s => s + 1), 1000);
    return () => clearInterval(id);
  }, [timerRunning]);

  const logStudySession = () => {
    const mins = Math.max(1, Math.round(seconds / 60));
    updateUserData(prev => ({
      ...prev,
      todayStudiedMins: prev.todayStudiedMins + mins,
      totalStudyHours: Number((prev.totalStudyHours + mins / 60).toFixed(2))
    }));
    setTimerRunning(false);
    setSeconds(0);
    showToast(`Logged ${mins} minutes to your Study Progress!`);
  };

  const addBlock = (e) => {
    e.preventDefault();
    if (!newTask.trim()) return;
    const block = {
      id: `p-${Date.now()}`,
      subject: newSubject,
      task: newTask.trim(),
      time: newTime,
      durationMins: 60,
      completed: false
    };
    updateUserData(prev => ({ ...prev, studyPlan: [...prev.studyPlan, block] }));
    setNewTask('');
    showToast('Study block added!');
  };

  const deleteBlock = (id) => {
    updateUserData(prev => ({ ...prev, studyPlan: prev.studyPlan.filter(p => p.id !== id) }));
  };

  const toggleBlock = (id) => {
    updateUserData(prev => ({
      ...prev,
      studyPlan: prev.studyPlan.map(p => p.id === id ? { ...p, completed: !p.completed } : p)
    }));
  };

  const fmtTimer = (s) => {
    const h = Math.floor(s / 3600).toString().padStart(2, '0');
    const m = Math.floor((s % 3600) / 60).toString().padStart(2, '0');
    const sec = (s % 60).toString().padStart(2, '0');
    return `${h}:${m}:${sec}`;
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Timetable */}
      <div className="lg:col-span-8 space-y-4">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
          <h3 className="font-bold text-lg">Daily SSC CHSL Timetable (6 Hours Target)</h3>
          <div className="space-y-2.5">
            {userData.studyPlan.map(item => (
              <div
                key={item.id}
                className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/50 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 cursor-pointer" onClick={() => toggleBlock(item.id)}>
                  {item.completed
                    ? <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0" />
                    : <Circle className="w-5 h-5 text-slate-400 shrink-0" />
                  }
                  <div>
                    <p className={`font-bold text-sm ${item.completed ? 'line-through text-slate-400' : ''}`}>
                      {item.subject} — {item.task}
                    </p>
                    <p className="text-xs text-slate-500">{item.time}</p>
                  </div>
                </div>
                <button
                  onClick={() => deleteBlock(item.id)}
                  className="p-2 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        {/* Add Custom Block */}
        <form onSubmit={addBlock} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-3">
          <select
            value={newSubject}
            onChange={(e) => setNewSubject(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-medium outline-none"
          >
            <option>Mathematics</option>
            <option>Reasoning</option>
            <option>English</option>
            <option>General Awareness</option>
            <option>Mock Test & Revision</option>
          </select>
          <input
            type="text"
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            placeholder="Topic / Task..."
            className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
          />
          <input
            type="text"
            value={newTime}
            onChange={(e) => setNewTime(e.target.value)}
            placeholder="Timing..."
            className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none"
          />
          <button
            type="submit"
            className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold flex items-center justify-center gap-1.5"
          >
            <Plus className="w-4 h-4" /> Add Block
          </button>
        </form>
      </div>

      {/* Right: Built-in Focus Study Timer */}
      <div className="lg:col-span-4 p-6 rounded-2xl bg-gradient-to-br from-indigo-600 to-blue-700 text-white shadow-xl flex flex-col justify-between space-y-6 h-fit">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider bg-white/15 px-3 py-1 rounded-full">
            Live Study Timer
          </span>
          <h3 className="text-xl font-extrabold mt-3">Focus Stopwatch</h3>
          <p className="text-xs text-indigo-100 mt-1">
            Track your active study time and log it directly to your daily target.
          </p>
        </div>

        <div className="text-center py-6 bg-white/10 rounded-2xl backdrop-blur-sm">
          <p className="font-mono text-4xl font-extrabold tracking-widest">{fmtTimer(seconds)}</p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={() => setTimerRunning(!timerRunning)}
            className="flex-1 py-2.5 rounded-xl bg-white text-indigo-700 font-bold text-sm flex items-center justify-center gap-1.5"
          >
            {timerRunning ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            {timerRunning ? 'Pause' : 'Start'}
          </button>
          <button
            onClick={() => { setTimerRunning(false); setSeconds(0); }}
            className="p-2.5 rounded-xl bg-white/15 hover:bg-white/25"
            title="Reset"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>

        <button
          disabled={seconds < 10}
          onClick={logStudySession}
          className="w-full py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-600 disabled:opacity-40 text-white font-bold text-sm"
        >
          Log Session to Study Hours
        </button>
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 7: MATHS FORMULA BOOK (ALL 18 TOPICS + SEARCH + BOOKMARKS)
// ============================================================================
function FormulaBookView({ userData, updateUserData, showToast }) {
  const [search, setSearch] = useState('');
  const [topicFilter, setTopicFilter] = useState('All');
  const [bookmarkedOnly, setBookmarkedOnly] = useState(false);

  const toggleBookmark = (id) => {
    updateUserData(prev => {
      const exists = prev.bookmarkedFormulas.includes(id);
      return {
        ...prev,
        bookmarkedFormulas: exists
          ? prev.bookmarkedFormulas.filter(f => f !== id)
          : [...prev.bookmarkedFormulas, id]
      };
    });
    showToast('Bookmark updated!');
  };

  const filtered = FORMULA_BOOK_DATA.filter(f => {
    if (bookmarkedOnly && !userData.bookmarkedFormulas.includes(f.id)) return false;
    if (topicFilter !== 'All' && f.topic !== topicFilter) return false;
    if (search.trim()) {
      const q = search.toLowerCase();
      return (
        f.topic.toLowerCase().includes(q) ||
        f.title.toLowerCase().includes(q) ||
        f.formula.toLowerCase().includes(q) ||
        f.hindiExp.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      {/* Search & Filters */}
      <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800">
          <Search className="w-4 h-4 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search formula, topic, or trick..."
            className="bg-transparent text-sm outline-none w-full"
          />
        </div>
        <select
          value={topicFilter}
          onChange={(e) => setTopicFilter(e.target.value)}
          className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-medium outline-none"
        >
          <option value="All">All 18 Maths Topics</option>
          {SUBJECTS_CONFIG.maths.topics.map(tp => (
            <option key={tp} value={tp}>{tp}</option>
          ))}
        </select>
        <button
          onClick={() => setBookmarkedOnly(!bookmarkedOnly)}
          className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 border transition ${
            bookmarkedOnly
              ? 'bg-amber-500 text-white border-amber-500'
              : 'border-slate-300 dark:border-slate-700'
          }`}
        >
          <BookmarkCheck className="w-4 h-4" /> Bookmarked ({userData.bookmarkedFormulas.length})
        </button>
      </div>

      {/* Formula Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map(item => {
          const isBm = userData.bookmarkedFormulas.includes(item.id);
          return (
            <div key={item.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase text-indigo-500">{item.topic}</span>
                  <h4 className="font-bold text-base">{item.title}</h4>
                </div>
                <button
                  onClick={() => toggleBookmark(item.id)}
                  className={`p-2 rounded-xl transition ${isBm ? 'text-amber-500 bg-amber-500/10' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'}`}
                >
                  {isBm ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
                </button>
              </div>

              <div className="p-3 rounded-xl bg-indigo-50 dark:bg-indigo-950/40 font-mono text-sm font-bold text-indigo-700 dark:text-indigo-300">
                {item.formula}
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <strong>हिंदी व्याख्या:</strong> {item.hindiExp}
              </p>
              <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                <strong>⚡ Short Trick:</strong> {item.trick}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                <strong>Example:</strong> {item.example}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 8: PROGRESS TRACKER & ANALYTICS
// ============================================================================
function ProgressTrackerView({ userData, onPracticeTopic, onAskAi }) {
  const weakChapters = Object.entries(userData.topicStats || {})
    .filter(([, s]) => s.wrong >= s.correct)
    .map(([topic, s]) => ({ topic, ...s }));

  const strongChapters = Object.entries(userData.topicStats || {})
    .filter(([, s]) => s.correct > s.wrong)
    .map(([topic, s]) => ({ topic, ...s }));

  return (
    <div className="space-y-6">
      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-4">Mock Test Score & Accuracy Trend</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={userData.mockHistory}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="date" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line type="monotone" dataKey="score" name="Score (/200)" stroke="#6366f1" strokeWidth={3} />
                <Line type="monotone" dataKey="accuracy" name="Accuracy (%)" stroke="#10b981" strokeWidth={3} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
          <h3 className="font-bold text-base mb-4">Weekly Daily Study Hours</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={userData.weeklyStudyHours}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="day" />
                <YAxis />
                <Tooltip />
                <Area type="monotone" dataKey="hours" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} strokeWidth={2.5} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Weak vs Strong Chapters */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-bold text-base text-rose-500">Weak Chapters (Needs Focus)</h3>
          {weakChapters.map(ch => (
            <div key={ch.topic} className="p-3 rounded-xl bg-rose-500/5 border border-rose-500/20 flex items-center justify-between gap-2">
              <div>
                <p className="font-bold text-sm">{ch.topic}</p>
                <p className="text-xs text-slate-500">Correct: {ch.correct} • Wrong: {ch.wrong}</p>
              </div>
              <div className="flex gap-1.5">
                <button
                  onClick={() => onPracticeTopic('maths', ch.topic)}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-bold"
                >
                  Practice
                </button>
                <button
                  onClick={() => onAskAi(`Help me master my weak SSC CHSL topic: ${ch.topic}. Give core concepts and 3 short tricks in Hindi.`)}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-bold"
                >
                  Ask AI
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
          <h3 className="font-bold text-base text-emerald-500">Strong Chapters</h3>
          {strongChapters.map(ch => (
            <div key={ch.topic} className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex items-center justify-between">
              <div>
                <p className="font-bold text-sm">{ch.topic}</p>
                <p className="text-xs text-slate-500">Correct: {ch.correct} • Wrong: {ch.wrong}</p>
              </div>
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
                {Math.round((ch.correct / (ch.correct + ch.wrong)) * 100)}% Acc
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Mock Test History Table */}
      <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-x-auto">
        <h3 className="font-bold text-base mb-4">Mock Test History</h3>
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 uppercase">
              <th className="py-2.5 px-3">Date</th>
              <th className="py-2.5 px-3">Score (/200)</th>
              <th className="py-2.5 px-3">Correct / Wrong</th>
              <th className="py-2.5 px-3">Accuracy</th>
              <th className="py-2.5 px-3">Time</th>
            </tr>
          </thead>
          <tbody>
            {userData.mockHistory.map(m => (
              <tr key={m.id} className="border-b border-slate-100 dark:border-slate-800/60">
                <td className="py-3 px-3 font-medium">{m.date}</td>
                <td className="py-3 px-3 font-extrabold text-indigo-600 dark:text-indigo-400">{m.score}</td>
                <td className="py-3 px-3">{m.correct} / {m.incorrect}</td>
                <td className="py-3 px-3 font-bold text-emerald-500">{m.accuracy}%</td>
                <td className="py-3 px-3 text-slate-500">{m.timeTaken}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ============================================================================
// SECTION 9: ANIL AI PDF QUESTION GENERATOR (FLAGSHIP MODULE)
// ============================================================================
function PdfQuestionGeneratorView({ lang, userData, updateUserData, showToast }) {
  const [subTab, setSubTab] = useState('upload'); // 'upload' | 'generate' | 'mock' | 'assistant' | 'bank'

  // PDF Document & Extraction State
  const [pdfFile, setPdfFile] = useState(null);
  const [pdfDocObj, setPdfDocObj] = useState(null);
  const [pdfMeta, setPdfMeta] = useState(null); // { name, sizeStr, numPages, wordCount, headings }
  const [pagesData, setPagesData] = useState([]); // [{ pageNumber, text, status: 'text'|'ocr'|'unreadable', charCount }]
  const [extracting, setExtracting] = useState(false);
  const [extractProgress, setExtractProgress] = useState({ pct: 0, msg: '' });
  const [pdfError, setPdfError] = useState(null);
  const [needsPassword, setNeedsPassword] = useState(false);
  const [pdfPassword, setPdfPassword] = useState('');
  const [ocrLang, setOcrLang] = useState('eng+hin'); // 'eng' | 'eng+hin'
  const [enableAutoOcr, setEnableAutoOcr] = useState(true);

  // Preview Canvas State
  const [previewPage, setPreviewPage] = useState(1);
  const [zoom, setZoom] = useState(1.1);
  const [showExtractedDrawer, setShowExtractedDrawer] = useState(false);
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // Question Generation Settings & Output
  const [genSettings, setGenSettings] = useState({
    count: 10,
    difficulty: 'Mixed',
    language: 'Both',
    type: 'MCQ',
    scope: 'entire', // 'entire' | 'range'
    pageFrom: 1,
    pageTo: 1,
    examMode: true,
    subject: 'Mixed'
  });
  const [generating, setGenerating] = useState(false);
  const [genProgress, setGenProgress] = useState('');
  const [generatedQuestions, setGeneratedQuestions] = useState([]);
  const [expandedSolutions, setExpandedSolutions] = useState({});

  // PDF Mock Test State
  const [mockQuestions, setMockQuestions] = useState([]);
  const [mockActive, setMockActive] = useState(false);
  const [mockSubmitted, setMockSubmitted] = useState(false);
  const [mockIdx, setMockIdx] = useState(0);
  const [mockAnswers, setMockAnswers] = useState({});
  const [mockMarked, setMockMarked] = useState({});
  const [mockVisited, setMockVisited] = useState({ 0: true });
  const [mockTimeLeft, setMockTimeLeft] = useState(600);
  const [mockSubmitModal, setMockSubmitModal] = useState(false);
  const [mockResult, setMockResult] = useState(null);

  // Ask My PDF Assistant State
  const [pdfChat, setPdfChat] = useState([
    {
      role: 'ai',
      text: lang === 'hi'
        ? 'नमस्ते! अपनी PDF अपलोड करें और मुझसे किसी भी पेज, फॉर्मूला या अध्याय के बारे में पूछें। मैं केवल आपकी PDF के आधार पर पेज नंबर के साथ उत्तर दूँगा।'
        : 'Upload any SSC CHSL study PDF and ask me anything! I will answer strictly from your uploaded PDF and cite exact [Page X] references.'
    }
  ]);
  const [pdfChatInput, setPdfChatInput] = useState('');
  const [pdfChatLoading, setPdfChatLoading] = useState(false);

  // Question Bank Filter & Export State
  const [bankSearch, setBankSearch] = useState('');
  const [bankSubject, setBankSubject] = useState('All');
  const [bankDiff, setBankDiff] = useState('All');
  const [bankType, setBankType] = useState('All');
  const [bankBookmarkedOnly, setBankBookmarkedOnly] = useState(false);
  const [bankIncorrectOnly, setBankIncorrectOnly] = useState(false);
  const [exportIncludeAnswers, setExportIncludeAnswers] = useState(true);
  const [exportIncludePages, setExportIncludePages] = useState(true);

  const savedBank = userData.pdfQuestionBank || [];

  // --------------------------------------------------------------------------
  // A. PDF.js & Tesseract.js Processing Logic
  // --------------------------------------------------------------------------
  const processPdfFile = async (file, password = '') => {
    if (!file) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPdfError('Invalid file format. Please upload a valid .pdf document.');
      return;
    }

    setPdfFile(file);
    setPdfError(null);
    setNeedsPassword(false);
    setExtracting(true);
    setExtractProgress({ pct: 5, msg: 'Loading PDF.js engine...' });

    try {
      await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js');
      const pdfjsLib = window.pdfjsLib;
      pdfjsLib.GlobalWorkerOptions.workerSrc =
        'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer, password: password || undefined });
      const pdf = await loadingTask.promise;

      setPdfDocObj(pdf);
      const totalPages = pdf.numPages;
      const extractedPages = [];
      let totalWords = 0;
      const detectedHeadings = [];

      for (let p = 1; p <= totalPages; p++) {
        setExtractProgress({
          pct: Math.round((p / totalPages) * 85),
          msg: `Reading Page ${p} of ${totalPages}...`
        });

        const page = await pdf.getPage(p);
        const textContent = await page.getTextContent();
        let pageText = textContent.items.map(i => i.str).join(' ').replace(/\s+/g, ' ').trim();
        let status = 'text';

        // Detect scanned/handwritten page (< 30 chars) -> Run OCR if enabled
        if (pageText.length < 30) {
          if (enableAutoOcr) {
            try {
              setExtractProgress({
                pct: Math.round((p / totalPages) * 85),
                msg: `Scanned page detected! Running OCR (${ocrLang}) on Page ${p}/${totalPages}...`
              });
              await loadExternalScript('https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js');
              const viewport = page.getViewport({ scale: 1.5 });
              const offCanvas = document.createElement('canvas');
              offCanvas.width = viewport.width;
              offCanvas.height = viewport.height;
              const ctx = offCanvas.getContext('2d');
              await page.render({ canvasContext: ctx, viewport }).promise;

              const ocrRes = await window.Tesseract.recognize(offCanvas, ocrLang);
              const ocrText = (ocrRes?.data?.text || '').replace(/\s+/g, ' ').trim();
              if (ocrText.length >= 15) {
                pageText = ocrText;
                status = 'ocr';
              } else {
                status = 'unreadable';
              }
            } catch {
              status = 'unreadable';
            }
          } else {
            status = 'unreadable';
          }
        }

        const words = pageText ? pageText.split(/\s+/).length : 0;
        totalWords += words;
        if (pageText && detectedHeadings.length < 6) {
          const snippet = pageText.slice(0, 55).trim();
          if (snippet) detectedHeadings.push(`Page ${p}: ${snippet}...`);
        }

        extractedPages.push({
          pageNumber: p,
          text: pageText,
          status,
          charCount: pageText.length
        });
      }

      setPagesData(extractedPages);
      setPdfMeta({
        name: file.name,
        sizeStr: file.size > 1024 * 1024
          ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.round(file.size / 1024)} KB`,
        numPages: totalPages,
        wordCount: totalWords,
        headings: detectedHeadings
      });
      setGenSettings(prev => ({ ...prev, pageFrom: 1, pageTo: totalPages }));
      setPreviewPage(1);
      setExtractProgress({ pct: 100, msg: 'PDF parsed successfully!' });
      showToast(`PDF loaded: ${totalPages} pages (${totalWords} words extracted)`);
    } catch (err) {
      if (err?.name === 'PasswordException') {
        setNeedsPassword(true);
        setPdfError('This PDF is password-protected. Please enter the password below to unlock it.');
      } else {
        setPdfError(`Could not read PDF: ${err?.message || 'The file may be corrupted or unsupported.'}`);
      }
    } finally {
      setExtracting(false);
    }
  };

  // Render PDF Preview Canvas whenever page, zoom, or subTab changes
  useEffect(() => {
    if (!pdfDocObj || subTab !== 'upload' || !canvasRef.current) return;
    let cancelled = false;
    (async () => {
      try {
        const page = await pdfDocObj.getPage(previewPage);
        if (cancelled) return;
        const viewport = page.getViewport({ scale: zoom });
        const canvas = canvasRef.current;
        const ctx = canvas.getContext('2d');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        await page.render({ canvasContext: ctx, viewport }).promise;
      } catch (e) {
        console.warn('Preview render error:', e);
      }
    })();
    return () => { cancelled = true; };
  }, [pdfDocObj, previewPage, zoom, subTab]);

  const clearPdf = () => {
    setPdfFile(null);
    setPdfDocObj(null);
    setPdfMeta(null);
    setPagesData([]);
    setGeneratedQuestions([]);
    setPdfError(null);
    setNeedsPassword(false);
    setPdfPassword('');
  };

  // --------------------------------------------------------------------------
  // B. Chunked Gemini Question Generator
  // --------------------------------------------------------------------------
  const handleGenerateQuestions = async () => {
    if (!pagesData.length) {
      showToast('Please upload a PDF first!');
      return;
    }

    const startP = genSettings.scope === 'range' ? Math.max(1, Number(genSettings.pageFrom)) : 1;
    const endP = genSettings.scope === 'range' ? Math.min(pagesData.length, Number(genSettings.pageTo)) : pagesData.length;
    const targetPages = pagesData.filter(p => p.pageNumber >= startP && p.pageNumber <= endP && p.status !== 'unreadable');

    if (!targetPages.length) {
      showToast('No readable text found in the selected page range.');
      return;
    }

    setGenerating(true);
    setGeneratedQuestions([]);

    // Batch size of 10 questions per Gemini call for reliability & zero truncation
    const totalTarget = Number(genSettings.count);
    const batchSize = 10;
    const numBatches = Math.ceil(totalTarget / batchSize);
    const collected = [];
    const seenStems = new Set();

    const schema = {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          question: { type: 'STRING' },
          questionHi: { type: 'STRING' },
          type: { type: 'STRING' },
          options: { type: 'ARRAY', items: { type: 'STRING' } },
          correctAnswer: { type: 'STRING' },
          explanation: { type: 'STRING' },
          pageNumber: { type: 'INTEGER' },
          topic: { type: 'STRING' },
          difficulty: { type: 'STRING' }
        },
        required: ['question', 'type', 'options', 'correctAnswer', 'explanation', 'pageNumber', 'topic', 'difficulty']
      }
    };

    try {
      for (let b = 0; b < numBatches; b++) {
        const needed = Math.min(batchSize, totalTarget - collected.length);
        setGenProgress(`Generating batch ${b + 1} of ${numBatches} (${collected.length}/${totalTarget} questions)...`);

        // Slice relevant page chunk for this batch so large PDFs are covered evenly
        const chunkStart = Math.floor((b / numBatches) * targetPages.length);
        const chunkEnd = Math.max(chunkStart + 1, Math.ceil(((b + 1) / numBatches) * targetPages.length));
        const chunkPages = targetPages.slice(chunkStart, chunkEnd);
        const contextText = chunkPages
          .map(p => `[Page ${p.pageNumber}]\n${p.text.slice(0, 3500)}`)
          .join('\n\n')
          .slice(0, 22000);

        const avoidList = collected.slice(-15).map(q => q.question.slice(0, 60)).join(' | ');

        const prompt = `You are an expert SSC CHSL exam question creator.
Generate exactly ${needed} ${genSettings.type} questions STRICTLY and EXCLUSIVELY from the uploaded PDF content below.
NEVER invent facts or questions unrelated to the PDF text.

Settings:
- Difficulty: ${genSettings.difficulty}
- Language: ${genSettings.language} (If "Both", put English in "question" and Hindi translation in "questionHi"; if "Hindi", put Hindi in both; if "English", put English in "question" and empty string in "questionHi")
- Question Type: ${genSettings.type}
  * If MCQ: provide exactly 4 options in "options" array, and "correctAnswer" MUST match one of the 4 option strings exactly.
  * If True/False: provide ["True", "False"] in "options", and "correctAnswer" as "True" or "False".
  * If One-word: provide [] in "options", and a concise exact answer in "correctAnswer".
- Subject focus: ${genSettings.subject}
- Mention the exact integer page number from the [Page X] markers in "pageNumber".
- Provide a detailed "explanation" grounded in the PDF text.
${avoidList ? `- Do NOT duplicate these already generated questions: ${avoidList}` : ''}

UPLOADED PDF CONTENT:
${contextText}`;

        const batchResult = await callGeminiAPI({ prompt, responseSchema: schema });

        if (Array.isArray(batchResult)) {
          batchResult.forEach((item, idx) => {
            const norm = (item.question || '').toLowerCase().replace(/[^a-z0-9\u0900-\u097f]/g, '').slice(0, 50);
            if (norm && !seenStems.has(norm)) {
              seenStems.add(norm);
              collected.push({
                ...item,
                id: `pdfq-${Date.now()}-${b}-${idx}`,
                subject: genSettings.subject,
                pdfSource: pdfMeta?.name || 'Uploaded PDF',
                bookmarked: false,
                incorrectCount: 0
              });
            }
          });
        }
      }

      setGeneratedQuestions(collected);
      showToast(`Generated ${collected.length} questions from your PDF!`);
    } catch (err) {
      showToast(`Generation interrupted: ${err.message}`);
    } finally {
      setGenerating(false);
      setGenProgress('');
    }
  };

  // Save single or all generated questions to Question Bank
  const saveQuestionToBank = (q) => {
    updateUserData(prev => {
      const bank = prev.pdfQuestionBank || [];
      if (bank.some(b => b.id === q.id)) return prev;
      return { ...prev, pdfQuestionBank: [q, ...bank] };
    });
    showToast('Saved to PDF Question Bank!');
  };

  const saveAllToBank = () => {
    updateUserData(prev => {
      const bank = prev.pdfQuestionBank || [];
      const existingIds = new Set(bank.map(b => b.id));
      const newOnes = generatedQuestions.filter(q => !existingIds.has(q.id));
      return { ...prev, pdfQuestionBank: [...newOnes, ...bank] };
    });
    showToast(`Saved ${generatedQuestions.length} questions to Bank!`);
  };

  // --------------------------------------------------------------------------
  // C. PDF to Mock Test Launcher & Engine
  // --------------------------------------------------------------------------
  const launchPdfMockTest = (qList) => {
    if (!qList || !qList.length) {
      showToast('No questions available to start Mock Test.');
      return;
    }
    setMockQuestions(qList);
    setMockIdx(0);
    setMockAnswers({});
    setMockMarked({});
    setMockVisited({ 0: true });
    // SSC CHSL pace: ~45 seconds per question (min 5 mins)
    setMockTimeLeft(Math.max(300, qList.length * 45));
    setMockSubmitted(false);
    setMockResult(null);
    setMockActive(true);
    setSubTab('mock');
  };

  const submitPdfMock = () => {
    let correct = 0, incorrect = 0, unattempted = 0;
    const incorrectIds = [];
    const wrongList = [];

    mockQuestions.forEach((q, idx) => {
      const ans = mockAnswers[idx];
      if (ans === undefined || String(ans).trim() === '') {
        unattempted++;
      } else {
        const isRight = String(ans).trim().toLowerCase() === String(q.correctAnswer).trim().toLowerCase();
        if (isRight) {
          correct++;
        } else {
          incorrect++;
          incorrectIds.push(q.id);
          wrongList.push(q);
        }
      }
    });

    const marksPerQ = genSettings.examMode ? 2 : 1;
    const negMarks = genSettings.examMode ? 0.5 : 0;
    const score = Number((correct * marksPerQ - incorrect * negMarks).toFixed(2));
    const maxScore = mockQuestions.length * marksPerQ;
    const attempted = correct + incorrect;
    const accuracy = attempted ? Number(((correct / attempted) * 100).toFixed(1)) : 0;

    setMockResult({ score, maxScore, correct, incorrect, unattempted, accuracy, wrongList });
    setMockSubmitted(true);
    setMockActive(false);
    setMockSubmitModal(false);

    // Flag incorrect questions in Question Bank
    if (incorrectIds.length > 0) {
      updateUserData(prev => {
        const bank = prev.pdfQuestionBank || [];
        const updatedBank = bank.map(item =>
          incorrectIds.includes(item.id)
            ? { ...item, incorrectCount: (item.incorrectCount || 0) + 1 }
            : item
        );
        // Also add any wrong questions not yet in bank
        const bankIds = new Set(updatedBank.map(b => b.id));
        const newWrong = wrongList
          .filter(w => !bankIds.has(w.id))
          .map(w => ({ ...w, incorrectCount: 1 }));
        return { ...prev, pdfQuestionBank: [...newWrong, ...updatedBank] };
      });
    }
    showToast(`PDF Mock Test Evaluated! Score: ${score} / ${maxScore}`);
  };

  useEffect(() => {
    if (!mockActive || mockSubmitted) return;
    if (mockTimeLeft <= 0) {
      submitPdfMock();
      return;
    }
    const id = setInterval(() => setMockTimeLeft(t => t - 1), 1000);
    return () => clearInterval(id);
  }, [mockActive, mockSubmitted, mockTimeLeft]);

  // --------------------------------------------------------------------------
  // D. Ask Anything From My PDF (Grounded AI Assistant)
  // --------------------------------------------------------------------------
  const sendPdfChat = async (customQuery = null) => {
    const query = (customQuery ?? pdfChatInput).trim();
    if (!query || pdfChatLoading) return;
    if (!pagesData.length) {
      showToast('Please upload a PDF first!');
      return;
    }

    setPdfChat(prev => [...prev, { role: 'user', text: query }]);
    setPdfChatInput('');
    setPdfChatLoading(true);

    // Select relevant pages if user mentions a specific page number, else send condensed full PDF
    const pageMatch = query.match(/page\s*(\d+)/i);
    let contextStr = '';
    if (pageMatch) {
      const pNum = parseInt(pageMatch[1], 10);
      const target = pagesData.find(p => p.pageNumber === pNum);
      contextStr = target
        ? `[Page ${target.pageNumber}]\n${target.text}`
        : `Page ${pNum} does not exist in this ${pagesData.length}-page PDF.`;
    } else {
      contextStr = pagesData
        .filter(p => p.status !== 'unreadable')
        .map(p => `[Page ${p.pageNumber}]\n${p.text.slice(0, 1500)}`)
        .join('\n\n')
        .slice(0, 24000);
    }

    const systemInstruction = `You are ANIL AI PDF Study Assistant for SSC CHSL.
Answer the student's question STRICTLY using ONLY the uploaded PDF content provided below.
Always cite exact page references like [Page 3].
If the requested information is NOT present in the uploaded PDF, clearly state: "This information is not available in your uploaded PDF."
Explain clearly in simple Hindi/English as requested by the student.`;

    try {
      const reply = await callGeminiAPI({
        prompt: `UPLOADED PDF CONTENT:\n${contextStr}\n\nSTUDENT QUESTION:\n${query}`,
        systemInstruction
      });
      setPdfChat(prev => [...prev, { role: 'ai', text: reply }]);
    } catch {
      setPdfChat(prev => [...prev, { role: 'ai', text: '⚠️ Could not reach AI Assistant. Please try again.' }]);
    } finally {
      setPdfChatLoading(false);
    }
  };

  // --------------------------------------------------------------------------
  // E. Export Question Bank to PDF (jsPDF)
  // --------------------------------------------------------------------------
  const exportBankAsPdf = async (listToExport) => {
    if (!listToExport.length) {
      showToast('No questions to export.');
      return;
    }
    try {
      showToast('Preparing PDF export...');
      await loadExternalScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');
      const { jsPDF } = window.jspdf;
      const docPdf = new jsPDF({ unit: 'pt', format: 'a4' });
      let y = 45;
      const margin = 40;
      const maxWidth = 515;

      docPdf.setFontSize(16);
      docPdf.text('ANIL SSC CHSL AI ACADEMY - PDF Question Bank', margin, y);
      y += 20;
      docPdf.setFontSize(10);
      docPdf.text(`Total Questions: ${listToExport.length} | Generated on: ${new Date().toLocaleDateString()}`, margin, y);
      y += 24;

      listToExport.forEach((q, idx) => {
        if (y > 740) { docPdf.addPage(); y = 45; }
        docPdf.setFontSize(11);
        const pageTag = exportIncludePages ? ` [Page ${q.pageNumber}]` : '';
        const qLines = docPdf.splitTextToSize(`Q${idx + 1}. ${q.question}${pageTag}`, maxWidth);
        docPdf.text(qLines, margin, y);
        y += qLines.length * 14 + 4;

        if (q.options && q.options.length > 0) {
          docPdf.setFontSize(10);
          q.options.forEach((opt, oIdx) => {
            if (y > 760) { docPdf.addPage(); y = 45; }
            const optLines = docPdf.splitTextToSize(`   ${String.fromCharCode(65 + oIdx)}) ${opt}`, maxWidth - 15);
            docPdf.text(optLines, margin, y);
            y += optLines.length * 13;
          });
        }

        if (exportIncludeAnswers) {
          if (y > 740) { docPdf.addPage(); y = 45; }
          docPdf.setFontSize(9.5);
          const ansLines = docPdf.splitTextToSize(`Answer: ${q.correctAnswer} | Explanation: ${q.explanation}`, maxWidth);
          docPdf.text(ansLines, margin, y + 4);
          y += ansLines.length * 12 + 12;
        } else {
          y += 10;
        }
      });

      docPdf.save(`ANIL-SSC-CHSL-Question-Bank-${Date.now()}.pdf`);
      showToast('PDF exported successfully!');
    } catch {
      showToast('PDF export failed. Please try again.');
    }
  };

  // Filtered Bank
  const filteredBank = savedBank.filter(q => {
    if (bankBookmarkedOnly && !q.bookmarked) return false;
    if (bankIncorrectOnly && !(q.incorrectCount > 0)) return false;
    if (bankSubject !== 'All' && q.subject !== bankSubject) return false;
    if (bankDiff !== 'All' && q.difficulty !== bankDiff) return false;
    if (bankType !== 'All' && q.type !== bankType) return false;
    if (bankSearch.trim()) {
      const s = bankSearch.toLowerCase();
      return (
        (q.question || '').toLowerCase().includes(s) ||
        (q.topic || '').toLowerCase().includes(s) ||
        (q.pdfSource || '').toLowerCase().includes(s)
      );
    }
    return true;
  });

  // Extraction Summary Stats
  const textPagesCount = pagesData.filter(p => p.status === 'text').length;
  const ocrPagesCount = pagesData.filter(p => p.status === 'ocr').length;
  const unreadablePages = pagesData.filter(p => p.status === 'unreadable').map(p => p.pageNumber);

  const subTabs = [
    { id: 'upload', label: '1. Upload & Preview' },
    { id: 'generate', label: '2. Generate Questions' },
    { id: 'mock', label: '3. PDF Mock Test' },
    { id: 'assistant', label: '4. Ask My PDF' },
    { id: 'bank', label: `5. Question Bank (${savedBank.length})` }
  ];

  const fmtSec = (s) => `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;

  return (
    <div className="space-y-5">
      {/* Banner & Sub-navigation */}
      <div className="p-5 rounded-2xl bg-gradient-to-r from-indigo-600 via-purple-600 to-pink-600 text-white shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider bg-white/20 px-2.5 py-1 rounded-full">
            PDF.js + OCR + Gemini AI
          </span>
          <h2 className="text-xl sm:text-2xl font-extrabold mt-1.5">ANIL AI PDF QUESTION GENERATOR</h2>
          <p className="text-xs sm:text-sm text-indigo-100">
            Upload any SSC CHSL study PDF, book, PYQ, or scanned notes → Auto-generate MCQs, Mock Tests & AI Explanations.
          </p>
        </div>
        {pdfMeta && (
          <div className="bg-white/15 backdrop-blur-md px-4 py-2.5 rounded-xl text-xs space-y-0.5">
            <p className="font-bold truncate max-w-[220px]">📄 {pdfMeta.name}</p>
            <p>{pdfMeta.numPages} Pages • {pdfMeta.sizeStr} • {pdfMeta.wordCount} words</p>
          </div>
        )}
      </div>

      {/* Sub-Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {subTabs.map(tab => (
          <button
            key={tab.id}
            onClick={() => setSubTab(tab.id)}
            className={`shrink-0 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition ${
              subTab === tab.id
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/25'
                : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-indigo-400'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ====================================================================
          SUB-TAB 1: UPLOAD, OCR & INTERACTIVE PREVIEW
         ==================================================================== */}
      {subTab === 'upload' && (
        <div className="space-y-6">
          {/* Upload Dropzone */}
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const file = e.dataTransfer.files?.[0];
              if (file) processPdfFile(file);
            }}
            className="p-8 rounded-2xl border-2 border-dashed border-indigo-400/60 dark:border-indigo-700 bg-white dark:bg-slate-900 text-center space-y-4"
          >
            <div className="w-14 h-14 mx-auto rounded-2xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
              <Upload className="w-7 h-7" />
            </div>
            <div>
              <h3 className="font-extrabold text-lg">Drag & Drop your SSC CHSL PDF here</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                Supports Study Notes, SSC CHSL Books, PYQs, Maths/Reasoning/English/GK PDFs & Scanned/Handwritten PDFs (OCR)
              </p>
            </div>

            {/* OCR Controls */}
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs">
              <label className="flex items-center gap-2 cursor-pointer font-semibold">
                <input
                  type="checkbox"
                  checked={enableAutoOcr}
                  onChange={(e) => setEnableAutoOcr(e.target.checked)}
                  className="rounded text-indigo-600"
                />
                Auto-OCR for Scanned/Handwritten Pages
              </label>
              <select
                value={ocrLang}
                onChange={(e) => setOcrLang(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
              >
                <option value="eng+hin">OCR: English + Hindi</option>
                <option value="eng">OCR: English Only (Faster)</option>
              </select>
            </div>

            <div className="flex justify-center gap-3">
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,application/pdf"
                className="hidden"
                onChange={(e) => processPdfFile(e.target.files?.[0])}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-md"
              >
                Browse PDF from Computer
              </button>
              {pdfMeta && (
                <button
                  onClick={clearPdf}
                  className="px-4 py-2.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-sm font-bold flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" /> Delete / Replace PDF
                </button>
              )}
            </div>

            {/* Progress Bar */}
            {extracting && (
              <div className="max-w-md mx-auto space-y-1.5 pt-2">
                <div className="flex justify-between text-xs font-bold text-indigo-600 dark:text-indigo-400">
                  <span>{extractProgress.msg}</span>
                  <span>{extractProgress.pct}%</span>
                </div>
                <div className="w-full h-2.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
                  <div className="h-full bg-indigo-600 transition-all" style={{ width: `${extractProgress.pct}%` }} />
                </div>
              </div>
            )}

            {/* Error & Password Prompt */}
            {pdfError && (
              <div className="max-w-lg mx-auto p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold space-y-3">
                <p className="flex items-center justify-center gap-1.5">
                  <AlertTriangle className="w-4 h-4 shrink-0" /> {pdfError}
                </p>
                {needsPassword && (
                  <div className="flex gap-2 justify-center">
                    <input
                      type="password"
                      value={pdfPassword}
                      onChange={(e) => setPdfPassword(e.target.value)}
                      placeholder="Enter PDF password..."
                      className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-900 dark:text-white border border-slate-300 dark:border-slate-700 outline-none"
                    />
                    <button
                      onClick={() => processPdfFile(pdfFile, pdfPassword)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-600 text-white font-bold flex items-center gap-1"
                    >
                      <Lock className="w-3.5 h-3.5" /> Unlock
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Extraction Report & Interactive Preview */}
          {pdfMeta && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Metadata & Extraction Transparency Report */}
              <div className="lg:col-span-4 space-y-4">
                <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="font-bold text-sm">Extraction Transparency Report</h4>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800">
                      <p className="text-slate-500">Total Pages</p>
                      <p className="font-extrabold text-base">{pdfMeta.numPages}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <p>Text Pages</p>
                      <p className="font-extrabold text-base">{textPagesCount}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                      <p>OCR Processed</p>
                      <p className="font-extrabold text-base">{ocrPagesCount}</p>
                    </div>
                    <div className="p-2.5 rounded-xl bg-rose-500/10 text-rose-500">
                      <p>Unreadable</p>
                      <p className="font-extrabold text-base">{unreadablePages.length}</p>
                    </div>
                  </div>
                  {unreadablePages.length > 0 && (
                    <p className="text-xs text-rose-500 font-semibold">
                      Unreadable/Blank Pages: {unreadablePages.join(', ')}
                    </p>
                  )}
                  <button
                    onClick={() => setSubTab('generate')}
                    className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    Proceed to Generate Questions <ArrowRight className="w-4 h-4" />
                  </button>
                </div>

                {pdfMeta.headings?.length > 0 && (
                  <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                    <h4 className="font-bold text-xs uppercase text-slate-500">Detected Content Snippets</h4>
                    <ul className="text-xs space-y-1.5 text-slate-600 dark:text-slate-300">
                      {pdfMeta.headings.map((h, i) => <li key={i} className="truncate">• {h}</li>)}
                    </ul>
                  </div>
                )}
              </div>

              {/* PDF Canvas Preview */}
              <div className="lg:col-span-8 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
                  <div className="flex items-center gap-2">
                    <button
                      disabled={previewPage <= 1}
                      onClick={() => setPreviewPage(p => p - 1)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-xs font-bold"
                    >
                      Prev
                    </button>
                    <span className="text-xs font-bold">
                      Page {previewPage} / {pdfMeta.numPages}
                    </span>
                    <button
                      disabled={previewPage >= pdfMeta.numPages}
                      onClick={() => setPreviewPage(p => p + 1)}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-40 text-xs font-bold"
                    >
                      Next
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => setZoom(z => Math.max(0.6, z - 0.2))} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"><ZoomOut className="w-4 h-4" /></button>
                    <span className="text-xs font-bold">{Math.round(zoom * 100)}%</span>
                    <button onClick={() => setZoom(z => Math.min(2.2, z + 0.2))} className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800"><ZoomIn className="w-4 h-4" /></button>
                    <button
                      onClick={() => setShowExtractedDrawer(!showExtractedDrawer)}
                      className="px-3 py-1.5 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold"
                    >
                      {showExtractedDrawer ? 'Hide Extracted Text' : 'View Extracted Text'}
                    </button>
                  </div>
                </div>

                {showExtractedDrawer && (
                  <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs max-h-40 overflow-y-auto whitespace-pre-wrap border border-slate-200 dark:border-slate-700">
                    <strong>Page {previewPage} ({pagesData[previewPage - 1]?.status?.toUpperCase()}):</strong>{' '}
                    {pagesData[previewPage - 1]?.text || 'No readable text extracted on this page.'}
                  </div>
                )}

                <div className="overflow-auto max-h-[520px] flex justify-center bg-slate-100 dark:bg-slate-950 p-3 rounded-xl">
                  <canvas ref={canvasRef} className="shadow-lg rounded" />
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-TAB 2: QUESTION GENERATION SETTINGS & REVIEW
         ==================================================================== */}
      {subTab === 'generate' && (
        <div className="space-y-6">
          <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
            <h3 className="font-extrabold text-base">AI Question Generation Settings</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Number of Questions</label>
                <select
                  value={genSettings.count}
                  onChange={(e) => setGenSettings({ ...genSettings, count: Number(e.target.value) })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  {[10, 20, 30, 50, 100].map(n => <option key={n} value={n}>{n} Questions</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Difficulty</label>
                <select
                  value={genSettings.difficulty}
                  onChange={(e) => setGenSettings({ ...genSettings, difficulty: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  {['Easy', 'Medium', 'Hard', 'Mixed'].map(d => <option key={d}>{d}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Language</label>
                <select
                  value={genSettings.language}
                  onChange={(e) => setGenSettings({ ...genSettings, language: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  <option value="Both">Both (Hindi + English)</option>
                  <option value="Hindi">Hindi Only</option>
                  <option value="English">English Only</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Question Type</label>
                <select
                  value={genSettings.type}
                  onChange={(e) => setGenSettings({ ...genSettings, type: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  <option value="MCQ">MCQ (A, B, C, D)</option>
                  <option value="True/False">True / False</option>
                  <option value="One-word">One-word Answer</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">Subject Tag</label>
                <select
                  value={genSettings.subject}
                  onChange={(e) => setGenSettings({ ...genSettings, subject: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  {['Mixed', 'Mathematics', 'Reasoning', 'English', 'General Awareness'].map(s => <option key={s}>{s}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-500 mb-1">PDF Scope</label>
                <select
                  value={genSettings.scope}
                  onChange={(e) => setGenSettings({ ...genSettings, scope: e.target.value })}
                  className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                >
                  <option value="entire">Entire PDF ({pdfMeta?.numPages || 0} Pages)</option>
                  <option value="range">Custom Page Range</option>
                </select>
              </div>
              {genSettings.scope === 'range' && (
                <div className="flex gap-2">
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 mb-1">From Page</label>
                    <input
                      type="number" min={1} max={pdfMeta?.numPages || 1}
                      value={genSettings.pageFrom}
                      onChange={(e) => setGenSettings({ ...genSettings, pageFrom: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                    />
                  </div>
                  <div className="flex-1">
                    <label className="block text-xs font-bold text-slate-500 mb-1">To Page</label>
                    <input
                      type="number" min={1} max={pdfMeta?.numPages || 1}
                      value={genSettings.pageTo}
                      onChange={(e) => setGenSettings({ ...genSettings, pageTo: e.target.value })}
                      className="w-full p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-semibold outline-none"
                    />
                  </div>
                </div>
              )}
              <div className="flex items-end">
                <label className="flex items-center gap-2 p-2.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold cursor-pointer w-full">
                  <input
                    type="checkbox"
                    checked={genSettings.examMode}
                    onChange={(e) => setGenSettings({ ...genSettings, examMode: e.target.checked })}
                  />
                  SSC CHSL Pattern (+2 / -0.50)
                </label>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <button
                onClick={handleGenerateQuestions}
                disabled={generating || !pagesData.length}
                className="px-6 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-sm font-extrabold flex items-center gap-2 shadow-lg shadow-indigo-600/25"
              >
                <Sparkles className="w-4 h-4" />
                {generating ? genProgress || 'Generating...' : 'Generate Questions from PDF'}
              </button>
              {generatedQuestions.length > 0 && (
                <>
                  <button
                    onClick={() => launchPdfMockTest(generatedQuestions)}
                    className="px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold flex items-center gap-2 shadow-lg shadow-emerald-600/25"
                  >
                    <ClipboardCheck className="w-4 h-4" /> GENERATE MOCK TEST FROM PDF
                  </button>
                  <button
                    onClick={saveAllToBank}
                    className="px-4 py-3 rounded-xl bg-slate-200 dark:bg-slate-800 text-sm font-bold"
                  >
                    Save All to Question Bank
                  </button>
                </>
              )}
            </div>
          </div>

          {/* Generated Questions Review List */}
          {generatedQuestions.length > 0 && (
            <div className="space-y-3">
              <h4 className="font-bold text-sm">Generated Questions ({generatedQuestions.length})</h4>
              {generatedQuestions.map((q, idx) => (
                <div key={q.id} className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 text-xs font-bold">
                        Page {q.pageNumber}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-semibold">
                        {q.topic}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-xs font-semibold">
                        {q.difficulty}
                      </span>
                    </div>
                    <button
                      onClick={() => saveQuestionToBank(q)}
                      className="px-3 py-1 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-xs font-bold hover:bg-indigo-500/20"
                    >
                      + Save to Bank
                    </button>
                  </div>

                  <p className="font-bold text-sm">Q{idx + 1}. {q.question}</p>
                  {q.questionHi && q.questionHi !== q.question && (
                    <p className="text-sm text-slate-600 dark:text-slate-300">{q.questionHi}</p>
                  )}

                  {q.options?.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt, oIdx) => (
                        <div key={oIdx} className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700">
                          <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                        </div>
                      ))}
                    </div>
                  )}

                  <button
                    onClick={() => setExpandedSolutions(prev => ({ ...prev, [q.id]: !prev[q.id] }))}
                    className="text-xs font-bold text-emerald-600 dark:text-emerald-400 hover:underline"
                  >
                    {expandedSolutions[q.id] ? 'Hide Answer & Explanation' : 'Show Answer & Explanation'}
                  </button>

                  {expandedSolutions[q.id] && (
                    <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-xs space-y-1">
                      <p className="font-bold text-emerald-700 dark:text-emerald-300">Correct Answer: {q.correctAnswer}</p>
                      <p className="text-slate-700 dark:text-slate-200">{q.explanation}</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-TAB 3: PDF MOCK TEST ENGINE
         ==================================================================== */}
      {subTab === 'mock' && (
        <div className="space-y-5">
          {!mockActive && !mockSubmitted && (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center space-y-4">
              <ClipboardCheck className="w-12 h-12 mx-auto text-indigo-500" />
              <h3 className="text-xl font-extrabold">Interactive PDF Mock Test</h3>
              <p className="text-sm text-slate-500 max-w-md mx-auto">
                Generate questions from your PDF first (or select saved questions from your Question Bank) to launch a timed SSC CHSL mock test.
              </p>
              <div className="flex justify-center gap-3">
                {generatedQuestions.length > 0 && (
                  <button
                    onClick={() => launchPdfMockTest(generatedQuestions)}
                    className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                  >
                    Start Test ({generatedQuestions.length} Generated Qs)
                  </button>
                )}
                {savedBank.length > 0 && (
                  <button
                    onClick={() => launchPdfMockTest(savedBank.slice(0, 25))}
                    className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold"
                  >
                    Start Test from Question Bank
                  </button>
                )}
              </div>
            </div>
          )}

          {mockActive && mockQuestions[mockIdx] && (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="font-extrabold text-sm">
                  PDF Mock Test • Q {mockIdx + 1} / {mockQuestions.length} ({genSettings.examMode ? '+2 / -0.50' : '+1 / 0'})
                </span>
                <div className="flex items-center gap-3">
                  <span className="px-3 py-1.5 rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 font-mono font-bold text-sm flex items-center gap-1.5">
                    <Clock className="w-4 h-4" /> {fmtSec(mockTimeLeft)}
                  </span>
                  <button
                    onClick={() => setMockSubmitModal(true)}
                    className="px-4 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                  >
                    Submit Test
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                <div className="lg:col-span-8 p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-5">
                  <div className="flex items-center gap-2 text-xs font-bold">
                    <span className="px-2.5 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">
                      PDF Page {mockQuestions[mockIdx].pageNumber}
                    </span>
                    <span className="text-slate-500">{mockQuestions[mockIdx].topic}</span>
                  </div>
                  <p className="text-base font-bold">{mockQuestions[mockIdx].question}</p>
                  {mockQuestions[mockIdx].questionHi && mockQuestions[mockIdx].questionHi !== mockQuestions[mockIdx].question && (
                    <p className="text-sm text-slate-600 dark:text-slate-300">{mockQuestions[mockIdx].questionHi}</p>
                  )}

                  {mockQuestions[mockIdx].options?.length > 0 ? (
                    <div className="space-y-2.5">
                      {mockQuestions[mockIdx].options.map((opt, oIdx) => {
                        const sel = mockAnswers[mockIdx] === opt;
                        return (
                          <button
                            key={oIdx}
                            onClick={() => setMockAnswers(prev => ({ ...prev, [mockIdx]: opt }))}
                            className={`w-full p-3.5 rounded-xl border text-left text-sm font-medium transition ${
                              sel ? 'bg-indigo-600 text-white border-indigo-600' : 'border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                            }`}
                          >
                            <strong>{String.fromCharCode(65 + oIdx)}.</strong> {opt}
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <input
                      type="text"
                      value={mockAnswers[mockIdx] || ''}
                      onChange={(e) => setMockAnswers(prev => ({ ...prev, [mockIdx]: e.target.value }))}
                      placeholder="Type your one-word answer..."
                      className="w-full p-3.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  )}

                  <div className="flex flex-wrap justify-between gap-2 pt-4 border-t border-slate-200 dark:border-slate-800">
                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          setMockMarked(p => ({ ...p, [mockIdx]: !p[mockIdx] }));
                          if (mockIdx < mockQuestions.length - 1) {
                            setMockIdx(mockIdx + 1);
                            setMockVisited(v => ({ ...v, [mockIdx + 1]: true }));
                          }
                        }}
                        className="px-3 py-2 rounded-xl bg-purple-500/15 text-purple-600 dark:text-purple-300 text-xs font-bold"
                      >
                        Mark for Review
                      </button>
                      <button
                        onClick={() => setMockAnswers(p => { const n = { ...p }; delete n[mockIdx]; return n; })}
                        className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold"
                      >
                        Clear
                      </button>
                    </div>
                    <div className="flex gap-2">
                      <button
                        disabled={mockIdx === 0}
                        onClick={() => setMockIdx(i => i - 1)}
                        className="px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-800 disabled:opacity-40 text-xs font-bold"
                      >
                        Previous
                      </button>
                      <button
                        onClick={() => {
                          if (mockIdx < mockQuestions.length - 1) {
                            setMockIdx(mockIdx + 1);
                            setMockVisited(v => ({ ...v, [mockIdx + 1]: true }));
                          } else {
                            setMockSubmitModal(true);
                          }
                        }}
                        className="px-5 py-2 rounded-xl bg-indigo-600 text-white text-xs font-bold"
                      >
                        {mockIdx < mockQuestions.length - 1 ? 'Save & Next' : 'Finish'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Palette */}
                <div className="lg:col-span-4 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                  <h4 className="font-bold text-sm">Question Palette</h4>
                  <div className="grid grid-cols-5 gap-1.5">
                    {mockQuestions.map((_, i) => {
                      const isAns = mockAnswers[i] !== undefined && String(mockAnswers[i]).trim() !== '';
                      const isMrk = mockMarked[i];
                      const isVis = mockVisited[i];
                      let cls = 'bg-slate-100 dark:bg-slate-800';
                      if (isMrk) cls = 'bg-purple-500 text-white';
                      else if (isAns) cls = 'bg-emerald-500 text-white';
                      else if (isVis) cls = 'bg-rose-500 text-white';
                      return (
                        <button
                          key={i}
                          onClick={() => { setMockIdx(i); setMockVisited(v => ({ ...v, [i]: true })); }}
                          className={`h-8 rounded-lg text-xs font-bold ${cls} ${mockIdx === i ? 'ring-2 ring-indigo-500' : ''}`}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {mockSubmitModal && (
                <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                  <div className="max-w-md w-full p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
                    <h3 className="font-extrabold text-lg">Submit PDF Mock Test?</h3>
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      Answered: <strong>{Object.keys(mockAnswers).length} / {mockQuestions.length}</strong>. Ready to evaluate?
                    </p>
                    <div className="flex justify-end gap-2">
                      <button onClick={() => setMockSubmitModal(false)} className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm font-bold">Cancel</button>
                      <button onClick={submitPdfMock} className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-sm font-bold">Submit Now</button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {mockSubmitted && mockResult && (
            <div className="space-y-5">
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                {[
                  { label: 'Score', val: `${mockResult.score} / ${mockResult.maxScore}`, cls: 'text-indigo-500' },
                  { label: 'Correct', val: mockResult.correct, cls: 'text-emerald-500' },
                  { label: 'Incorrect', val: mockResult.incorrect, cls: 'text-rose-500' },
                  { label: 'Unattempted', val: mockResult.unattempted, cls: 'text-slate-500' },
                  { label: 'Accuracy', val: `${mockResult.accuracy}%`, cls: 'text-amber-500' }
                ].map(k => (
                  <div key={k.label} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <p className="text-xs text-slate-500 font-semibold">{k.label}</p>
                    <p className={`text-2xl font-extrabold ${k.cls}`}>{k.val}</p>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                {mockResult.wrongList.length > 0 && (
                  <button
                    onClick={() => launchPdfMockTest(mockResult.wrongList)}
                    className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-bold"
                  >
                    Reattempt Incorrect Questions ({mockResult.wrongList.length})
                  </button>
                )}
                <button
                  onClick={() => launchPdfMockTest(mockQuestions)}
                  className="px-5 py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-bold"
                >
                  Retake Full PDF Test
                </button>
              </div>

              <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
                <h4 className="font-bold text-base">Detailed Solutions with PDF Page References</h4>
                {mockQuestions.map((q, idx) => (
                  <div key={q.id} className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 text-xs space-y-1.5">
                    <p className="font-bold text-sm">Q{idx + 1} [Page {q.pageNumber}]: {q.question}</p>
                    <p>
                      Your Answer: <strong>{mockAnswers[idx] || 'Unattempted'}</strong> | Correct: <strong className="text-emerald-500">{q.correctAnswer}</strong>
                    </p>
                    <p className="text-slate-600 dark:text-slate-300">{q.explanation}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ====================================================================
          SUB-TAB 4: ASK ANYTHING FROM MY PDF (AI ASSISTANT)
         ==================================================================== */}
      {subTab === 'assistant' && (
        <div className="flex flex-col h-[560px] rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="p-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
            <div>
              <h3 className="font-bold text-sm">ASK ANYTHING FROM MY PDF</h3>
              <p className="text-xs text-slate-500">Strictly grounded in {pdfMeta ? pdfMeta.name : 'your uploaded PDF'} with [Page X] citations</p>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3">
            {pdfChat.map((m, i) => (
              <div key={i} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                <div className={`max-w-[82%] p-3.5 rounded-2xl text-sm whitespace-pre-wrap ${
                  m.role === 'user' ? 'bg-indigo-600 text-white rounded-br-none' : 'bg-slate-100 dark:bg-slate-800 rounded-bl-none'
                }`}>
                  {m.text}
                </div>
              </div>
            ))}
            {pdfChatLoading && (
              <div className="text-xs font-semibold text-indigo-500 flex items-center gap-2">
                <RefreshCw className="w-4 h-4 animate-spin" /> Reading PDF & citing pages...
              </div>
            )}
          </div>

          <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 flex gap-2 overflow-x-auto">
            {[
              `Explain Page ${previewPage} in simple Hindi`,
              'Summarize this PDF chapter-wise',
              'Find top 10 important SSC CHSL questions from this PDF',
              'Explain formulas & tricks from this PDF with examples',
              'Explain difficult topics like a personal teacher'
            ].map((chip, idx) => (
              <button
                key={idx}
                onClick={() => sendPdfChat(chip)}
                className="shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-900"
              >
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => { e.preventDefault(); sendPdfChat(); }}
            className="p-3 border-t border-slate-200 dark:border-slate-800 flex gap-2"
          >
            <input
              type="text"
              value={pdfChatInput}
              onChange={(e) => setPdfChatInput(e.target.value)}
              placeholder="Ask anything from your uploaded PDF (e.g. Explain page 2 in Hindi)..."
              className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <button
              type="submit"
              disabled={pdfChatLoading || !pdfChatInput.trim()}
              className="px-4 py-2.5 rounded-xl bg-indigo-600 text-white font-bold disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* ====================================================================
          SUB-TAB 5: PDF QUESTION BANK & PDF EXPORT
         ==================================================================== */}
      {subTab === 'bank' && (
        <div className="space-y-5">
          {/* Filters & Actions */}
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3">
            <div className="flex flex-wrap gap-2.5">
              <div className="flex-1 min-w-[200px] flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800">
                <Search className="w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={bankSearch}
                  onChange={(e) => setBankSearch(e.target.value)}
                  placeholder="Search saved questions, topics, PDF..."
                  className="bg-transparent text-sm outline-none w-full"
                />
              </div>
              <select value={bankSubject} onChange={(e) => setBankSubject(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                {['All', 'Mixed', 'Mathematics', 'Reasoning', 'English', 'General Awareness'].map(s => <option key={s}>{s}</option>)}
              </select>
              <select value={bankDiff} onChange={(e) => setBankDiff(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                {['All', 'Easy', 'Medium', 'Hard'].map(d => <option key={d}>{d}</option>)}
              </select>
              <select value={bankType} onChange={(e) => setBankType(e.target.value)} className="px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold">
                {['All', 'MCQ', 'True/False', 'One-word'].map(t => <option key={t}>{t}</option>)}
              </select>
              <button
                onClick={() => setBankBookmarkedOnly(!bankBookmarkedOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-bold ${bankBookmarkedOnly ? 'bg-amber-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
              >
                Bookmarked
              </button>
              <button
                onClick={() => setBankIncorrectOnly(!bankIncorrectOnly)}
                className={`px-3 py-2 rounded-xl text-xs font-bold ${bankIncorrectOnly ? 'bg-rose-500 text-white' : 'bg-slate-100 dark:bg-slate-800'}`}
              >
                Incorrect Only
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3 text-xs font-semibold">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={exportIncludeAnswers} onChange={(e) => setExportIncludeAnswers(e.target.checked)} />
                  Include Answer Key & Explanations
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input type="checkbox" checked={exportIncludePages} onChange={(e) => setExportIncludePages(e.target.checked)} />
                  Include Page References
                </label>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  disabled={!filteredBank.length}
                  onClick={() => launchPdfMockTest(filteredBank)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 disabled:opacity-40 text-white text-xs font-bold"
                >
                  Generate Test from Saved ({filteredBank.length})
                </button>
                <button
                  disabled={!filteredBank.length}
                  onClick={() => exportBankAsPdf(filteredBank)}
                  className="px-4 py-2 rounded-xl bg-emerald-600 disabled:opacity-40 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Download className="w-4 h-4" /> Export as PDF
                </button>
              </div>
            </div>
          </div>

          {/* Saved Questions List */}
          {filteredBank.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-center text-sm text-slate-500">
              No saved questions match your filters yet. Generate questions from a PDF and save them here!
            </div>
          ) : (
            <div className="space-y-3">
              {filteredBank.map((q, idx) => (
                <div key={q.id} className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                      <span className="px-2 py-0.5 rounded-full bg-indigo-500/15 text-indigo-600 dark:text-indigo-400">Page {q.pageNumber}</span>
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800">{q.subject} • {q.topic}</span>
                      {q.incorrectCount > 0 && (
                        <span className="px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-500">Wrong ×{q.incorrectCount}</span>
                      )}
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => updateUserData(prev => ({
                          ...prev,
                          pdfQuestionBank: (prev.pdfQuestionBank || []).map(item =>
                            item.id === q.id ? { ...item, bookmarked: !item.bookmarked } : item
                          )
                        }))}
                        className={`p-1.5 rounded-lg ${q.bookmarked ? 'text-amber-500 bg-amber-500/10' : 'text-slate-400'}`}
                      >
                        {q.bookmarked ? <BookmarkCheck className="w-4 h-4" /> : <Bookmark className="w-4 h-4" />}
                      </button>
                      <button
                        onClick={() => updateUserData(prev => ({
                          ...prev,
                          pdfQuestionBank: (prev.pdfQuestionBank || []).filter(item => item.id !== q.id)
                        }))}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <p className="font-bold text-sm">Q{idx + 1}. {q.question}</p>
                  <p className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">Answer: {q.correctAnswer}</p>
                  <p className="text-xs text-slate-600 dark:text-slate-300">{q.explanation}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}