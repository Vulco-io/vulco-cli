# vulco

Check a website for post-quantum encryption and certificate trouble, from the command line. Free, no account.

```sh
git clone https://github.com/Vulco-io/vulco-cli.git
node vulco-cli/vulco.mjs www.example.com
```

You need Node.js 20 or newer. It has no other dependencies.

It tells you whether the site offers post-quantum key exchange, its TLS version, when its certificate runs out, and whether browsers plan to stop trusting its certificate authority on 15 March 2027.

## In a build or a scheduled job

```sh
node vulco-cli/vulco.mjs --require pq,cert30,trust2027 www.example.com api.example.com
```

| Value | It fails when |
|---|---|
| `pq` | the server doesn't offer post-quantum key exchange (X25519MLKEM768) |
| `cert30` | fewer than 30 days are left, or browsers don't trust the certificate now. Any number of days works |
| `trust2027` | the certificate comes from an authority with a P-256 key |

It ends with 0 when all is well, 1 when something isn't met, 2 when it was asked something it can't do, and 3 when there was no clear answer. Add `--json` for one line of JSON for each website.

## What it sends

The names you give it go to vulco.io, which opens each website from outside like any visitor. Nothing else leaves your computer. Internal names can't be checked: for those, [check a certificate list in your browser](https://vulco.io/certificate-list-check?ref=cli). The file never leaves your computer.

For GitHub, there's a [ready-made action](https://github.com/Vulco-io/certificate-check-action).

Made by [Vulco](https://vulco.io/?ref=cli). We help organisations move to post-quantum encryption.
