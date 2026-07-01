const { Client } = require('ssh2');

const PASS = process.env.DEPLOY_PASS;
if (!PASS) process.exit(1);

const cmd = [
  'echo "no slash:"; curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1/socket.io?EIO=4&transport=polling"',
  'echo "with slash:"; curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1/socket.io/?EIO=4&transport=polling"',
  'echo "no slash body:"; curl -s "http://127.0.0.1/socket.io?EIO=4&transport=polling" | head -c 80',
].join(' ; ');

const conn = new Client();
conn
  .on('ready', () => {
    conn.exec(cmd, (err, stream) => {
      if (err) throw err;
      stream.on('data', (d) => process.stdout.write(d));
      stream.stderr.on('data', (d) => process.stderr.write(d));
      stream.on('close', () => conn.end());
    });
  })
  .connect({ host: '130.49.149.152', username: 'root', password: PASS });
