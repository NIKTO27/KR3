/**
 * Самоподписанный сертификат для localhost (если mkcert недоступен).
 * Браузер покажет предупреждение — откройте https://localhost:3443 и примите риск.
 */
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const outDir = path.join(__dirname, '..', 'certs');
const cert = path.join(outDir, 'localhost.pem');
const key = path.join(outDir, 'localhost-key.pem');

if (fs.existsSync(cert) && fs.existsSync(key)) {
  console.log('Сертификаты уже есть в certs/');
  process.exit(0);
}

fs.mkdirSync(outDir, { recursive: true });

const cmd =
  'openssl req -x509 -newkey rsa:2048 -nodes ' +
  `-keyout "${key}" -out "${cert}" -days 365 ` +
  '-subj "/CN=localhost"';

try {
  execSync(cmd, { stdio: 'inherit' });
  console.log('Сертификаты созданы:', outDir);
} catch {
  console.error('Установите OpenSSL или используйте mkcert (см. README).');
  process.exit(1);
}
