const fs = require('fs');
const path = require('path');
const { Client } = require('ssh2');

const PASS = process.env.DEPLOY_PASS;
if (!PASS) {
  console.error('Set DEPLOY_PASS environment variable');
  process.exit(1);
}

const ROOT = path.join(__dirname, '..');
const DIST = path.join(ROOT, 'client', 'dist');
const REMOTE_DIR = '/var/www/live-wordcloud/client/dist';

function collectFiles(dir, base = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      files.push(...collectFiles(full, base));
    } else {
      files.push({ local: full, remote: `${REMOTE_DIR}/${rel}` });
    }
  }
  return files;
}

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

function ensureDir(sftp, dirPath) {
  const parts = dirPath.split('/').filter(Boolean);
  let current = '';
  return parts.reduce(
    (chain, part) =>
      chain.then(
        () =>
          new Promise((resolve, reject) => {
            current += `/${part}`;
            sftp.mkdir(current, (err) => {
              if (err && err.code !== 4) return reject(err);
              resolve();
            });
          })
      ),
    Promise.resolve()
  );
}

async function main() {
  if (!fs.existsSync(DIST)) {
    throw new Error('Run npm run build first');
  }

  const files = collectFiles(DIST);
  const conn = new Client();

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve).on('error', reject).connect({
      host: process.env.DEPLOY_HOST || '130.49.149.152',
      username: 'root',
      password: PASS,
    });
  });

  console.log(`Uploading ${files.length} files to ${REMOTE_DIR}...`);
  await exec(conn, `rm -rf ${REMOTE_DIR} && mkdir -p ${REMOTE_DIR}`);

  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, s) => (err ? reject(err) : resolve(s)));
  });

  for (const file of files) {
    await ensureDir(sftp, path.posix.dirname(file.remote));
    await new Promise((resolve, reject) => {
      sftp.fastPut(file.local, file.remote, (err) => (err ? reject(err) : resolve()));
    });
    console.log(`uploaded ${file.remote}`);
  }

  conn.end();
  console.log('Frontend deploy OK');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
