const STORAGE_KEY = 'gamestore_wishlist';
const contentDiv = document.getElementById('app-content');
const gamesBtn = document.getElementById('games-btn');
const homeBtn = document.getElementById('home-btn');
const aboutBtn = document.getElementById('about-btn');
const offlineBanner = document.getElementById('offline-banner');

const TAB_BUTTONS = ['games-btn', 'home-btn', 'about-btn'];

const GENRE_EMOJI = {
  RPG: '⚔️',
  Action: '💥',
  'Action RPG': '🗡️',
  FPS: '🔫',
  Puzzle: '🧩',
  Simulation: '🌾',
  Roguelite: '🎲',
  Metroidvania: '🕷️',
  'Co-op': '🤝',
};

const socket = typeof io !== 'undefined' ? io({ path: '/socket.io' }) : null;

function updateOnlineStatus() {
  if (!offlineBanner) return;
  offlineBanner.classList.toggle('visible', !navigator.onLine);
}

window.addEventListener('online', updateOnlineStatus);
window.addEventListener('offline', updateOnlineStatus);
updateOnlineStatus();

function setActiveButton(activeId) {
  TAB_BUTTONS.forEach((id) => document.getElementById(id)?.classList.remove('active'));
  document.getElementById(activeId)?.classList.add('active');
}

async function loadContent(page) {
  try {
    const response = await fetch(`/content/${page}.html`);
    const html = await response.text();
    contentDiv.innerHTML = html;
    if (page === 'home') initWishlist();
    if (page === 'games') initGamesCatalog();
  } catch (err) {
    contentDiv.innerHTML = '<p class="is-center text-error">Ошибка загрузки страницы.</p>';
    console.error(err);
  }
}

gamesBtn.addEventListener('click', () => {
  setActiveButton('games-btn');
  loadContent('games');
});

homeBtn.addEventListener('click', () => {
  setActiveButton('home-btn');
  loadContent('home');
});

aboutBtn.addEventListener('click', () => {
  setActiveButton('about-btn');
  loadContent('about');
});

function getWishlist() {
  return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
}

function saveWishlist(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function addWishlistItem(text, reminderTimestamp = null) {
  const items = getWishlist();
  const newItem = { id: Date.now(), text, reminder: reminderTimestamp };
  items.push(newItem);
  saveWishlist(items);

  if (!socket) return newItem;

  if (reminderTimestamp) {
    socket.emit('newReminder', {
      id: newItem.id,
      text,
      reminderTime: reminderTimestamp,
    });
  } else {
    socket.emit('newTask', { text, timestamp: Date.now() });
  }
  return newItem;
}

async function fetchGames() {
  try {
    const res = await fetch('/api/games');
    if (res.ok) return res.json();
  } catch {
    /* offline or API unavailable */
  }
  const res = await fetch('/data/games.json');
  if (!res.ok) throw new Error('Не удалось загрузить каталог');
  return res.json();
}

function initGamesCatalog() {
  const catalog = document.getElementById('games-catalog');
  if (!catalog) return;

  fetchGames()
    .then((games) => {
      catalog.innerHTML = games
        .map((game) => {
          const emoji = GENRE_EMOJI[game.category] ?? '🎮';
          const rating =
            game.rating != null
              ? `<span class="game-card__rating">★ ${game.rating}</span>`
              : '';
          return `
            <article class="game-card card" data-title="${game.title}">
              <div class="game-card__cover">${emoji}</div>
              <div class="game-card__body">
                <div class="game-card__genre">${game.category}</div>
                <h3 class="game-card__title">${game.title}</h3>
                <p class="game-card__desc">${game.description}</p>
                <div class="game-card__meta">
                  <span class="game-card__price">${game.price} ₽</span>
                  <span class="game-card__stock">На складе: ${game.stock}</span>
                  ${rating}
                </div>
              </div>
              <div class="game-card__actions">
                <button type="button" class="button primary btn-wishlist" data-title="${game.title}">
                  В желания
                </button>
              </div>
            </article>
          `;
        })
        .join('');

      const wishlistTitles = new Set(getWishlist().map((w) => w.text));

      catalog.querySelectorAll('.btn-wishlist').forEach((btn) => {
        const title = btn.dataset.title;
        if (wishlistTitles.has(title)) {
          btn.textContent = 'В списке';
          btn.disabled = true;
        }

        btn.addEventListener('click', () => {
          if (wishlistTitles.has(title)) {
            showToast(`«${title}» уже в списке желаний`);
            return;
          }
          addWishlistItem(title);
          wishlistTitles.add(title);
          showToast(`«${title}» добавлена в желания`);
          btn.textContent = 'В списке';
          btn.disabled = true;
        });
      });
    })
    .catch(() => {
      catalog.innerHTML =
        '<p class="is-center text-error">Не удалось загрузить каталог игр.</p>';
    });
}

function initWishlist() {
  const form = document.getElementById('wish-form');
  const titleInput = document.getElementById('game-title');
  const reminderForm = document.getElementById('reminder-form');
  const reminderTitle = document.getElementById('reminder-title');
  const reminderTime = document.getElementById('reminder-time');
  const list = document.getElementById('wishlist');

  function renderList() {
    const items = getWishlist();
    list.innerHTML = items
      .map((item) => {
        let reminderInfo = '';
        if (item.reminder) {
          const date = new Date(item.reminder);
          reminderInfo = `<br><small>Напоминание: ${date.toLocaleString('ru-RU')}</small>`;
        }
        return `<li class="card">${item.text}${reminderInfo}</li>`;
      })
      .join('');
  }

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = titleInput.value.trim();
    if (text) {
      addWishlistItem(text);
      renderList();
      titleInput.value = '';
    }
  });

  reminderForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const text = reminderTitle.value.trim();
    const datetime = reminderTime.value;
    if (!text || !datetime) return;

    const timestamp = new Date(datetime).getTime();
    if (timestamp <= Date.now()) {
      alert('Дата напоминания должна быть в будущем');
      return;
    }

    addWishlistItem(text, timestamp);
    renderList();
    reminderTitle.value = '';
    reminderTime.value = '';
  });

  renderList();
}

function showToast(message) {
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

if (socket) {
  socket.on('taskAdded', (task) => {
    showToast(`Новая игра в списке: ${task.text}`);
  });
}

function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function subscribeToPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(window.APP_CONFIG.vapidPublicKey),
  });

  await fetch('/subscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(subscription),
  });
}

async function unsubscribeFromPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;

  await fetch('/unsubscribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  await subscription.unsubscribe();
}

if ('serviceWorker' in navigator) {
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('/sw.js');
      console.log('Service Worker зарегистрирован:', reg.scope);

      const enableBtn = document.getElementById('enable-push');
      const disableBtn = document.getElementById('disable-push');

      if (enableBtn && disableBtn) {
        const existing = await reg.pushManager.getSubscription();
        if (existing) {
          enableBtn.style.display = 'none';
          disableBtn.style.display = 'inline-block';
        }

        enableBtn.addEventListener('click', async () => {
          if (Notification.permission === 'denied') {
            alert('Уведомления запрещены. Разрешите их в настройках браузера.');
            return;
          }
          if (Notification.permission === 'default') {
            const permission = await Notification.requestPermission();
            if (permission !== 'granted') {
              alert('Необходимо разрешить уведомления.');
              return;
            }
          }
          await subscribeToPush();
          enableBtn.style.display = 'none';
          disableBtn.style.display = 'inline-block';
        });

        disableBtn.addEventListener('click', async () => {
          await unsubscribeFromPush();
          disableBtn.style.display = 'none';
          enableBtn.style.display = 'inline-block';
        });
      }
    } catch (err) {
      console.error('Ошибка регистрации Service Worker:', err);
    }
  });
}

loadContent('games');
