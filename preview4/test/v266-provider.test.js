/* v266 — طبقة المزوّد (فكرة LiteLLM في المتصفح): جيميناي + أي مزود متوافق مع OpenAI.
   القاعدة اللي ماتتكسرش: الأسماء بتتعمّى قبل الإرسال، والأرقام بتتحسب على الجهاز. */
const test = require('node:test');
const assert = require('node:assert');
const { makeSandbox } = require('./helpers/sandbox.js');

function sbWithFetch(fake) {
  const sb = makeSandbox();
  sb.fetch = fake;
  return sb;
}

test('المزوّدين متسجلين، والافتراضي جيميناي، والتاني بيطلب endpoint', () => {
  const sb = makeSandbox();
  const P = sb.HSX_PROVIDER;
  assert.ok(P, 'طبقة المزوّد مش محمّلة');
  const ids = P.list().map(x => x.id);
  assert.ok(ids.indexOf('gemini') >= 0 && ids.indexOf('openai') >= 0, 'المزوّدين مش متسجلين');
  assert.equal(P.providerId(), 'gemini', 'الافتراضي لازم يكون جيميناي');
  const oa = P.list().filter(x => x.id === 'openai')[0];
  assert.equal(oa.needsEndpoint, true, 'المزود المتوافق مع OpenAI لازم يطلب endpoint');
});

test('بدون مفتاح: مفيش أي نداء شبكة والرسالة واضحة', async () => {
  let called = 0;
  const sb = sbWithFetch(() => { called++; return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); });
  const r = await sb.HSX_PROVIDER.send({ prompt: 'سؤال', key: '' });
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'no_key');
  assert.equal(called, 0, 'ممنوع أي نداء من غير مفتاح');
});

test('مزود متوافق مع OpenAI من غير endpoint → رسالة واضحة مش شاشة بيضا', async () => {
  let called = 0;
  const sb = sbWithFetch(() => { called++; return Promise.resolve({ ok: true, json: () => Promise.resolve({}) }); });
  const r = await sb.HSX_PROVIDER.send({ prompt: 'سؤال', key: 'k', provider: 'openai', endpoint: '' });
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'no_endpoint');
  assert.ok(/endpoint/.test(r.error), 'الرسالة لازم تذكر الـendpoint');
  assert.equal(called, 0);
});

test('مفتاح غلط (401) → رسالة عربية واضحة', async () => {
  const sb = sbWithFetch(() => Promise.resolve({ ok: false, status: 401, json: () => Promise.resolve({ error: { message: 'API key not valid' } }) }));
  const r = await sb.HSX_PROVIDER.send({ prompt: 'سؤال', key: 'bad', provider: 'gemini' });
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'http');
  assert.ok(/المفتاح مرفوض/.test(r.error), 'الرسالة مش واضحة: ' + r.error);
});

test('الشبكة واقعة → رسالة محلية واضحة (مش استثناء)', async () => {
  const sb = sbWithFetch(() => Promise.reject(new Error('offline')));
  const r = await sb.HSX_PROVIDER.send({ prompt: 'سؤال', key: 'k', provider: 'gemini' });
  assert.equal(r.ok, false);
  assert.equal(r.kind, 'network');
  assert.ok(/مفيش اتصال/.test(r.error));
});

test('نفس السؤال المعمّى بيتبعت للمزوّدين — والرد بيتقرأ من الاتنين', async () => {
  const bodies = [];
  const sb = sbWithFetch((url, init) => {
    bodies.push({ url, body: init.body, auth: init.headers.Authorization || '' });
    if (/generativelanguage/.test(url)) return Promise.resolve({ ok: true, json: () => Promise.resolve({ candidates: [{ content: { parts: [{ text: 'رد-جيميناي' }] } }] }) });
    return Promise.resolve({ ok: true, json: () => Promise.resolve({ choices: [{ message: { content: 'رد-أوبن' } }] }) });
  });
  const g = await sb.HSX_PROVIDER.send({ prompt: 'رصيد ⟦P1⟧ كام', key: 'k1', provider: 'gemini', model: 'gemini-2.0-flash' });
  const o = await sb.HSX_PROVIDER.send({ prompt: 'رصيد ⟦P1⟧ كام', key: 'k2', provider: 'openai', model: 'any-model', endpoint: 'https://example.test/v1' });
  assert.equal(g.ok, true); assert.equal(o.ok, true);
  assert.equal(g.text, 'رد-جيميناي'); assert.equal(o.text, 'رد-أوبن');
  assert.ok(bodies[0].body.indexOf('⟦P1⟧') >= 0 && bodies[1].body.indexOf('⟦P1⟧') >= 0, 'السؤال المعمّى لازم يوصل زي ما هو');
  assert.ok(/Bearer k2/.test(bodies[1].auth), 'المزود المتوافق لازم ياخد Authorization');
  assert.ok(!/key=k2/.test(bodies[1].url), 'المفتاح مايتحطش في الـURL للمزود المتوافق');
});
