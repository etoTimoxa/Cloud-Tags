#!/usr/bin/env bash
set -euo pipefail

APP_DIR="/var/www/live-wordcloud"
DOMAIN="_"

echo "==> Installing system packages..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq

if ! command -v node >/dev/null 2>&1; then
  echo "==> Installing Node.js 20..."
  curl -fsSL https://deb.nodesource.com/setup_20.x | bash -
  apt-get install -y nodejs
fi

apt-get install -y nginx curl

if ! command -v pm2 >/dev/null 2>&1; then
  npm install -g pm2
fi

echo "==> Node $(node -v), npm $(npm -v)"

mkdir -p "$APP_DIR"
cd "$APP_DIR"

echo "==> Installing dependencies..."
npm install

echo "==> Building frontend..."
npm run build

echo "==> Configuring PM2..."
pm2 delete live-wordcloud 2>/dev/null || true
NODE_ENV=production pm2 start server.js --name live-wordcloud
pm2 save
pm2 startup systemd -u root --hp /root 2>/dev/null | tail -1 | bash || true

echo "==> Configuring Nginx..."
cat > /etc/nginx/sites-available/live-wordcloud << 'NGINX'
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

upstream wordcloud_backend {
    server 127.0.0.1:3000;
    keepalive 64;
}

server {
    listen 80 default_server;
    listen [::]:80 default_server;
    server_name _;

    client_max_body_size 1m;

    location ~ ^/socket.io {
        rewrite ^/socket.io$ /socket.io/ break;
        rewrite ^/socket.io\?(.*)$ /socket.io/?$1 break;
        proxy_pass http://wordcloud_backend;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 86400;
    }

    location /api/ {
        proxy_pass http://wordcloud_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }

    location / {
        proxy_pass http://wordcloud_backend;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
NGINX

ln -sf /etc/nginx/sites-available/live-wordcloud /etc/nginx/sites-enabled/live-wordcloud
rm -f /etc/nginx/sites-enabled/default
nginx -t
systemctl enable nginx
systemctl restart nginx

if command -v ufw >/dev/null 2>&1; then
  ufw allow OpenSSH 2>/dev/null || ufw allow 22/tcp
  ufw allow 80/tcp
  ufw allow 443/tcp
  ufw --force enable 2>/dev/null || true
fi

echo "==> Deploy complete!"
pm2 status
