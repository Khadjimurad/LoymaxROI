import React, { useState, useMemo, useRef } from 'react';

// Форматирование
const fmtRub = (n) => {
  if (!isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return (n / 1e9).toFixed(2) + ' млрд ₽';
  if (abs >= 1e6) return (n / 1e6).toFixed(1) + ' млн ₽';
  if (abs >= 1e3) return (n / 1e3).toFixed(0) + ' тыс ₽';
  return n.toFixed(0) + ' ₽';
};
const fmtPct = (n) => (n * 100).toFixed(1) + '%';
const fmtNum = (n) => new Intl.NumberFormat('ru-RU').format(Math.round(n));

// Сценарии
const SCENARIO_MULT = {
  conservative: 0.55,
  base: 1.0,
  aggressive: 1.55,
};

// Подсказки — смысловой перевод для бизнеса
const TOOLTIPS = {
  // Секции
  sec_economics: 'Базовая экономика Киргу. Цифры, от которых зависит абсолютный размер эффекта. Менять их осторожно — это не uplift, а фактическая реальность бизнеса.',
  sec_identification: 'Ключевой блок для Киргу. Сейчас большая часть покупок происходит без идентификации клиента на кассе. Всё, что не идентифицировано, — недоступно для управления.',
  sec_baseline: 'Текущие расходы Киргу на маркетинг и промо. От них зависят cost-saving драйверы модели. Важно учесть только инкрементально управляемые расходы, а не весь маркетинг-бюджет.',
  sec_uplifts: 'Uplift-коэффициенты — оценки эффекта от внедрения. Применяются поверх реальной базы. Множитель сценария (×0.55 / ×1.0 / ×1.55) применяется именно к этим числам.',
  sec_incentive: 'Стоимость поощрений, которые уходят клиенту при срабатывании механики (скидки, бонусы, подарки). Вычитается из incremental revenue до расчёта прибыли.',
  sec_project: 'Проектные затраты. Лицензия Loymax зафиксирована, остальное — оценочные цифры, подлежащие валидации в коммерческом предложении вендора.',
  sec_ramp: 'Ramp-up — скорость выхода эффекта на зрелый режим. Первые кварталы эффект меньше, потому что настраиваются сегменты, триггеры, BI и кампании.',

  // Базовая экономика
  annualRevenue: 'Общая годовая выручка Киргу — включая покупки как с картой, так и анонимные. База для расчёта драйвера D4 (таргетированные кампании) и для оценки identified share. Требует валидации CFO.',
  grossMargin: 'Валовая маржа — ключевой параметр модели. Разница между 12% и 18% меняет весь net benefit в 1.5 раза. Для регионального непродовольственного ритейла с высокой долей электроники/мебели обычно в диапазоне 12–25%. По умолчанию стоит 15% как реалистичная оценка.',
  activeCustomers: 'Активные клиенты — покупка за последние 12 месяцев и ненулевой бонусный остаток. Из 848 тыс. записей в реестре за 5+ лет реально активны порядка 100–200 тыс. Это главный пул, на котором работают драйверы роста частоты и AOV.',
  avgCheck: 'Средний чек с идентификацией клиента (по карте). Обычно выше анонимного чека на 20–40%, потому что идентифицированные клиенты чаще покупают крупные категории.',
  purchasesPerYear: 'Среднее количество покупок одного активного клиента за год. Ключевая метрика для драйвера роста частоты. Для непродовольственного ритейла с SKU типа мебели и техники обычно 2–4 покупки в год.',
  atRiskShare: 'Доля активной базы с риском оттока — клиенты, чья последняя покупка была более 90 дней назад, частота падает, бонусы почти сгорели. Обычно 25–40% активной базы.',
  sleepingBaseMultiplier: 'Множитель холодного реестра к активной базе. Из 848 тыс. записей минус 100 тыс. активных остаётся 748 тыс., но реалистично реактивировать можно лишь часть — остальные давно ушли к конкурентам или маркетплейсам. 2.5× — консервативно-реалистичная оценка реактивируемого пула.',

  // Идентификация
  totalAnnualCheques: 'Общее количество чеков Киргу за год — включая анонимные. Нужно для расчёта identified share и для оценки потенциала от роста идентификации на кассе.',
  identifiedSharePct: 'Доля чеков, привязанных к идентифицированному клиенту (карта, телефон, QR). Сейчас крайне низкая — около 12% (48 тыс. покупок с картой за 2025 при оценке в ~400 тыс. общих чеков). Чем выше identified share, тем больше объём выручки, которую можно контролировать через Loymax.',
  identifiedShareTargetPct: 'Целевая доля идентифицированных чеков после внедрения Loymax и операционных изменений на кассах. Реалистичная цель первого года — 25–35%, зрелый режим — 45–60%.',
  idGrowthConversionPct: 'Какая доля дополнительно идентифицированного чека превращается в инкрементальную выручку. Часть клиентов купила бы и без идентификации — это не incremental. Но идентификация открывает возможность удержания, повторных покупок и персонализации. 8–15% — разумная оценка доли incremental для первого года.',

  // Текущие расходы
  currentPromoBudget: 'Прямые расходы на скидки и акционные механики — распродажи, спеццены, подарки за покупку, рассрочка, сертификаты. Не включает начисленные бонусы (они учитываются отдельно) и расходы на блогеров. Цифра в 15 млн ₽ — placeholder, требует выгрузки из финансового блока.',
  currentBloggerBudget: 'Расходы на блогерские интеграции, посевы, инфлюенс-маркетинг. Сейчас эффективность этих расходов практически неизмерима — непонятно, какие покупки пришли именно от блогера. Через Loymax срабатывание промокода блогера даёт атрибуцию: мы узнаём, кто пришёл и что купил.',
  currentCommSpend: 'Бюджет на коммуникации — SMS, push-уведомления, email, таргетированная реклама, радио, полиграфия. Исключая блогеров. При текущем уровне 500 тыс. ₽ — это минимальный фонд, который после Loymax вырастет, потому что появится полноценный контур SMS и push.',
  currentMktFTECost: 'Fully loaded cost сотрудников маркетинга, CRM и аналитики — зарплаты плюс налоги плюс инфраструктура. При 500 тыс. ₽ это примерно 1 человек на полставки. Это говорит о том, что в Киргу маркетинг сейчас делает либо совладелец, либо один человек, и оптимизировать тут нечего — нужно наращивать процесс, а не сокращать.',

  // Uplifts
  reactivationUpliftPct: 'Какая доля спящего реестра удастся реактивировать за год через триггерные кампании, персональные купоны, статусы. Консервативно 2–3%, агрессивно до 7%.',
  reactPurchasesPerYear: 'Сколько покупок совершит реактивированный клиент в первый год. Обычно меньше, чем у постоянного — 1–2 покупки. Чтобы превратить его в постоянного, нужен следующий цикл кампаний.',
  preventedChurnPct: 'Какую долю клиентов с риском оттока удастся удержать через персональные предложения и win-back кампании. Без Loymax эта работа практически невозможна — нет сегмента at-risk и нет триггера.',
  frequencyUpliftPct: 'Рост частоты покупок на активной когорте через каскадные кампании, next-purchase триггеры, ограниченные по времени предложения. 3–4% — реалистичная база для первого года.',
  aovUpliftPct: 'Рост среднего чека через bundle-механики, персональные любимые товары, категорийные апсейлы, AI-рекомендации. Осторожно: не весь заявленный uplift — incremental, часть клиентов купила бы всё равно.',
  campaignConvUpliftPct: 'Разница в конверсии таргетированной кампании vs массовой рассылки. Это главный эффект CRM-платформы — отправить правильное сообщение правильному сегменту. Обычно uplift 6–12% на целевой группе.',
  targetedCampaignShare: 'Какая доля общей выручки Киргу будет проходить через таргетированные кампании в зрелом режиме. В первый год — 15–25%, дальше может расти до 40%.',
  promoReducibleShare: 'Какая доля текущего промо-бюджета поддаётся адресности. Часть скидок — это ценовое позиционирование на полке (их нельзя таргетировать), часть — массовые акции, которые можно заменить персональными предложениями.',
  promoOptimizationRate: 'Сколько из таргетируемой части промо-бюджета можно сохранить за счёт отказа от неадресных скидок. 20–30% — реалистичная экономия первого года.',
  bloggerEfficiencyGain: 'Рост эффективности блогерских интеграций за счёт атрибуции через промокоды. Сейчас неизвестно, какой блогер принёс результат. После Loymax — известно, что позволяет вдвое увеличить отдачу: отказываться от неэффективных, масштабировать работающих.',
  commEfficiencyGain: 'Насколько эффективнее будут работать коммуникационные расходы после сегментации и правильного выбора канала. Эта экономия будет небольшой в абсолюте, потому что сам бюджет коммуникаций невелик.',
  fteEfficiencyGain: 'Рост производительности маркетинга за счёт автоматизации аудиторий, триггеров, отчётности. При текущем маленьком FTE-бюджете абсолютная экономия минимальна, но важнее то, что 1 человек сможет вести больше кампаний — это ускорит рост, а не экономит деньги.',

  // Incentive
  incentiveCostReact: 'Доля incremental выручки, которая уходит обратно клиенту в виде скидки или бонуса за активацию. Реактивация обычно требует существенного стимула — 8–12%.',
  incentiveCostFreq: 'Стимул для повторной покупки. Меньше, чем для реактивации, потому что клиент уже активен — 3–6%.',
  incentiveCostAOV: 'Стимул для bundle и апсейла. Минимальный — клиент и так собирается купить, просто к нему добавляется дополнительная позиция.',
  incentiveCostCampaign: 'Средний incentive cost таргетированной кампании. Зависит от механики — купон на 10%, бонус, подарок.',
  incrementalCommCost: 'Инкрементальные расходы на коммуникации после внедрения Loymax — стоимость SMS, push, email-отправок в более высоких объёмах. При целевых 300–500 тыс. активных клиентов и регулярных касаниях это 1–3 млн ₽/год.',
  overlapCoeff: 'Коэффициент overlap между revenue-драйверами D1–D4. Корректирует двойной счёт — например, персонализированная кампания может одновременно давать и рост частоты, и рост AOV, и реактивацию. Без этой корректировки ROI завышен.',

  // Проект
  licenseAnnual: 'Годовая лицензия Loymax — 500 тыс. ₽/мес × 12. Зафиксированная цифра. Единственная твёрдая стоимость в модели.',
  licenseIncreasePct: 'Ожидаемый рост стоимости лицензии со второго года при росте активной базы с текущих 200 тыс. до 400 тыс. Это стандартная практика tier-based pricing — чем больше база, тем выше лицензия. 20% по умолчанию — разумная оценка на основе типичных условий Loymax.',
  implTotalOneOff: 'Суммарные one-off затраты — внедрение, интеграции с кассами и ERP, обучение команды, change management, миграция и очистка клиентских данных. При минимальном scope — около 1,2 млн ₽. Требует подтверждения в коммерческом предложении Loymax.',
  supportAnnual: 'Годовая поддержка и доработки — консультации вендора, мелкие кастомизации, обучение новых сотрудников. Обычно 5–10% от стоимости лицензии, но часто выделяется отдельной строкой.',

  // Ramp
  rampQ1: 'Q1 — базовый запуск. Настройка интеграций, переезд бонусной программы, первые сегменты и кампании. Эффект 10–20% от зрелого.',
  rampQ2: 'Q2 — масштабирование механик. Запуск триггерных сценариев, A/B-тесты, персонализация. Эффект 30–50%.',
  rampQ3: 'Q3 — контур BI и AI. Uplift-тесты, контрольные группы, автоматизация аудиторий. Эффект 60–80%.',
  rampQ4: 'Q4 — зрелый режим. Полная оркестрация кампаний, AI-подбор аудиторий и каналов. Эффект 85–100%.',
};

const DEFAULTS = {
  // Базовая экономика Киргу
  annualRevenue: 2_500_000_000,
  grossMargin: 0.15,
  activeCustomers: 200_000,
  avgCheck: 6_500,
  purchasesPerYear: 3.2,
  atRiskShare: 0.30,
  sleepingBaseMultiplier: 2.5,

  // Идентификация
  totalAnnualCheques: 400_000,
  identifiedSharePct: 0.12,
  identifiedShareTargetPct: 0.30,
  idGrowthConversionPct: 0.10,

  // Текущие расходы
  currentPromoBudget: 15_000_000,
  currentBloggerBudget: 5_000_000,
  currentCommSpend: 500_000,
  currentMktFTECost: 500_000,

  // Uplift
  reactivationUpliftPct: 0.045,
  reactPurchasesPerYear: 1.4,
  preventedChurnPct: 0.15,
  frequencyUpliftPct: 0.035,
  aovUpliftPct: 0.030,
  campaignConvUpliftPct: 0.08,
  targetedCampaignShare: 0.25,
  promoReducibleShare: 0.40,
  promoOptimizationRate: 0.25,
  bloggerEfficiencyGain: 1.0, // эффективность вырастет в 2 раза = +100%
  commEfficiencyGain: 0.15,
  fteEfficiencyGain: 0.18,

  // Incentive
  incentiveCostReact: 0.08,
  incentiveCostFreq: 0.05,
  incentiveCostAOV: 0.03,
  incentiveCostCampaign: 0.06,
  incrementalCommCost: 1_000_000,
  overlapCoeff: 0.22,

  // Проект
  licenseAnnual: 6_000_000,
  licenseIncreasePct: 0.20,
  implTotalOneOff: 1_200_000,
  supportAnnual: 300_000,

  // Ramp
  rampQ1: 0.15,
  rampQ2: 0.40,
  rampQ3: 0.70,
  rampQ4: 0.95,
};

function computeModel(a, scenarioKey) {
  const mult = SCENARIO_MULT[scenarioKey];

  const s = {
    reactivationUpliftPct: Math.min(0.25, a.reactivationUpliftPct * mult),
    preventedChurnPct: Math.min(0.6, a.preventedChurnPct * mult),
    frequencyUpliftPct: Math.min(0.2, a.frequencyUpliftPct * mult),
    aovUpliftPct: Math.min(0.15, a.aovUpliftPct * mult),
    campaignConvUpliftPct: Math.min(0.3, a.campaignConvUpliftPct * mult),
    promoOptimizationRate: Math.min(0.5, a.promoOptimizationRate * mult),
    bloggerEfficiencyGain: Math.min(2.0, a.bloggerEfficiencyGain * mult),
    commEfficiencyGain: Math.min(0.4, a.commEfficiencyGain * mult),
    fteEfficiencyGain: Math.min(0.4, a.fteEfficiencyGain * mult),
    overlapCoeff:
      scenarioKey === 'aggressive'
        ? a.overlapCoeff + 0.08
        : scenarioKey === 'conservative'
        ? Math.max(0.1, a.overlapCoeff - 0.05)
        : a.overlapCoeff,
    idTargetBoost:
      scenarioKey === 'aggressive'
        ? Math.min(0.65, a.identifiedShareTargetPct + 0.1)
        : scenarioKey === 'conservative'
        ? Math.max(a.identifiedSharePct + 0.05, a.identifiedShareTargetPct - 0.08)
        : a.identifiedShareTargetPct,
  };

  const sleepingBase = a.activeCustomers * a.sleepingBaseMultiplier;
  const atRiskClients = a.activeCustomers * a.atRiskShare;

  // D0. Прирост идентификации на кассе (новый драйвер)
  const idGrowth = s.idTargetBoost - a.identifiedSharePct;
  const additionalIdCheques = a.totalAnnualCheques * Math.max(0, idGrowth);
  const idIncRevenue = additionalIdCheques * a.avgCheck * a.idGrowthConversionPct;
  const D0 = idIncRevenue * a.grossMargin - idIncRevenue * 0.05;

  // D1. Реактивация + защита от оттока
  const reactClients = sleepingBase * s.reactivationUpliftPct;
  const reactRevenue = reactClients * a.reactPurchasesPerYear * a.avgCheck;
  const reactGP = reactRevenue * a.grossMargin - reactRevenue * a.incentiveCostReact;

  const retainedClients = atRiskClients * s.preventedChurnPct;
  const retainedRevenue = retainedClients * a.purchasesPerYear * a.avgCheck * 0.6;
  const retainedGP = retainedRevenue * a.grossMargin - retainedRevenue * a.incentiveCostReact;

  const D1 = reactGP + retainedGP;

  // D2. Рост частоты
  const freqIncRevenue = a.activeCustomers * a.purchasesPerYear * s.frequencyUpliftPct * a.avgCheck;
  const D2 = freqIncRevenue * a.grossMargin - freqIncRevenue * a.incentiveCostFreq;

  // D3. Рост AOV
  const aovIncRevenue = a.activeCustomers * a.purchasesPerYear * a.avgCheck * s.aovUpliftPct;
  const D3 = aovIncRevenue * a.grossMargin - aovIncRevenue * a.incentiveCostAOV;

  // D4. Рост конверсии кампаний
  const targetedTurnover = a.annualRevenue * a.targetedCampaignShare;
  const campaignIncRevenue = targetedTurnover * s.campaignConvUpliftPct;
  const D4 = campaignIncRevenue * a.grossMargin - campaignIncRevenue * a.incentiveCostCampaign;

  const revenueSideRaw = D0 + D1 + D2 + D3 + D4;
  const revenueSide = revenueSideRaw * (1 - s.overlapCoeff);

  // D5. Снижение промо-wastage
  const D5 = a.currentPromoBudget * a.promoReducibleShare * s.promoOptimizationRate;

  // D6. Блогеры (новый отдельный driver)
  // Логика: текущий расход остаётся, но эффективность вырастает = дополнительная выручка от тех же расходов
  // Грубая оценка: расход на блогеров × ROAS baseline (1.5–2×) × коэффициент роста эффективности
  const bloggerBaselineROAS = 2.0; // возврат на текущий расход — оценочно 2× в рублях выручки
  const bloggerAdditionalRevenue = a.currentBloggerBudget * bloggerBaselineROAS * s.bloggerEfficiencyGain;
  const D6 = bloggerAdditionalRevenue * a.grossMargin;

  // D7. Коммуникации
  const D7 = a.currentCommSpend * s.commEfficiencyGain;

  // D8. FTE
  const D8 = a.currentMktFTECost * s.fteEfficiencyGain;

  const costSavingSide = D5 + D6 + D7 + D8;
  const incComm = a.incrementalCommCost;
  const grossAnnualBenefit = revenueSide + costSavingSide - incComm;

  const avgRampY1 = (a.rampQ1 + a.rampQ2 + a.rampQ3 + a.rampQ4) / 4;
  const y1Benefit = grossAnnualBenefit * avgRampY1;
  const y2Benefit = grossAnnualBenefit * 1.0;

  const oneOffCosts = a.implTotalOneOff;
  const y1Recurring = a.licenseAnnual + a.supportAnnual;
  const y2Recurring = a.licenseAnnual * (1 + a.licenseIncreasePct) + a.supportAnnual;

  const y1TotalCost = oneOffCosts + y1Recurring;
  const y2TotalCost = y2Recurring;

  const y1Net = y1Benefit - y1TotalCost;
  const y2Net = y2Benefit - y2TotalCost;
  const y1ROI = y1TotalCost > 0 ? y1Net / y1TotalCost : 0;
  const twoYearNet = y1Net + y2Net;
  const twoYearROI = y1TotalCost + y2TotalCost > 0 ? twoYearNet / (y1TotalCost + y2TotalCost) : 0;

  // Payback
  let cumulative = -oneOffCosts;
  let paybackMonth = null;
  const monthlyRampCurve = [];
  for (let q = 0; q < 8; q++) {
    const rampVal = [a.rampQ1, a.rampQ2, a.rampQ3, a.rampQ4, 1, 1, 1, 1][q];
    for (let m = 0; m < 3; m++) monthlyRampCurve.push(rampVal);
  }
  const cashflowMonthly = [];
  for (let m = 0; m < 24; m++) {
    const monthBenefit = (grossAnnualBenefit / 12) * monthlyRampCurve[m];
    const recurring = m < 12 ? y1Recurring / 12 : y2Recurring / 12;
    cumulative += monthBenefit - recurring;
    cashflowMonthly.push(cumulative);
    if (cumulative >= 0 && paybackMonth === null) paybackMonth = m + 1;
  }

  // Breakeven uplift — минимальный средний uplift по всем revenue-драйверам для Y1 net = 0
  // Грубо: needed GP для Y1 = y1TotalCost, имеющийся GP от cost savings (с ramp) = (costSavingSide - incComm) * avgRampY1
  // Требуемый revenue-side GP = y1TotalCost - (costSavingSide - incComm) * avgRampY1, делённый на avgRampY1
  // Отношение к текущему revenue-side показывает "во сколько раз нужно меньше uplift"
  const reqRevenueGP = (y1TotalCost - (costSavingSide - incComm) * avgRampY1) / avgRampY1;
  const breakevenRatio = revenueSide > 0 ? reqRevenueGP / revenueSide : null;

  return {
    drivers: {
      D0: { value: D0, label: 'D0. Рост идентификации чеков', type: 'rev' },
      D1: { value: D1, label: 'D1. Реактивация + защита оттока', type: 'rev' },
      D2: { value: D2, label: 'D2. Рост частоты', type: 'rev' },
      D3: { value: D3, label: 'D3. Рост AOV', type: 'rev' },
      D4: { value: D4, label: 'D4. Конверсия кампаний', type: 'rev' },
      D5: { value: D5, label: 'D5. Снижение промо-wastage', type: 'cost' },
      D6: { value: D6, label: 'D6. Эффективность блогеров', type: 'cost' },
      D7: { value: D7, label: 'D7. Экономия коммуникаций', type: 'cost' },
      D8: { value: D8, label: 'D8. Производительность маркетинга', type: 'cost' },
    },
    revenueSideRaw,
    revenueSide,
    costSavingSide,
    overlapAdj: revenueSideRaw - revenueSide,
    incComm,
    grossAnnualBenefit,
    y1Benefit,
    y2Benefit,
    oneOffCosts,
    y1Recurring,
    y2Recurring,
    y1TotalCost,
    y2TotalCost,
    y1Net,
    y2Net,
    y1ROI,
    twoYearROI,
    twoYearNet,
    paybackMonth,
    avgRampY1,
    cashflowMonthly,
    breakevenRatio,
    additionalIdCheques,
  };
}

// Tooltip component
const Tip = ({ text, children }) => {
  const [show, setShow] = useState(false);
  return (
    <span
      style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', cursor: 'help' }}
      onMouseEnter={() => setShow(true)}
      onMouseLeave={() => setShow(false)}
    >
      {children}
      <span style={{ marginLeft: 4, fontSize: 10, color: '#94a3b8', border: '1px solid #cbd5e1', borderRadius: '50%', width: 14, height: 14, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>?</span>
      {show && text && (
        <span
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            marginBottom: 6,
            background: '#0f172a',
            color: 'white',
            padding: '8px 10px',
            borderRadius: 6,
            fontSize: 11,
            fontWeight: 400,
            lineHeight: 1.45,
            width: 280,
            zIndex: 1000,
            boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
            textTransform: 'none',
            letterSpacing: 0,
          }}
        >
          {text}
        </span>
      )}
    </span>
  );
};

const Field = ({ label, value, onChange, suffix, step = 1, hint, confidence, tooltip, warn }) => {
  const confColors = { high: '#10b981', medium: '#f59e0b', low: '#ef4444' };
  const shouldFormat = Math.abs(value) >= 10000;

  const [editing, setEditing] = useState(false);
  const [rawInput, setRawInput] = useState('');

  const displayValue = editing ? rawInput : shouldFormat ? new Intl.NumberFormat('ru-RU').format(value) : value;

  const handleFocus = () => {
    setEditing(true);
    setRawInput(String(value));
  };
  const handleBlur = () => {
    setEditing(false);
    const parsed = parseFloat(rawInput.replace(/[\s,]/g, '').replace(',', '.')) || 0;
    onChange(parsed);
  };
  const handleChange = (e) => {
    const v = e.target.value;
    if (editing) {
      setRawInput(v);
      const parsed = parseFloat(v.replace(/[\s,]/g, '').replace(',', '.'));
      if (!isNaN(parsed)) onChange(parsed);
    } else {
      const parsed = parseFloat(v.replace(/[\s,]/g, '').replace(',', '.')) || 0;
      onChange(parsed);
    }
  };
  const handleStep = (dir) => onChange((parseFloat(value) || 0) + dir * step);

  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, marginBottom: 3 }}>
        <Tip text={tooltip}>
          <span style={{ color: '#334155' }}>{label}</span>
        </Tip>
        {confidence && (
          <span style={{ fontSize: 10, color: confColors[confidence], fontWeight: 600, textTransform: 'uppercase' }}>
            {confidence}
          </span>
        )}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        {shouldFormat && (
          <button type="button" onClick={() => handleStep(-1)} style={{ width: 22, height: 28, border: '1px solid #cbd5e1', background: 'white', borderRadius: 4, cursor: 'pointer', fontSize: 14, color: '#64748b', padding: 0 }}>−</button>
        )}
        <input
          type="text"
          inputMode="decimal"
          value={displayValue}
          onFocus={handleFocus}
          onBlur={handleBlur}
          onChange={handleChange}
          style={{
            flex: 1,
            padding: '6px 8px',
            border: warn ? '1px solid #ef4444' : '1px solid #cbd5e1',
            borderRadius: 4,
            fontSize: 13,
            fontFamily: 'monospace',
            textAlign: shouldFormat ? 'right' : 'left',
            background: warn ? '#fef2f2' : 'white',
          }}
        />
        {shouldFormat && (
          <button type="button" onClick={() => handleStep(1)} style={{ width: 22, height: 28, border: '1px solid #cbd5e1', background: 'white', borderRadius: 4, cursor: 'pointer', fontSize: 14, color: '#64748b', padding: 0 }}>+</button>
        )}
        {suffix && <span style={{ fontSize: 11, color: '#64748b', minWidth: 28 }}>{suffix}</span>}
      </div>
      {hint && <div style={{ fontSize: 10, color: '#94a3b8', marginTop: 2 }}>{hint}</div>}
      {warn && <div style={{ fontSize: 10, color: '#ef4444', marginTop: 2, fontWeight: 500 }}>⚠ {warn}</div>}
    </div>
  );
};

const Section = ({ title, tooltip, headerRight, children, color = '#f1f5f9' }) => (
  <div className="roi-section" style={{ background: color, padding: 14, borderRadius: 6, marginBottom: 12 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
      <Tip text={tooltip}>
        <span style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', textTransform: 'uppercase', letterSpacing: 0.5 }}>
          {title}
        </span>
      </Tip>
      {headerRight && <span style={{ fontSize: 12, fontWeight: 700, color: '#0f172a', fontFamily: 'monospace' }}>{headerRight}</span>}
    </div>
    {children}
  </div>
);

export default function ROICalculator() {
  const [a, setA] = useState(DEFAULTS);
  const [scenario, setScenario] = useState('base');
  const [isPrinting, setIsPrinting] = useState(false);
  const rootRef = useRef(null);

  const update = (key) => (val) => setA({ ...a, [key]: val });
  const reset = () => setA(DEFAULTS);

  const handleDownloadPDF = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      // Динамическая загрузка библиотек через CDN (обходит CSP eval-restrictions)
      const loadScript = (src) =>
        new Promise((resolve, reject) => {
          if (document.querySelector(`script[src="${src}"]`)) {
            resolve();
            return;
          }
          const s = document.createElement('script');
          s.src = src;
          s.onload = resolve;
          s.onerror = reject;
          document.head.appendChild(s);
        });

      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js');
      await loadScript('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js');

      const html2canvas = window.html2canvas;
      const { jsPDF } = window.jspdf;

      if (!html2canvas || !jsPDF) {
        alert('Не удалось загрузить библиотеки для PDF. Попробуй обновить страницу или использовать Ctrl+P / Cmd+P.');
        setIsPrinting(false);
        return;
      }

      const element = rootRef.current;
      if (!element) {
        setIsPrinting(false);
        return;
      }

      // Ждём один кадр, чтобы React применил стиль isPrinting
      await new Promise((r) => requestAnimationFrame(r));
      await new Promise((r) => setTimeout(r, 100));

      const canvas = await html2canvas(element, {
        scale: 2,
        backgroundColor: '#ffffff',
        useCORS: true,
        logging: false,
        windowWidth: 1200,
      });

      // A4 landscape: 297 × 210 мм
      const pdf = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4',
      });

      const pdfWidth = 297;
      const pdfHeight = 210;
      const margin = 8;
      const usableWidth = pdfWidth - margin * 2;
      const usableHeight = pdfHeight - margin * 2;

      const imgWidth = usableWidth;
      const pxPerMm = canvas.width / imgWidth;
      const pageHeightPx = usableHeight * pxPerMm;

      let renderedPx = 0;
      let pageIndex = 0;

      while (renderedPx < canvas.height) {
        const remainingPx = canvas.height - renderedPx;
        const currentPagePx = Math.min(pageHeightPx, remainingPx);

        // Вырезаем кусок canvas для текущей страницы
        const pageCanvas = document.createElement('canvas');
        pageCanvas.width = canvas.width;
        pageCanvas.height = currentPagePx;
        const ctx = pageCanvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          canvas,
          0, renderedPx,
          canvas.width, currentPagePx,
          0, 0,
          canvas.width, currentPagePx
        );

        const imgData = pageCanvas.toDataURL('image/jpeg', 0.92);
        const imgHeight = currentPagePx / pxPerMm;

        if (pageIndex > 0) pdf.addPage();
        pdf.addImage(imgData, 'JPEG', margin, margin, imgWidth, imgHeight, undefined, 'FAST');

        renderedPx += currentPagePx;
        pageIndex++;
      }

      pdf.save(`kirgu-loymax-roi-${scenario}-${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Не удалось сформировать PDF: ' + (err.message || 'неизвестная ошибка') + '. Попробуй Ctrl+P / Cmd+P как резервный вариант.');
    } finally {
      setIsPrinting(false);
    }
  };

  const conservative = useMemo(() => computeModel(a, 'conservative'), [a]);
  const base = useMemo(() => computeModel(a, 'base'), [a]);
  const aggressive = useMemo(() => computeModel(a, 'aggressive'), [a]);

  const current = { conservative, base, aggressive }[scenario];

  const scenarioColors = {
    conservative: '#64748b',
    base: '#2563eb',
    aggressive: '#059669',
  };

  // Auto-flags
  const warnGM = a.grossMargin > 0.4 ? 'Очень высокая маржа для непродовольственного ритейла — проверь' : a.grossMargin < 0.08 ? 'Слишком низкая маржа — с ней окупаемости не будет' : null;
  const warnID = a.identifiedSharePct > 0.5 ? 'Очень высокая для оффлайн-ритейла — проверь' : null;
  const warnIDTarget = a.identifiedShareTargetPct > 0.7 ? 'Амбициозно — редко достижимо за 12 месяцев' : a.identifiedShareTargetPct <= a.identifiedSharePct ? 'Цель не выше текущего — драйвер D0 не сработает' : null;

  // Baseline расходы sum
  const baselineSum = a.currentPromoBudget + a.currentBloggerBudget + a.currentCommSpend + a.currentMktFTECost;

  // Идентификация — derived
  const currentIdRevenue = a.annualRevenue * a.identifiedSharePct;
  const revenueHeadroom = a.annualRevenue * (1 - a.identifiedSharePct);

  return (
    <div ref={rootRef} style={{ fontFamily: 'system-ui, -apple-system, sans-serif', color: '#0f172a', padding: 16, background: '#f8fafc', minHeight: '100vh' }}>
      <style>{`
        @keyframes spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media print {
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          body, html {
            background: white !important;
          }
          .roi-root {
            background: white !important;
            padding: 0 !important;
            min-height: 0 !important;
          }
          .roi-print-hide {
            display: none !important;
          }
          .roi-card,
          .roi-section {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          .roi-inputs-grid {
            display: grid !important;
            grid-template-columns: repeat(3, 1fr) !important;
            gap: 8px !important;
          }
          .roi-inputs-grid > * {
            page-break-inside: avoid;
            break-inside: avoid;
          }
          input, button {
            border-color: #cbd5e1 !important;
          }
          button {
            background: white !important;
            color: #334155 !important;
          }
          .roi-scenario-btn-active {
            border: 2px solid #0f172a !important;
            background: #0f172a !important;
            color: white !important;
          }
          .roi-key-results {
            background: #1e293b !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .roi-id-panel {
            background: #fef3c7 !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      <div className="roi-root" style={{ display: 'contents' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 12, gap: 12 }}>
        <div>
          <div style={{ fontSize: 20, fontWeight: 700 }}>Kirgu × Loymax — ROI Pre-Implementation Model</div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 3 }}>
            Предвнедренческая оценка. Все эффекты считаются через incremental gross profit. Наведи курсор на любой параметр или заголовок — появится смысловое пояснение.
          </div>
        </div>
        <button
          className="roi-print-hide"
          onClick={handleDownloadPDF}
          disabled={isPrinting}
          style={{
            padding: '8px 14px',
            background: isPrinting ? '#64748b' : '#0f172a',
            color: 'white',
            border: 'none',
            borderRadius: 6,
            cursor: isPrinting ? 'wait' : 'pointer',
            fontWeight: 600,
            fontSize: 12,
            whiteSpace: 'nowrap',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            opacity: isPrinting ? 0.7 : 1,
          }}
          title="Сохранит текущее состояние калькулятора как PDF в альбомной ориентации."
        >
          {isPrinting ? (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ animation: 'spin 1s linear infinite' }}>
                <line x1="12" y1="2" x2="12" y2="6" />
                <line x1="12" y1="18" x2="12" y2="22" />
                <line x1="4.93" y1="4.93" x2="7.76" y2="7.76" />
                <line x1="16.24" y1="16.24" x2="19.07" y2="19.07" />
                <line x1="2" y1="12" x2="6" y2="12" />
                <line x1="18" y1="12" x2="22" y2="12" />
                <line x1="4.93" y1="19.07" x2="7.76" y2="16.24" />
                <line x1="16.24" y1="7.76" x2="19.07" y2="4.93" />
              </svg>
              Формирую...
            </>
          ) : (
            <>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="7 10 12 15 17 10" />
                <line x1="12" y1="15" x2="12" y2="3" />
              </svg>
              Скачать PDF
            </>
          )}
        </button>
      </div>

      {/* СМОТРИ СЮДА — идентификационная панель */}
      <div className="roi-card roi-id-panel" style={{ background: 'linear-gradient(135deg, #fef3c7 0%, #fde68a 100%)', padding: 14, borderRadius: 8, marginBottom: 14, border: '1px solid #fbbf24' }}>
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, color: '#92400e', fontWeight: 700, marginBottom: 8 }}>
          <Tip text="Ключевая картина для Киргу: большая часть выручки идёт через анонимные чеки и не доступна для управления. Каждый процент роста identified share — это сотни миллионов выручки, которую можно превратить в управляемую.">
            Идентификационный разрыв — главное, что оптимизируем
          </Tip>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 14 }}>
          <div>
            <div style={{ fontSize: 10, color: '#78350f' }}>Identified share сейчас</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{fmtPct(a.identifiedSharePct)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: '#78350f' }}>Выручка с ID-клиентов</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{fmtRub(currentIdRevenue)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: '#78350f' }}>Revenue headroom (анонимный)</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{fmtRub(revenueHeadroom)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, color: '#78350f' }}>Цель identified share</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: '#0f172a' }}>{fmtPct(a.identifiedShareTargetPct)}</div>
          </div>
        </div>
      </div>

      {/* Scenario selector */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14 }} className="roi-card">
        {['conservative', 'base', 'aggressive'].map((s) => (
          <button
            key={s}
            onClick={() => setScenario(s)}
            className={scenario === s ? 'roi-scenario-btn-active' : ''}
            style={{
              flex: 1,
              padding: '10px 14px',
              border: scenario === s ? `2px solid ${scenarioColors[s]}` : '1px solid #cbd5e1',
              background: scenario === s ? scenarioColors[s] : 'white',
              color: scenario === s ? 'white' : '#334155',
              borderRadius: 6,
              cursor: 'pointer',
              fontWeight: 600,
              fontSize: 13,
              textTransform: 'capitalize',
            }}
          >
            {s === 'conservative' ? 'Conservative' : s === 'base' ? 'Base' : 'Aggressive'}
            <div style={{ fontSize: 10, fontWeight: 400, marginTop: 2, opacity: 0.85 }}>
              ×{SCENARIO_MULT[s].toFixed(2)} к uplift
            </div>
          </button>
        ))}
      </div>

      {/* KEY RESULTS */}
      <div className="roi-card roi-key-results" style={{ background: scenarioColors[scenario], color: 'white', padding: 16, borderRadius: 8, marginBottom: 14 }}>
        <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: 1, opacity: 0.85, marginBottom: 10 }}>
          Ключевые результаты — сценарий {scenario}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 14 }}>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>Net Y1</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{fmtRub(current.y1Net)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>ROI Y1</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{(current.y1ROI * 100).toFixed(0)}%</div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>Payback</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {current.paybackMonth ? `${current.paybackMonth} мес` : '> 24 мес'}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>Зрелый режим/год</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{fmtRub(current.grossAnnualBenefit)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>2Y net</div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>{fmtRub(current.twoYearNet)}</div>
          </div>
          <div>
            <div style={{ fontSize: 10, opacity: 0.8 }}>
              <Tip text="Во сколько раз минимально должен быть достигнут совокупный revenue-эффект, чтобы выйти в ноль за первый год. Значение ниже 1.0 означает, что даже при меньшем uplift окупаемость будет. Выше 1.0 — нужен uplift больше, чем в текущих assumptions.">
                <span style={{ color: 'white', opacity: 0.8 }}>Breakeven uplift</span>
              </Tip>
            </div>
            <div style={{ fontSize: 18, fontWeight: 700 }}>
              {current.breakevenRatio !== null && isFinite(current.breakevenRatio) ? (current.breakevenRatio * 100).toFixed(0) + '%' : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Mini cashflow chart */}
      <div className="roi-card" style={{ background: 'white', padding: 14, borderRadius: 8, marginBottom: 14, border: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
          <Tip text="Накопленный денежный поток по месяцам. Точка пересечения с нулём — момент окупаемости. Просадка в начале — one-off затраты на внедрение.">
            <span>Накопленный cashflow, 24 месяца — сценарий {scenario}</span>
          </Tip>
        </div>
        <svg viewBox="0 0 600 140" style={{ width: '100%', height: 140, display: 'block' }}>
          {(() => {
            const data = current.cashflowMonthly;
            const maxV = Math.max(...data, 0);
            const minV = Math.min(...data, 0);
            const range = maxV - minV || 1;
            const xs = (i) => (i / (data.length - 1)) * 580 + 10;
            const ys = (v) => 130 - ((v - minV) / range) * 120;
            const zeroY = ys(0);

            const linePath = data.map((v, i) => `${i === 0 ? 'M' : 'L'} ${xs(i)} ${ys(v)}`).join(' ');
            const areaPath = linePath + ` L ${xs(data.length - 1)} ${zeroY} L ${xs(0)} ${zeroY} Z`;

            return (
              <>
                <line x1="10" y1={zeroY} x2="590" y2={zeroY} stroke="#cbd5e1" strokeDasharray="3,3" />
                <line x1={xs(11)} y1="10" x2={xs(11)} y2="130" stroke="#e2e8f0" strokeDasharray="2,2" />
                <text x={xs(11) + 3} y="18" fontSize="9" fill="#94a3b8">Y1/Y2</text>
                <path d={areaPath} fill={scenarioColors[scenario]} fillOpacity="0.15" />
                <path d={linePath} fill="none" stroke={scenarioColors[scenario]} strokeWidth="2" />
                {current.paybackMonth && current.paybackMonth <= 24 && (
                  <>
                    <circle cx={xs(current.paybackMonth - 1)} cy={ys(0)} r="5" fill={scenarioColors[scenario]} />
                    <text x={xs(current.paybackMonth - 1) + 8} y={ys(0) - 6} fontSize="10" fill="#0f172a" fontWeight="700">
                      Payback M{current.paybackMonth}
                    </text>
                  </>
                )}
                <text x="12" y={ys(maxV) + 10} fontSize="9" fill="#64748b">{fmtRub(maxV)}</text>
                <text x="12" y={ys(minV) - 2} fontSize="9" fill="#64748b">{fmtRub(minV)}</text>
                <text x={xs(0)} y="140" fontSize="9" fill="#94a3b8">M1</text>
                <text x={xs(11)} y="140" fontSize="9" fill="#94a3b8">M12</text>
                <text x={xs(23)} y="140" fontSize="9" fill="#94a3b8">M24</text>
              </>
            );
          })()}
        </svg>
      </div>

      {/* Сравнение сценариев */}
      <div className="roi-card" style={{ background: 'white', padding: 14, borderRadius: 8, marginBottom: 14, border: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Сравнение сценариев</div>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', fontSize: 12, borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid #e2e8f0' }}>
                <th style={{ textAlign: 'left', padding: 6 }}>Метрика</th>
                <th style={{ textAlign: 'right', padding: 6, color: scenarioColors.conservative }}>Conservative</th>
                <th style={{ textAlign: 'right', padding: 6, color: scenarioColors.base }}>Base</th>
                <th style={{ textAlign: 'right', padding: 6, color: scenarioColors.aggressive }}>Aggressive</th>
              </tr>
            </thead>
            <tbody>
              {[
                ['Зрелый gross benefit/год', 'grossAnnualBenefit', fmtRub],
                ['Y1 benefit (с ramp)', 'y1Benefit', fmtRub],
                ['Y1 total cost', 'y1TotalCost', fmtRub],
                ['Y1 net', 'y1Net', fmtRub],
                ['Y1 ROI', 'y1ROI', (v) => (v * 100).toFixed(0) + '%'],
                ['Payback', 'paybackMonth', (v) => (v ? v + ' мес' : '> 24 мес')],
                ['Y2 recurring cost', 'y2Recurring', fmtRub],
                ['2Y net', 'twoYearNet', fmtRub],
                ['2Y ROI', 'twoYearROI', (v) => (v * 100).toFixed(0) + '%'],
              ].map(([label, key, fmt]) => (
                <tr key={key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: 6, color: '#475569' }}>{label}</td>
                  <td style={{ textAlign: 'right', padding: 6, fontFamily: 'monospace' }}>{fmt(conservative[key])}</td>
                  <td style={{ textAlign: 'right', padding: 6, fontFamily: 'monospace', fontWeight: 700 }}>{fmt(base[key])}</td>
                  <td style={{ textAlign: 'right', padding: 6, fontFamily: 'monospace' }}>{fmt(aggressive[key])}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Waterfall */}
      <div className="roi-card" style={{ background: 'white', padding: 14, borderRadius: 8, marginBottom: 14, border: '1px solid #e2e8f0' }}>
        <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
          Waterfall — сценарий {scenario} (зрелый режим)
        </div>
        {Object.entries(current.drivers).map(([k, d]) => {
          const maxVal = Math.max(...Object.values(current.drivers).map((x) => Math.abs(x.value)), 1);
          const width = (Math.abs(d.value) / maxVal) * 100;
          const isRev = d.type === 'rev';
          return (
            <div key={k} style={{ display: 'flex', alignItems: 'center', marginBottom: 6, fontSize: 12 }}>
              <div style={{ width: 240, color: '#475569' }}>{d.label}</div>
              <div style={{ flex: 1, background: '#f1f5f9', height: 18, borderRadius: 3, position: 'relative' }}>
                <div
                  style={{
                    width: width + '%',
                    height: '100%',
                    background: isRev ? '#3b82f6' : '#10b981',
                    borderRadius: 3,
                    transition: 'width 0.3s',
                  }}
                />
              </div>
              <div style={{ width: 110, textAlign: 'right', fontFamily: 'monospace', paddingLeft: 8 }}>{fmtRub(d.value)}</div>
            </div>
          );
        })}
        <div style={{ borderTop: '1px solid #e2e8f0', marginTop: 8, paddingTop: 8, fontSize: 12 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span style={{ color: '#3b82f6', fontWeight: 500 }}>Revenue-side (D0–D4, до overlap)</span>
            <span style={{ fontFamily: 'monospace' }}>{fmtRub(current.revenueSideRaw)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, color: '#ef4444' }}>
            <span>− Overlap adjustment</span>
            <span style={{ fontFamily: 'monospace' }}>−{fmtRub(current.overlapAdj)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span style={{ color: '#10b981', fontWeight: 500 }}>+ Cost / efficiency (D5–D8)</span>
            <span style={{ fontFamily: 'monospace' }}>{fmtRub(current.costSavingSide)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3, color: '#ef4444' }}>
            <span>− Инкр. коммуникационные расходы</span>
            <span style={{ fontFamily: 'monospace' }}>−{fmtRub(current.incComm)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, marginTop: 6, paddingTop: 6, borderTop: '1px solid #e2e8f0' }}>
            <span>= Gross annual benefit (зрелый)</span>
            <span style={{ fontFamily: 'monospace' }}>{fmtRub(current.grossAnnualBenefit)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', color: '#64748b', marginTop: 3 }}>
            <span>× Ramp Y1 ({(current.avgRampY1 * 100).toFixed(0)}%)</span>
            <span style={{ fontFamily: 'monospace' }}>= {fmtRub(current.y1Benefit)}</span>
          </div>
        </div>
      </div>

      {/* INPUTS */}
      <div className="roi-card" style={{ background: 'white', padding: 14, borderRadius: 8, border: '1px solid #e2e8f0' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div style={{ fontSize: 13, fontWeight: 700 }}>Assumptions (редактируемые)</div>
          <button
            onClick={reset}
            className="roi-print-hide"
            style={{ padding: '4px 10px', border: '1px solid #cbd5e1', borderRadius: 4, background: 'white', cursor: 'pointer', fontSize: 11 }}
          >
            Reset to defaults
          </button>
        </div>
        <div style={{ fontSize: 11, color: '#94a3b8', marginBottom: 12 }}>
          <span style={{ color: '#10b981', fontWeight: 600 }}>HIGH</span> — твёрдые цифры.
          <span style={{ color: '#f59e0b', fontWeight: 600, marginLeft: 10 }}>MEDIUM</span> — proxy / benchmark.
          <span style={{ color: '#ef4444', fontWeight: 600, marginLeft: 10 }}>LOW</span> — требует валидации.
          <span style={{ marginLeft: 10 }}>Наведи курсор на любой параметр или заголовок — появится пояснение.</span>
        </div>

        <div className="roi-inputs-grid" style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 12 }}>
          <Section title="Базовая экономика Киргу" color="#fef3c7" tooltip={TOOLTIPS.sec_economics}>
            <Field label="Годовая выручка, ₽" value={a.annualRevenue} onChange={update('annualRevenue')} step={100_000_000} confidence="low" tooltip={TOOLTIPS.annualRevenue} />
            <Field label="Gross Margin" value={a.grossMargin} onChange={update('grossMargin')} step={0.01} suffix={fmtPct(a.grossMargin)} confidence="low" tooltip={TOOLTIPS.grossMargin} warn={warnGM} />
            <Field label="Активные идентифицированные" value={a.activeCustomers} onChange={update('activeCustomers')} step={10000} confidence="medium" tooltip={TOOLTIPS.activeCustomers} />
            <Field label="Средний чек, ₽" value={a.avgCheck} onChange={update('avgCheck')} step={100} confidence="medium" tooltip={TOOLTIPS.avgCheck} />
            <Field label="Частота покупок/год" value={a.purchasesPerYear} onChange={update('purchasesPerYear')} step={0.1} confidence="medium" tooltip={TOOLTIPS.purchasesPerYear} />
            <Field label="Доля at-risk" value={a.atRiskShare} onChange={update('atRiskShare')} step={0.05} suffix={fmtPct(a.atRiskShare)} confidence="medium" tooltip={TOOLTIPS.atRiskShare} />
            <Field label="Спящий реестр / активные" value={a.sleepingBaseMultiplier} onChange={update('sleepingBaseMultiplier')} step={0.1} confidence="medium" tooltip={TOOLTIPS.sleepingBaseMultiplier} />
          </Section>

          <Section title="Идентификация чеков" color="#fef3c7" tooltip={TOOLTIPS.sec_identification}>
            <Field label="Общее кол-во чеков/год" value={a.totalAnnualCheques} onChange={update('totalAnnualCheques')} step={50000} confidence="medium" tooltip={TOOLTIPS.totalAnnualCheques} />
            <Field label="Identified share сейчас" value={a.identifiedSharePct} onChange={update('identifiedSharePct')} step={0.01} suffix={fmtPct(a.identifiedSharePct)} confidence="medium" tooltip={TOOLTIPS.identifiedSharePct} warn={warnID} />
            <Field label="Целевая identified share" value={a.identifiedShareTargetPct} onChange={update('identifiedShareTargetPct')} step={0.05} suffix={fmtPct(a.identifiedShareTargetPct)} confidence="medium" tooltip={TOOLTIPS.identifiedShareTargetPct} warn={warnIDTarget} />
            <Field label="Incremental conversion от ID" value={a.idGrowthConversionPct} onChange={update('idGrowthConversionPct')} step={0.01} suffix={fmtPct(a.idGrowthConversionPct)} confidence="low" tooltip={TOOLTIPS.idGrowthConversionPct} />
            <div style={{ fontSize: 11, color: '#92400e', marginTop: 6, padding: 6, background: '#fef3c7', borderRadius: 4 }}>
              Дополнительных ID-чеков/год: <b>{fmtNum(current.additionalIdCheques)}</b>
            </div>
          </Section>

          <Section
            title="Текущие расходы (baseline)"
            color="#fef3c7"
            tooltip={TOOLTIPS.sec_baseline}
            headerRight={`Σ ${fmtRub(baselineSum)}`}
          >
            <Field label="Промо-бюджет (скидки, акции), ₽" value={a.currentPromoBudget} onChange={update('currentPromoBudget')} step={1_000_000} confidence="low" tooltip={TOOLTIPS.currentPromoBudget} />
            <Field label="Блогерские интеграции, ₽" value={a.currentBloggerBudget} onChange={update('currentBloggerBudget')} step={500_000} confidence="low" tooltip={TOOLTIPS.currentBloggerBudget} />
            <Field label="Коммуникации (SMS/push/email), ₽" value={a.currentCommSpend} onChange={update('currentCommSpend')} step={100_000} confidence="low" tooltip={TOOLTIPS.currentCommSpend} />
            <Field label="FTE маркетинга/CRM/BI, ₽" value={a.currentMktFTECost} onChange={update('currentMktFTECost')} step={100_000} confidence="low" tooltip={TOOLTIPS.currentMktFTECost} />
          </Section>

          <Section title="Uplift-коэффициенты (base)" tooltip={TOOLTIPS.sec_uplifts}>
            <Field label="Реактивация спящих" value={a.reactivationUpliftPct} onChange={update('reactivationUpliftPct')} step={0.005} suffix={fmtPct(a.reactivationUpliftPct)} confidence="medium" tooltip={TOOLTIPS.reactivationUpliftPct} />
            <Field label="Покупок на реактивированного/год" value={a.reactPurchasesPerYear} onChange={update('reactPurchasesPerYear')} step={0.1} confidence="medium" tooltip={TOOLTIPS.reactPurchasesPerYear} />
            <Field label="Защита at-risk" value={a.preventedChurnPct} onChange={update('preventedChurnPct')} step={0.01} suffix={fmtPct(a.preventedChurnPct)} confidence="medium" tooltip={TOOLTIPS.preventedChurnPct} />
            <Field label="Рост частоты" value={a.frequencyUpliftPct} onChange={update('frequencyUpliftPct')} step={0.005} suffix={fmtPct(a.frequencyUpliftPct)} confidence="medium" tooltip={TOOLTIPS.frequencyUpliftPct} />
            <Field label="Рост AOV" value={a.aovUpliftPct} onChange={update('aovUpliftPct')} step={0.005} suffix={fmtPct(a.aovUpliftPct)} confidence="medium" tooltip={TOOLTIPS.aovUpliftPct} />
            <Field label="Конверсия кампаний" value={a.campaignConvUpliftPct} onChange={update('campaignConvUpliftPct')} step={0.01} suffix={fmtPct(a.campaignConvUpliftPct)} confidence="medium" tooltip={TOOLTIPS.campaignConvUpliftPct} />
            <Field label="Доля выручки в таргет. кампаниях" value={a.targetedCampaignShare} onChange={update('targetedCampaignShare')} step={0.05} suffix={fmtPct(a.targetedCampaignShare)} confidence="medium" tooltip={TOOLTIPS.targetedCampaignShare} />
            <Field label="Promo reducible share" value={a.promoReducibleShare} onChange={update('promoReducibleShare')} step={0.05} suffix={fmtPct(a.promoReducibleShare)} confidence="medium" tooltip={TOOLTIPS.promoReducibleShare} />
            <Field label="Promo optimization rate" value={a.promoOptimizationRate} onChange={update('promoOptimizationRate')} step={0.05} suffix={fmtPct(a.promoOptimizationRate)} confidence="medium" tooltip={TOOLTIPS.promoOptimizationRate} />
            <Field label="Эффективность блогеров (рост)" value={a.bloggerEfficiencyGain} onChange={update('bloggerEfficiencyGain')} step={0.1} suffix={'×' + (1 + a.bloggerEfficiencyGain).toFixed(1)} confidence="medium" tooltip={TOOLTIPS.bloggerEfficiencyGain} hint={`1.0 = рост в 2 раза (+100%)`} />
            <Field label="Коммуникации (эффективность)" value={a.commEfficiencyGain} onChange={update('commEfficiencyGain')} step={0.05} suffix={fmtPct(a.commEfficiencyGain)} confidence="high" tooltip={TOOLTIPS.commEfficiencyGain} />
            <Field label="Производительность FTE" value={a.fteEfficiencyGain} onChange={update('fteEfficiencyGain')} step={0.05} suffix={fmtPct(a.fteEfficiencyGain)} confidence="high" tooltip={TOOLTIPS.fteEfficiencyGain} />
          </Section>

          <Section title="Incentive cost" tooltip={TOOLTIPS.sec_incentive}>
            <Field label="Реактивация" value={a.incentiveCostReact} onChange={update('incentiveCostReact')} step={0.01} suffix={fmtPct(a.incentiveCostReact)} confidence="medium" tooltip={TOOLTIPS.incentiveCostReact} />
            <Field label="Частота" value={a.incentiveCostFreq} onChange={update('incentiveCostFreq')} step={0.01} suffix={fmtPct(a.incentiveCostFreq)} confidence="medium" tooltip={TOOLTIPS.incentiveCostFreq} />
            <Field label="AOV" value={a.incentiveCostAOV} onChange={update('incentiveCostAOV')} step={0.01} suffix={fmtPct(a.incentiveCostAOV)} confidence="medium" tooltip={TOOLTIPS.incentiveCostAOV} />
            <Field label="Campaign" value={a.incentiveCostCampaign} onChange={update('incentiveCostCampaign')} step={0.01} suffix={fmtPct(a.incentiveCostCampaign)} confidence="medium" tooltip={TOOLTIPS.incentiveCostCampaign} />
            <Field label="Инкр. расходы на комм-ции, ₽" value={a.incrementalCommCost} onChange={update('incrementalCommCost')} step={100_000} confidence="medium" tooltip={TOOLTIPS.incrementalCommCost} />
            <Field label="Overlap coefficient D0–D4" value={a.overlapCoeff} onChange={update('overlapCoeff')} step={0.02} suffix={fmtPct(a.overlapCoeff)} confidence="medium" tooltip={TOOLTIPS.overlapCoeff} />
          </Section>

          <Section title="Проектные затраты" color="#fee2e2" tooltip={TOOLTIPS.sec_project}>
            <Field label="Лицензия Loymax/год, ₽" value={a.licenseAnnual} onChange={update('licenseAnnual')} step={500_000} confidence="high" tooltip={TOOLTIPS.licenseAnnual} />
            <Field label="Рост цены лицензии со 2-го года" value={a.licenseIncreasePct} onChange={update('licenseIncreasePct')} step={0.05} suffix={fmtPct(a.licenseIncreasePct)} confidence="medium" tooltip={TOOLTIPS.licenseIncreasePct} />
            <Field label="Внедрение (one-off всё включено), ₽" value={a.implTotalOneOff} onChange={update('implTotalOneOff')} step={100_000} confidence="low" tooltip={TOOLTIPS.implTotalOneOff} />
            <Field label="Поддержка/доработки в год, ₽" value={a.supportAnnual} onChange={update('supportAnnual')} step={100_000} confidence="low" tooltip={TOOLTIPS.supportAnnual} />
            <div style={{ fontSize: 11, color: '#7f1d1d', marginTop: 6, padding: 6, background: 'white', borderRadius: 4 }}>
              Y1 total: <b style={{ fontFamily: 'monospace' }}>{fmtRub(current.y1TotalCost)}</b><br />
              Y2 total: <b style={{ fontFamily: 'monospace' }}>{fmtRub(current.y2TotalCost)}</b>
            </div>
          </Section>

          <Section title="Ramp-up" tooltip={TOOLTIPS.sec_ramp}>
            <Field label="Q1" value={a.rampQ1} onChange={update('rampQ1')} step={0.05} suffix={fmtPct(a.rampQ1)} confidence="medium" tooltip={TOOLTIPS.rampQ1} />
            <Field label="Q2" value={a.rampQ2} onChange={update('rampQ2')} step={0.05} suffix={fmtPct(a.rampQ2)} confidence="medium" tooltip={TOOLTIPS.rampQ2} />
            <Field label="Q3" value={a.rampQ3} onChange={update('rampQ3')} step={0.05} suffix={fmtPct(a.rampQ3)} confidence="medium" tooltip={TOOLTIPS.rampQ3} />
            <Field label="Q4" value={a.rampQ4} onChange={update('rampQ4')} step={0.05} suffix={fmtPct(a.rampQ4)} confidence="medium" tooltip={TOOLTIPS.rampQ4} />
            <div style={{ fontSize: 11, color: '#64748b', marginTop: 6 }}>
              Среднее по Y1: <b>{(((a.rampQ1 + a.rampQ2 + a.rampQ3 + a.rampQ4) / 4) * 100).toFixed(0)}%</b>
            </div>
          </Section>
        </div>
      </div>

      <div style={{ marginTop: 12, fontSize: 11, color: '#94a3b8', lineHeight: 1.5 }}>
        <b>Логика модели:</b> Revenue-side драйверы (D0–D4) корректируются на overlap (двойной счёт между идентификацией, реактивацией, частотой, AOV и таргетингом). Cost / efficiency (D5–D8) считаются независимо. Инкрементальные коммуникации вычитаются. Ramp-up применяется к Y1. Y2 лицензия индексируется согласно параметру роста цены. Payback считается по накопленному месячному cashflow с учётом one-off в месяце 0.
      </div>
      </div>
    </div>
  );
}
