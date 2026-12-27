/* HAJ SALAMA AI — Central Analysis Orchestrator
   Caches results by data fingerprint + role so unchanged data never triggers
   unnecessary recomputation, while new backups recompute immediately. */
(function (root) {
  'use strict';

  var CACHE_KEY = '';
  var CACHE_STATE = null;

  function run(force) {
    var ctx = root.HSAI_ADAPTER.collect();
    var key = ctx.meta.fingerprint + '|' + ctx.role + '|' + (ctx.hasData ? '1' : '0');
    if (!force && CACHE_STATE && CACHE_KEY === key) return CACHE_STATE;

    var ledgers = root.HSAI_ACCOUNTING.computeCustomerLedgers(ctx);
    var suppliers = root.HSAI_ACCOUNTING.computeSuppliers(ctx);
    var profit = root.HSAI_ACCOUNTING.computeProfit(ctx);
    var sales = root.HSAI_ANALYTICS.analyzeSales(ctx);
    var customers = root.HSAI_ANALYTICS.analyzeCustomers(ctx, ledgers, sales.refDate);
    var inventory = root.HSAI_ANALYTICS.analyzeInventory(ctx);
    var prices = root.HSAI_ANALYTICS.analyzePrices(ctx);

    var analytics = { sales: sales, customers: customers, suppliers: suppliers, inventory: inventory, prices: prices, profit: profit };
    var anomalies = root.HSAI_ANOMALIES.detect(ctx, analytics);
    var decisions = root.HSAI_DECISIONS.build(anomalies, analytics);
    var reconciliation = (root.HSAI_RECONCILIATION && ctx.role !== 'rep')
      ? root.HSAI_RECONCILIATION.reconcile(ctx, analytics)
      : null;

    var state = {
      brand: 'HAJ SALAMA AI',
      subtitle: 'المدير الذكي والخبير المحاسبي والتجاري لشركة الحاج سلامة للمجمدات',
      readOnly: true,
      computedAt: new Date().toISOString(),
      ctx: ctx,
      analytics: analytics,
      anomalies: anomalies,
      decisions: decisions,
      reconciliation: reconciliation,
      provider: root.HSAI_PROVIDER ? root.HSAI_PROVIDER.status() : { mode: 'local-free', label: 'محلي مجاني' }
    };

    CACHE_KEY = key;
    CACHE_STATE = state;
    return state;
  }

  function invalidate() {
    CACHE_KEY = '';
    CACHE_STATE = null;
  }

  root.HSAI_ENGINE = Object.freeze({ run: run, invalidate: invalidate });
})(typeof window !== 'undefined' ? window : globalThis);
