const fs = require('fs');
const path = require('path');

const vapid = require('../server/vapid');
const configPath = path.join(__dirname, '..', 'pwa', 'config.js');

const content = `window.APP_CONFIG = {
  vapidPublicKey: '${vapid.publicKey}',
};
`;

fs.writeFileSync(configPath, content);
console.log('config.js обновлён из server/vapid.json');
