# Browser Fetch API

API pequena para renderizar uma URL com Chromium via Playwright e devolver HTML.

Ela nao usa tecnicas de cloak/stealth. Use apenas em paginas que voce tem permissao para acessar e respeite termos, rate limits e robots do site de origem.

## Instalar

```powershell
cd browser-fetch-api
npm install
npm run install-browser
```

## Rodar

Sem chave:

```powershell
npm start
```

Com chave e hosts permitidos:

```powershell
$env:FETCH_API_KEY="troque-esta-chave"
$env:ALLOWED_HOSTS="example.com,www.example.org"
$env:PORT="8788"
npm start
```

No Linux:

```bash
FETCH_API_KEY="troque-esta-chave" \
ALLOWED_HOSTS="example.com,www.example.org" \
PORT=8788 \
npm start
```

## Usar

GET (parametros na query):

```powershell
curl.exe "http://127.0.0.1:8788/fetch?url=https://example.com/&waitUntil=networkidle" `
  -H "authorization: Bearer troque-esta-chave"
```

POST (JSON no body):

```powershell
curl.exe -X POST "http://127.0.0.1:8788/fetch" `
  -H "content-type: application/json" `
  -H "authorization: Bearer troque-esta-chave" `
  --data "{\"url\":\"https://example.com/\",\"waitUntil\":\"networkidle\"}"
```

Resposta:

```json
{
  "ok": true,
  "status": 200,
  "url": "https://example.com/",
  "title": "Example Domain",
  "html": "<!DOCTYPE html>...",
  "truncated": false
}
```

## Opcoes do GET/POST /fetch

- `url`: obrigatorio.
- `waitUntil`: `domcontentloaded`, `load` ou `networkidle`.
- `selector`: seletor CSS opcional para aguardar antes de retornar.
- `timeoutMs`: timeout em ms, limitado a 120000.
- `locale`: padrao `pt-BR`.
- `userAgent`: opcional.
- `width` e `height`: viewport, padrao `1366x768`.

## Variaveis de ambiente

- `PORT`: porta HTTP, padrao `8788`.
- `FETCH_API_KEY`: se definida, exige `Authorization: Bearer ...` ou `x-api-key`.
- `ALLOWED_HOSTS`: lista separada por virgula. Se vazia, aceita qualquer host `http`/`https`.
- `MAX_HTML_BYTES`: limite do HTML retornado, padrao 5 MB.
- `DEFAULT_TIMEOUT_MS`: timeout padrao, padrao 45000.
- `HEADLESS`: use `false` para abrir o Chromium visivel em ambiente local.
