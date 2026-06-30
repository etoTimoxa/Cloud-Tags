const { Client } = require('ssh2');
const PASS = process.env.DEPLOY_PASS;

const conn = new Client();
conn.on('ready', () => {
  const cmd = [
    'echo "==> Removing /opt/PC-RMDS..."',
    'rm -rf /opt/PC-RMDS',
    'echo "==> Disk after cleanup:"',
    'df -h /',
    'echo "==> Restarting app..."',
    'cd /var/www/live-wordcloud && pm2 restart live-wordcloud',
    'pm2 status',
  ].join('\n');

  conn.exec(cmd, (err, stream) => {
    if (err) throw err;
    stream.on('data', (d) => process.stdout.write(d));
    stream.stderr.on('data', (d) => process.stderr.write(d));
    stream.on('close', (code) => {
      conn.end();
      process.exit(code || 0);
    });
  });
}).connect({ host: '130.49.149.152', username: 'root', password: PASS });
