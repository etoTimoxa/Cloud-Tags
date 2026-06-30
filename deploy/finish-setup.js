const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const PASS = process.env.DEPLOY_PASS;
const setupScript = fs
  .readFileSync(path.join(__dirname, 'remote-setup-prod.sh'), 'utf8')
  .replace(/\r\n/g, '\n');

const conn = new Client();
conn.on('ready', () => {
  conn.exec(setupScript, (err, stream) => {
    if (err) throw err;
    stream.on('data', (d) => process.stdout.write(d));
    stream.stderr.on('data', (d) => process.stderr.write(d));
    stream.on('close', (code) => {
      conn.end();
      process.exit(code || 0);
    });
  });
}).connect({
  host: '130.49.149.152',
  username: 'root',
  password: PASS,
});
