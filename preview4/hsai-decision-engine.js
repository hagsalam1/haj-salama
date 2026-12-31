/* HAJ SALAMA AI — Decision & Recommendation Engine
   Transforms detected anomalies into prioritized, owner-approved recommendations.
   STRICT READ-ONLY: NEVER executes any financial or database action automatically. */
(function (root) {
  'use strict';

  function build(anomalies, analytics) {
    var decisions = [];
    (anomalies || []).forEach(function (a, idx) {
      if (a.id === 'no_data') return;
      decisions.push({
        id: 'dec_' + a.id,
        priority: idx + 1,
        severity: a.severity,
        severityLabel: a.severityLabel,
        title: a.recommendation,
        basedOn: a.title,
        evidence: a.description,
        period: a.period,
        confidence: a.confidence,
        expectedImpact: a.expectedImpact,
        risks: a.risksAndAssumptions,
        requiresOwnerApproval: true
      });
    });

    /* Strategic opportunity if top buyers exist */
    if (analytics && analytics.customers && analytics.customers.topBuyers && analytics.customers.topBuyers.length >= 3) {
      var top3 = analytics.customers.topBuyers.slice(0, 3);
      decisions.push({
        id: 'dec_vip_retention',
        priority: decisions.length + 1,
        severity: 'low',
        severityLabel: 'فرصة',
        title: 'حافظ على أولوية التوريد والتسعير التنافسي لأعلى 3 عملاء مبيعًا',
        basedOn: 'تركّز المبيعات في كبار العملاء',
        evidence: top3.map(function (c) { return c.name + ' (' + Number(c.sales || 0).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ')'; }).join('، '),
        period: 'كل الملف',
        confidence: 'مرتفعة',
        expectedImpact: 'تثبيت الإيرادات الأساسية ومنع انتقال كبار العملاء للمنافسين.',
        risks: 'مراقبة سقف الائتمان وعدم التوسع في الآجل بدون ضمان سداد.',
        requiresOwnerApproval: true
      });
    }

    return decisions.slice(0, 12);
  }

  root.HSAI_DECISIONS = Object.freeze({ build: build });
})(typeof window !== 'undefined' ? window : globalThis);
