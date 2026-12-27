#!/usr/bin/env node
// Asks vulco.io to look at public websites from outside. It sends the names you give it and nothing else.
import { parseArgs } from 'node:util';

const HELP = `Check public websites for post-quantum encryption and certificate trouble.

  vulco www.example.com api.example.com
  vulco --require pq,cert30,trust2027 www.example.com

  --require   what every website has to meet, separated by commas
                pq          offers post-quantum key exchange
                cert30      30 days or more left on the certificate (any number)
                trust2027   not affected when browsers drop P-256 authorities on 15 March 2027
  --json      one line of JSON for each website
  --help      this text

Ends with 0 when all is well, 1 when a requirement isn't met, 2 when it was asked something
it can't do, and 3 when there was no clear answer. No clear answer is never a pass.`;
const service = process.env.VULCO_URL || 'https://vulco.io';
const wait = Number(process.env.VULCO_WAIT_MS ?? 20_000);
const NAME = /^(?!\d+(\.\d+){3}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;
// What a server says about itself must not be able to steer the terminal.
const plain = (text) => text.replace(/[^\n\t\x20-\x7e\u00a0-\uffff]/g, '');

async function ask(host, require, json) {
  const query = new URLSearchParams({ ...(json ? { format: 'json' } : {}), ...(require ? { require } : {}) });
  for (let turn = 1; ; turn++) {
    let response;
    try {
      response = await fetch(`${service}/pq/${encodeURIComponent(host)}?${query}`, { redirect: 'manual', signal: AbortSignal.timeout(60_000), headers: { Accept: json ? 'application/json' : 'text/plain', 'User-Agent': 'vulco-cli', 'x-vulco-from': 'cli /' } });
    } catch { return { code: 3, text: `${host}: could not reach ${service}, so nothing was checked.` }; }
    if (response.status === 429 && turn < 3) { await new Promise((next) => setTimeout(next, wait)); continue; }
    // The page address says where a visit began, and the hint for curl users is of no use here.
    const text = plain((await response.text()).trim()).replace(/\?ref=curl\b/g, '?ref=cli').replace(/^In a build: .*\n/m, ''), known = { 200: 0, 417: 1, 400: 2, 424: 3 }[response.status];
    if (known !== undefined && text) return { code: known, text };
    return { code: 3, text: response.status === 429 ? `${host}: too many checks from here just now. Try again in a few minutes.` : `${host}: the check did not answer (${response.status}), so nothing was checked.` };
  }
}

let args;
try { args = parseArgs({ allowPositionals: true, options: { require: { type: 'string' }, json: { type: 'boolean' }, help: { type: 'boolean', short: 'h' } } }); } catch (error) { console.error(`${error.message}\n\n${HELP}`); process.exit(2); }
const { values, positionals } = args, hosts = [...new Set(positionals.map((name) => name.replace(/^https?:\/\//i, '').replace(/\/.*$/, '').toLowerCase()))];
if (values.help || !hosts.length) { (values.help ? console.log : console.error)(HELP); process.exit(values.help ? 0 : 2); }
if (values.require !== undefined && !/^[a-z0-9]+(,[a-z0-9]+)*$/i.test(values.require)) { console.error('--require takes names such as pq,cert30,trust2027'); process.exit(2); }

const codes = [];
for (const [i, host] of hosts.entries()) {
  const { code, text } = NAME.test(host) ? await ask(host, values.require, values.json) : { code: 2, text: `${plain(host)}: not a public website name.` };
  // Only answers go to the output, so that a script reading JSON never meets a sentence.
  (code < 2 || (code === 3 && values.json && text.startsWith('{')) ? console.log : console.error)(values.json || !i ? text : `\n${text}`);
  codes.push(code);
}
process.exitCode = [2, 1, 3].find((code) => codes.includes(code)) ?? 0;
