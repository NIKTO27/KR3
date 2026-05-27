const express = require('express');
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const socketIo = require('socket.io');
const webpush = require('web-push');
const bodyParser = require('body-parser');
const cors = require('cors');

const vapidKeys = require('./vapid');

webpush.setVapidDetails(
  'mailto:gamestore-pwa@example.com',
  vapidKeys.publicKey,
  vapidKeys.privateKey
);

const PWA_DIR = path.join(__dirname, '..', 'pwa');
const CERT_DIR = path.join(__dirname, '..', 'certs');
const PORT_HTTP = 3002;
const PORT_HTTPS = 3444;

const app = express();
app.use(cors());
app.use(bodyParser.json());

const certFile = path.join(CERT_DIR, 'localhost.pem');
const keyFile = path.join(CERT_DIR, 'localhost-key.pem');
const useHttps = fs.existsSync(certFile) && fs.existsSync(keyFile);

const gamesDataPath = path.join(PWA_DIR, 'data', 'games.json');

app.get('/api/games', (_req, res) => {
  res.sendFile(gamesDataPath);
});

app.use(express.static(PWA_DIR));

const SUBS_FILE = path.join(__dirname, 'subscriptions.json');

function loadSubscriptions() {
  try {
    if (fs.existsSync(SUBS_FILE)) {
      return JSON.parse(fs.readFileSync(SUBS_FILE, 'utf8'));
    }
  } catch { /* ignore */ }
  return [];
}

function saveSubscriptions(subs) {
  try {
    fs.writeFileSync(SUBS_FILE, JSON.stringify(subs, null, 2));
  } catch (e) {
    console.error('Не удалось сохранить подписки:', e.message);
  }
}

let subscriptions = loadSubscriptions();
const reminders = new Map();

function sendPushToAll(payload) {
  if (subscriptions.length === 0) {
    console.log('Push: нет подписчиков');
    return;
  }
  subscriptions.forEach((sub) => {
    webpush
      .sendNotification(sub, payload)
      .then(() => console.log('Push отправлен:', sub.endpoint.slice(-30)))
      .catch((err) => {
        console.error('Push error', err.statusCode, err.message);
        // Если подписка протухла (410 Gone) — удаляем
        if (err.statusCode === 410 || err.statusCode === 404) {
          subscriptions = subscriptions.filter((s) => s.endpoint !== sub.endpoint);
          saveSubscriptions(subscriptions);
          console.log('Удалена невалидная подписка');
        }
      });
  });
}

function createServer() {
  if (useHttps) {
    return https.createServer(
      {
        key: fs.readFileSync(keyFile),
        cert: fs.readFileSync(certFile),
      },
      app
    );
  }
  return http.createServer(app);
}

const server = createServer();
const io = socketIo(server, {
  cors: { origin: '*', methods: ['GET', 'POST'] },
});

io.on('connection', (socket) => {
  console.log('Клиент подключён:', socket.id);

  socket.on('newTask', (task) => {
    io.emit('taskAdded', task);
    const payload = JSON.stringify({
      title: 'GameStore — новая игра',
      body: task.text,
    });
    sendPushToAll(payload);
  });

  socket.on('newReminder', (reminder) => {
    const { id, text, reminderTime } = reminder;
    const delay = reminderTime - Date.now();
    if (delay <= 0) return;

    if (reminders.has(id)) {
      clearTimeout(reminders.get(id).timeoutId);
    }

    const timeoutId = setTimeout(() => {
      const payload = JSON.stringify({
        title: 'Напоминание о релизе',
        body: text,
        reminderId: id,
      });
      sendPushToAll(payload);
      reminders.delete(id);
    }, delay);

    reminders.set(id, { timeoutId, text, reminderTime });
    console.log(`Напоминание #${id} запланировано через ${Math.round(delay / 1000)} с`);
  });

  socket.on('disconnect', () => {
    console.log('Клиент отключён:', socket.id);
  });
});

app.post('/subscribe', (req, res) => {
  const exists = subscriptions.some((s) => s.endpoint === req.body.endpoint);
  if (!exists) {
    subscriptions.push(req.body);
    saveSubscriptions(subscriptions);
    console.log('Новая подписка сохранена, всего:', subscriptions.length);
  }
  res.status(201).json({ message: 'Подписка сохранена' });
});

app.post('/unsubscribe', (req, res) => {
  const { endpoint } = req.body;
  subscriptions = subscriptions.filter((sub) => sub.endpoint !== endpoint);
  saveSubscriptions(subscriptions);
  res.status(200).json({ message: 'Подписка удалена' });
});

app.post('/snooze', (req, res) => {
  const reminderId = parseInt(req.query.reminderId, 10);
  if (!reminderId || !reminders.has(reminderId)) {
    return res.status(404).json({ error: 'Reminder not found' });
  }

  const reminder = reminders.get(reminderId);
  clearTimeout(reminder.timeoutId);

  const newDelay = 5 * 60 * 1000;
  const newTimeoutId = setTimeout(() => {
    const payload = JSON.stringify({
      title: 'Напоминание отложено',
      body: reminder.text,
      reminderId,
    });
    sendPushToAll(payload);
    reminders.delete(reminderId);
  }, newDelay);

  reminders.set(reminderId, {
    timeoutId: newTimeoutId,
    text: reminder.text,
    reminderTime: Date.now() + newDelay,
  });

  res.status(200).json({ message: 'Reminder snoozed for 5 minutes' });
});

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, https: useHttps, subscriptions: subscriptions.length });
});

const listenPort = useHttps ? PORT_HTTPS : PORT_HTTP;
server.listen(listenPort, () => {
  const protocol = useHttps ? 'https' : 'http';
  console.log(`GameStore PWA: ${protocol}://localhost:${listenPort}`);
  if (!useHttps) {
    console.log('Подсказка: для HTTPS создайте сертификаты в папке certs/ (см. README).');
  }
});

if (useHttps) {
  http
    .createServer((req, res) => {
      const host =
        req.headers.host?.replace(`:${PORT_HTTP}`, `:${PORT_HTTPS}`) ||
        `localhost:${PORT_HTTPS}`;
      res.writeHead(301, { Location: `https://${host}${req.url}` });
      res.end();
    })
    .listen(PORT_HTTP, () => {
      console.log(`HTTP :${PORT_HTTP} → редирект на HTTPS :${PORT_HTTPS}`);
    });
}
