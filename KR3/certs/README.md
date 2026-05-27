# Сертификаты HTTPS

Поместите сюда файлы (они не попадают в git):

- `localhost.pem`
- `localhost-key.pem`

## Рекомендуется: mkcert

```bash
mkcert -install
mkcert -key-file certs/localhost-key.pem -cert-file certs/localhost.pem localhost 127.0.0.1 ::1
```

После этого перезапустите сервер — приложение откроется на **https://localhost:3443**.

## Альтернатива: OpenSSL

```bash
node scripts/generate-dev-certs.js
```

Браузер покажет предупреждение о самоподписанном сертификате — откройте сайт и подтвердите исключение.
