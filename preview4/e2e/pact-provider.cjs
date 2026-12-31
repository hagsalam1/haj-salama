/* v657: التحقق من ناحية المزوّد — نفس العقد بيتحقق منه على خادم حقيقي بيرجّع
   نفس شكل المستندات اللي المنصة بتقراها. التشغيل: node e2e/pact-provider.cjs */
const http = require('http');
const path = require('path');
const { Verifier } = require('@pact-foundation/pact');

const POINTER = { uploadId: 'my8vkyqf8banf6', at: 1798725716275, chunks: 12 };
const META = { uploadId: 'my8vkyqf8banf6', chunks: 12, bytes: 3600000, sha256: 'd7064c6fb2359c3f', payloadSha: '3b4e30cae6', at: 1798725716275, day: '2026-12-28', mixed: false };
const SUMMARY = { uploadId: 'my8vkyqf8banf6', chunks: 12, sig: 'sha|12', d: 'H4sIAAA', bytes: 520000 };
const CHUNK = { i: 0, n: 12, u: 'my8vkyqf8banf6', d: 'H4sIAAA' };

const server = http.createServer(function (req, res) {
  const routes = { '/pointer': POINTER, '/meta': META, '/summary': SUMMARY, '/chunk/0': CHUNK };
  const body = routes[req.url];
  res.writeHead(body ? 200 : 404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body || { error: 'not found' }));
});

server.listen(0, '127.0.0.1', async function () {
  const port = server.address().port;
  try {
    const out = await new Verifier({
      providerBaseUrl: 'http://127.0.0.1:' + port,
      pactUrls: [path.resolve(__dirname, '..', 'pacts', 'hsx-platform-hsx-snapshot-store.json')],
      provider: 'hsx-snapshot-store',
      logLevel: 'warn'
    }).verifyProvider();
    console.log('PACT_PROVIDER_OK');
    server.close();
    process.exit(0);
  } catch (e) {
    console.error('PACT_PROVIDER_FAIL', e && e.message);
    server.close();
    process.exit(1);
  }
});
