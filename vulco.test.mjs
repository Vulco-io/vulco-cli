import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import http from 'node:http';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

async function run(args, reply = () => {}) {
  const asked = [], service = http.createServer((req, res) => { asked.push(req); reply(req, res, asked.length); });
  await new Promise((ready) => service.listen(0, '127.0.0.1', ready));
  const child = spawn(process.execPath, [fileURLToPath(new URL('vulco.mjs', import.meta.url)), ...args], { env: { ...process.env, VULCO_URL: `http://127.0.0.1:${service.address().port}`, VULCO_WAIT_MS: '1' } });
  let out = '', err = '';
  child.stdout.on('data', (chunk) => { out += chunk; }); child.stderr.on('data', (chunk) => { err += chunk; });
  const code = await new Promise((done) => child.on('close', done));
  service.close();
  return { asked, out, err, code };
}
const say = (status, text) => (_req, res) => { res.writeHead(status); res.end(text); };

test('the exit code says what happened, and no clear answer is never a pass', async () => {
  for (const [status, code] of [[200, 0], [417, 1], [400, 2], [424, 3], [500, 3], [302, 3], [429, 3]]) assert.equal((await run(['--require', 'pq', 'www.example.com'], say(status, 'words'))).code, code, String(status));
  assert.equal((await run(['a.example.com', 'b.example.com'], (req, res) => say(/a\./.test(req.url) ? 417 : 424, 'words')(req, res))).code, 1);
  assert.equal((await run(['www.example.com'], say(200, ''))).code, 3, 'an empty answer is no answer');
});

test('a pasted address works, and only the name is sent', async () => {
  const { asked } = await run(['--require', 'pq,cert30', 'https://WWW.example.com/secret?token=1'], say(200, 'ok'));
  assert.equal(asked[0].url, '/pq/www.example.com?require=pq%2Ccert30');
});

test('internal names and addresses are refused before anything is sent', async () => {
  const { asked, code } = await run(['intranet', '10.0.0.1', '-x.com'], say(200, 'ok'));
  assert.deepEqual([asked.length, code], [0, 2]);
});

test('it waits and tries again when it is told to slow down', async () => {
  const { asked, code } = await run(['www.example.com'], (req, res, n) => say(n < 3 ? 429 : 200, 'ok')(req, res));
  assert.deepEqual([asked.length, code], [3, 0]);
});

test('JSON output holds only JSON, and nothing can steer the terminal', async () => {
  const { out, err } = await run(['--json', 'www.example.com', 'intranet'], say(200, '{"host":"www.example.com"}'));
  assert.deepEqual(JSON.parse(out), { host: 'www.example.com' });
  assert.match(err, /intranet/);
  assert.ok(!(await run(['www.example.com'], say(200, 'a\u001b[2Jb\u009b2J'))).out.match(/[\u001b\u009b]/));
});

test('no website, or an unknown option, shows how to use it', async () => {
  for (const args of [[], ['--nope']]) { const { code, err } = await run(args); assert.equal(code, 2); assert.match(err, /--require/); }
  assert.equal((await run(['--help'])).code, 0);
});
