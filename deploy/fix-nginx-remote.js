const fs = require('fs');
const path = require('path');
const { Client } = require('ssh2');

const PASS = process.env.DEPLOY_PASS;
if (!PASS) {
  console.error('Set DEPLOY_PASS environment variable');
  process.exit(1);
}

const localConfig = path.join(__dirname, 'live-wordcloud.nginx');
const remoteConfig = '/etc/nginx/sites-available/live-wordcloud';

function exec(conn, cmd) {
  return new Promise((resolve, reject) => {
    conn.exec(cmd, (err, stream) => {
      if (err) return reject(err);
      let errOut = '';
      stream.on('data', (d) => process.stdout.write(d));
      stream.stderr.on('data', (d) => {
        errOut += d;
        process.stderr.write(d);
      });
      stream.on('close', (code) => {
        if (code === 0) resolve();
        else reject(new Error(`Command failed (${code}): ${errOut}`));
      });
    });
  });
}

const conn = new Client();
conn
  .on('ready', () => {
    conn.sftp((err, sftp) => {
      if (err) throw err;
      sftp.fastPut(localConfig, remoteConfig, async (putErr) => {
        if (putErr) {
          conn.end();
          throw putErr;
        }
        try {
          await exec(
            conn,
            'ln -sf /etc/nginx/sites-available/live-wordcloud /etc/nginx/sites-enabled/live-wordcloud && nginx -t && systemctl reload nginx && echo NGINX_OK'
          );
          conn.end();
        } catch (e) {
          conn.end();
          throw e;
        }
      });
    });
  })
  .connect({
    host: process.env.DEPLOY_HOST || '130.49.149.152',
    username: 'root',
    password: PASS,
  });
