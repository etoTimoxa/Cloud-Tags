const { Client } = require('ssh2');
const fs = require('fs');
const path = require('path');

const HOST = process.env.DEPLOY_HOST || '130.49.149.152';
const USER = process.env.DEPLOY_USER || 'root';
const PASS = process.env.DEPLOY_PASS;
const REMOTE_DIR = '/var/www/live-wordcloud';
const ROOT = path.join(__dirname, '..');

const SKIP_DIRS = new Set(['node_modules', '.git', '.cursor', 'client/src', 'client/node_modules']);
const SKIP_FILES = new Set(['.env']);
const INCLUDE_ONLY_ROOT = new Set([
  'server.js', 'wordStore.js', 'moderation.js', 'roomManager.js',
]);

function shouldInclude(rel) {
  if (rel.startsWith('client/')) {
    return rel.startsWith('client/dist/') || rel === 'client/dist';
  }
  if (rel.startsWith('deploy/')) return false;
  return INCLUDE_ONLY_ROOT.has(path.basename(rel)) || rel === '';
}

function collectFiles(dir, base = dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(base, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name) || SKIP_DIRS.has(rel)) continue;
      if (rel.startsWith('client/') && !rel.startsWith('client/dist')) continue;
      files.push(...collectFiles(full, base));
    } else if (!SKIP_FILES.has(entry.name)) {
      if (!shouldInclude(rel)) continue;
      files.push({ local: full, remote: `${REMOTE_DIR}/${rel}` });
    }
  }
  files.push({ local: path.join(__dirname, 'package.prod.json'), remote: `${REMOTE_DIR}/package.json` });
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

function upload(sftp, files) {
  return files.reduce(
    (chain, file) =>
      chain.then(async () => {
        const remoteDir = path.posix.dirname(file.remote);
        await ensureDir(sftp, remoteDir);
        await new Promise((resolve, reject) => {
          sftp.fastPut(file.local, file.remote, (err) => (err ? reject(err) : resolve()));
        });
        process.stdout.write(`uploaded ${file.remote}\n`);
      }),
    Promise.resolve()
  );
}

async function main() {
  if (!PASS) {
    console.error('Set DEPLOY_PASS');
    process.exit(1);
  }

  const files = collectFiles(ROOT);
  const conn = new Client();

  await new Promise((resolve, reject) => {
    conn.on('ready', resolve).on('error', reject).connect({
      host: HOST, port: 22, username: USER, password: PASS, readyTimeout: 30000,
    });
  });

  console.log('Connected to', HOST);

  await exec(conn, [
    'journalctl --vacuum-time=2d || true',
    'apt-get clean || true',
    'find /var/log -type f \\( -name "*.gz" -o -name "*.1" \\) -delete 2>/dev/null || true',
    'find /var/log -type f -size +10M -exec truncate -s 0 {} + 2>/dev/null || true',
    'df -h /',
  ].join('; '));

  const sftp = await new Promise((resolve, reject) => {
    conn.sftp((err, s) => (err ? reject(err) : resolve(s)));
  });

  await exec(conn, `rm -rf ${REMOTE_DIR} && mkdir -p ${REMOTE_DIR}`);
  console.log(`Uploading ${files.length} files...`);
  await upload(sftp, files);

  const setupScript = fs
    .readFileSync(path.join(__dirname, 'remote-setup-prod.sh'), 'utf8')
    .replace(/\r\n/g, '\n');
  await exec(conn, setupScript);

  conn.end();
  console.log(`\nDone! http://${HOST}/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
