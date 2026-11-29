# OrqueOps — Content & Commerce Ops Hub

Painel operacional centralizado para operação de **Afiliado Shopee + Distribuição YouTube/Instagram**, construído com Next.js 15 (App Router), Tailwind CSS, Notion API (`@notionhq/client`), n8n e Hermes Agent Gateway.

---

## 1. Executar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. Copiar arquivo de ambiente
cp .env.example .env

# 3. Rodar em desenvolvimento (com USE_MOCK_DATA=true para simulação local ou USE_MOCK_DATA=false + Notion API)
npm run dev
```

Acesse `http://localhost:3000`.

### Verificação de Produção Local

```bash
npm run typecheck
npm run lint
npm run build
npm run start
```

---

## 2. Configurar Banco de Dados no Notion API

Todas as chamadas ao Notion ocorrem **exclusivamente no servidor** (Server Components e Route Handlers `/api/*`).

1. Crie uma integração interna em **Notion Developers** (`https://www.notion.so/my-integrations`) e copie o token para `NOTION_API_KEY`.
2. Compartilhe (menu `Connections` / `Conectar a`) os 3 databases do Notion com sua integração:
   - **Produtos (`NOTION_DB_PRODUCTS_ID`)**: propriedades `ID do Produto` (rich_text), `Nome` (title), `Imagem` (rich_text), `Link Afiliado` (rich_text), `Preço` (number), `Comissao` (number), `Desconto` (number), `Vendas` (number), `Nota` (number), `Categoria` (rich_text), `Status` (select).
   - **Fila de Vídeos (`NOTION_DB_VIDEOS_ID`)**: propriedades `Titulo` (title), `Descricao` (rich_text), `Produto ID` (rich_text), `Canal` (rich_text), `Template` (rich_text), `Video URL` (rich_text), `Thumbnail URL` (rich_text), `Link Afiliado` (rich_text), `SubID` (rich_text), `Tags` (rich_text separado por vírgula), `Anotacoes` (rich_text), `Status` (select).
   - **Canais (`NOTION_DB_CHANNELS_ID`)**: propriedades `Nome` (title), `Plataforma` (select), `Tipo` (select), `Handle` (rich_text), `Seguidores` (number), `Status` (select).
3. No `.env`, defina `USE_MOCK_DATA=false` e preencha `NOTION_API_KEY` e os IDs dos databases.

---

## 3. Webhooks n8n e Hermes Gateway

Todas as integrações externas passam exclusivamente pelos Route Handlers BFF (`/api/*`):

| Rota Next.js BFF | Destino Server-Side | Observação |
| --- | --- | --- |
| `POST /api/hermes/chat` | `${HERMES_API_URL}/v1/chat/completions` | Stream SSE com `X-Accel-Buffering: no` |
| `POST /api/voice/transcribe` | `https://api.groq.com/openai/v1/audio/transcriptions` | Modelo `whisper-large-v3-turbo` (`pt`) |
| `POST /api/n8n/trigger` | `${N8N_WEBHOOK_BASE_URL}/{action}` | Header `X-OrqueOps-Secret` |
| `GET /api/health` | Probes de 3s para Next, Notion, Hermes, n8n e Groq | Healthcheck do container |

Endpoints esperados no `N8N_WEBHOOK_BASE_URL`:
- `POST /sync_offers`
- `POST /generate_video`
- `POST /approve_video`
- `POST /regenerate_video`

---

## 4. Deploy na VPS com Docker + Cloudflare Tunnel + Zero Trust Access

Esta arquitetura **não expõe a porta 3000 na internet** (`ports` fica omitido; apenas `expose: 3000` na rede Docker interna `proxy`).

### 4.1. Preparar rede Docker na VPS

```bash
docker network create proxy
```

### 4.2. Subir o container do OrqueOps

```bash
cp .env.example .env
# Edite o .env com suas credenciais reais e USE_MOCK_DATA=false
docker compose up -d --build
```

Verifique a saúde do container:

```bash
docker compose ps
docker exec orqueops-web node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>r.json()).then(console.log)"
```

### 4.3. Conectar ao Cloudflare Tunnel (`cloudflared`)

1. No **Cloudflare Zero Trust Dashboard** → **Networks** → **Tunnels**, crie um Tunnel (ou use o existente na rede Docker `proxy`).
2. Adicione um **Public Hostname**, por exemplo `ops.seudominio.com`:
   - **Type:** `HTTP`
   - **URL:** `orqueops-web:3000`
3. Caso o `cloudflared` rode no mesmo Docker Compose ou rede `proxy`, ele resolverá `orqueops-web:3000` diretamente pelo DNS interno do Docker.
4. **Streaming SSE no Cloudflare:** O endpoint `/api/hermes/chat` já responde com `Cache-Control: no-cache, no-transform` e `X-Accel-Buffering: no`. No Cloudflare, mantenha **Auto Minify** desativado ou crie uma Cache Rule dando *Bypass Cache* para `/api/*`.

### 4.4. Proteger com Cloudflare Access (Zero Trust)

Como o OrqueOps é um cockpit operacional interno:
1. No **Cloudflare Zero Trust** → **Access** → **Applications**, clique em **Add an application** → **Self-hosted**.
2. Configure o domínio `ops.seudominio.com`.
3. Crie uma política **Allow** restringindo ao seu e-mail (One-time PIN, Google Workspace ou GitHub).
