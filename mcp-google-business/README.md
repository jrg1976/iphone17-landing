# MCP Google Business Profile

Servidor MCP para gestionar tu Google Business Profile desde Claude (Mac y PC).

## Herramientas disponibles

| Herramienta | Descripción |
|---|---|
| `list_accounts` | Lista tus cuentas de Google Business |
| `list_locations` | Lista las ubicaciones de una cuenta |
| `get_location` | Obtiene detalles de una ubicación |
| `update_location` | Actualiza horarios, teléfono, web, etc. |
| `list_reviews` | Lista reseñas (más recientes primero) |
| `reply_to_review` | Responde a una reseña |
| `delete_review_reply` | Elimina tu respuesta a una reseña |
| `list_posts` | Lista publicaciones activas |
| `create_post` | Crea un post (STANDARD, EVENT, OFFER, PRODUCT) |
| `delete_post` | Elimina un post |
| `get_insights` | Métricas: vistas, búsquedas, clics, llamadas |

---

## Setup (una vez)

### 1. Credenciales Google Cloud

1. Ve a [Google Cloud Console](https://console.cloud.google.com/)
2. Crea un proyecto (o usa uno existente)
3. Activa la **Business Profile API**:
   - APIs & Services → Library → "Business Profile API" → Habilitar
4. Crea credenciales OAuth 2.0:
   - APIs & Services → Credentials → Create Credentials → **OAuth client ID**
   - Tipo: **Desktop application**
   - Descarga el JSON o anota `client_id` y `client_secret`
5. En OAuth consent screen, agrega tu email como **Test user**

### 2. Instalar y autenticar

```bash
# En la carpeta del proyecto
cd mcp-google-business
npm install
npm run build

# Autenticar (abre el navegador, pega el código)
GOOGLE_CLIENT_ID=tu_client_id \
GOOGLE_CLIENT_SECRET=tu_client_secret \
npm run auth
```

El token se guarda en `~/.mcp-google-business-token.json` (válido en Mac y PC si ejecutas el auth en cada máquina).

### 3. Configurar Claude Desktop (Mac y PC)

Edita `~/Library/Application Support/Claude/claude_desktop_config.json` (Mac)  
o `%APPDATA%\Claude\claude_desktop_config.json` (Windows):

```json
{
  "mcpServers": {
    "google-business": {
      "command": "node",
      "args": ["/ruta/absoluta/a/mcp-google-business/dist/index.js"],
      "env": {
        "GOOGLE_CLIENT_ID": "tu_client_id",
        "GOOGLE_CLIENT_SECRET": "tu_client_secret"
      }
    }
  }
}
```

Reinicia Claude Desktop. El MCP aparecerá en el panel de herramientas.

---

## Uso desde Claude

Una vez configurado, puedes pedirle a Claude:

- *"Muéstrame mis cuentas de Google Business"*
- *"Lista las reseñas de accounts/123/locations/456"*
- *"Responde a la reseña X diciendo: Gracias por tu visita..."*
- *"Crea un post con la oferta del mes"*
- *"Dame las métricas de enero 2025"*

---

## Variables de entorno

| Variable | Descripción |
|---|---|
| `GOOGLE_CLIENT_ID` | Client ID de tu app OAuth |
| `GOOGLE_CLIENT_SECRET` | Client Secret de tu app OAuth |
