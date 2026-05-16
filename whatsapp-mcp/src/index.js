import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ErrorCode,
  McpError,
} from '@modelcontextprotocol/sdk/types.js';
import pkg from 'whatsapp-web.js';
import qrcode from 'qrcode-terminal';
import { fileURLToPath } from 'url';
import path from 'path';
import fs from 'fs';

const { Client, LocalAuth, MessageMedia } = pkg;
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SESSION_DIR = path.join(__dirname, '..', '.wwebjs_auth');

let client = null;
let clientReady = false;

function log(msg) {
  process.stderr.write(`[whatsapp-mcp] ${msg}\n`);
}

function initWhatsApp() {
  client = new Client({
    authStrategy: new LocalAuth({ dataPath: SESSION_DIR }),
    puppeteer: {
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-accelerated-2d-canvas',
        '--no-first-run',
        '--no-zygote',
        '--disable-gpu',
      ],
    },
  });

  client.on('qr', (qr) => {
    log('Escanea el código QR con WhatsApp para autenticarte:');
    qrcode.generate(qr, { small: true }, (code) => {
      process.stderr.write(code + '\n');
    });
  });

  client.on('authenticated', () => log('Autenticado correctamente.'));

  client.on('ready', () => {
    clientReady = true;
    log('Cliente WhatsApp listo.');
  });

  client.on('disconnected', (reason) => {
    clientReady = false;
    log(`Desconectado: ${reason}. Reconectando...`);
    setTimeout(() => client.initialize(), 5000);
  });

  client.on('auth_failure', (msg) => {
    log(`Error de autenticación: ${msg}`);
  });

  client.initialize().catch((err) => log(`Error al inicializar: ${err.message}`));
}

function requireReady() {
  if (!clientReady) {
    throw new McpError(
      ErrorCode.InternalError,
      'El cliente de WhatsApp no está listo. Escanea el código QR en stderr para autenticarte.'
    );
  }
}

function normalizeNumber(number) {
  const clean = number.replace(/[^\d+]/g, '');
  return clean.includes('@') ? clean : `${clean.replace(/^\+/, '')}@c.us`;
}

const server = new Server(
  { name: 'whatsapp-mcp-server', version: '1.0.0' },
  { capabilities: { tools: {} } }
);

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: 'send_message',
      description: 'Envía un mensaje de texto a un número de WhatsApp',
      inputSchema: {
        type: 'object',
        properties: {
          to: {
            type: 'string',
            description: 'Número de teléfono con código de país (ej: +5491112345678) o ID de chat',
          },
          message: {
            type: 'string',
            description: 'Texto del mensaje a enviar',
          },
        },
        required: ['to', 'message'],
      },
    },
    {
      name: 'get_chats',
      description: 'Lista todos los chats de WhatsApp (conversaciones recientes)',
      inputSchema: {
        type: 'object',
        properties: {
          limit: {
            type: 'number',
            description: 'Cantidad máxima de chats a devolver (por defecto 20)',
          },
        },
      },
    },
    {
      name: 'get_messages',
      description: 'Obtiene los mensajes recientes de un chat específico',
      inputSchema: {
        type: 'object',
        properties: {
          chat_id: {
            type: 'string',
            description: 'ID del chat o número de teléfono con código de país',
          },
          limit: {
            type: 'number',
            description: 'Cantidad de mensajes a obtener (por defecto 20)',
          },
        },
        required: ['chat_id'],
      },
    },
    {
      name: 'search_contacts',
      description: 'Busca contactos por nombre o número de teléfono',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Nombre o número a buscar',
          },
        },
        required: ['query'],
      },
    },
    {
      name: 'get_contact_info',
      description: 'Obtiene información de un contacto por su número de teléfono',
      inputSchema: {
        type: 'object',
        properties: {
          number: {
            type: 'string',
            description: 'Número de teléfono con código de país (ej: +5491112345678)',
          },
        },
        required: ['number'],
      },
    },
    {
      name: 'send_image',
      description: 'Envía una imagen a un número de WhatsApp desde una ruta de archivo local',
      inputSchema: {
        type: 'object',
        properties: {
          to: {
            type: 'string',
            description: 'Número de teléfono con código de país o ID de chat',
          },
          image_path: {
            type: 'string',
            description: 'Ruta absoluta al archivo de imagen local',
          },
          caption: {
            type: 'string',
            description: 'Texto de descripción de la imagen (opcional)',
          },
        },
        required: ['to', 'image_path'],
      },
    },
    {
      name: 'get_status',
      description: 'Verifica el estado de la conexión con WhatsApp',
      inputSchema: {
        type: 'object',
        properties: {},
      },
    },
  ],
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;

  try {
    switch (name) {
      case 'get_status': {
        const state = clientReady ? 'CONNECTED' : 'DISCONNECTED';
        return {
          content: [{ type: 'text', text: JSON.stringify({ state, ready: clientReady }) }],
        };
      }

      case 'send_message': {
        requireReady();
        const chatId = normalizeNumber(args.to);
        const msg = await client.sendMessage(chatId, args.message);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ success: true, message_id: msg.id._serialized, to: chatId }),
            },
          ],
        };
      }

      case 'get_chats': {
        requireReady();
        const limit = args.limit ?? 20;
        const chats = await client.getChats();
        const result = chats.slice(0, limit).map((c) => ({
          id: c.id._serialized,
          name: c.name,
          isGroup: c.isGroup,
          unreadCount: c.unreadCount,
          lastMessage: c.lastMessage
            ? {
                body: c.lastMessage.body?.substring(0, 100),
                timestamp: c.lastMessage.timestamp,
                fromMe: c.lastMessage.fromMe,
              }
            : null,
        }));
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      }

      case 'get_messages': {
        requireReady();
        const limit = args.limit ?? 20;
        const chatId = normalizeNumber(args.chat_id);
        const chat = await client.getChatById(chatId);
        const messages = await chat.fetchMessages({ limit });
        const result = messages.map((m) => ({
          id: m.id._serialized,
          body: m.body,
          fromMe: m.fromMe,
          from: m.from,
          timestamp: m.timestamp,
          type: m.type,
          hasMedia: m.hasMedia,
        }));
        return { content: [{ type: 'text', text: JSON.stringify(result) }] };
      }

      case 'search_contacts': {
        requireReady();
        const contacts = await client.getContacts();
        const q = args.query.toLowerCase();
        const matches = contacts
          .filter(
            (c) =>
              c.name?.toLowerCase().includes(q) ||
              c.pushname?.toLowerCase().includes(q) ||
              c.number?.includes(q)
          )
          .slice(0, 20)
          .map((c) => ({
            id: c.id._serialized,
            name: c.name || c.pushname || 'Sin nombre',
            number: c.number,
            isMyContact: c.isMyContact,
            isBlocked: c.isBlocked,
          }));
        return { content: [{ type: 'text', text: JSON.stringify(matches) }] };
      }

      case 'get_contact_info': {
        requireReady();
        const contactId = normalizeNumber(args.number);
        const contact = await client.getContactById(contactId);
        const info = {
          id: contact.id._serialized,
          name: contact.name,
          pushname: contact.pushname,
          number: contact.number,
          isMyContact: contact.isMyContact,
          isBlocked: contact.isBlocked,
          isBusiness: contact.isBusiness,
          isEnterprise: contact.isEnterprise,
        };
        return { content: [{ type: 'text', text: JSON.stringify(info) }] };
      }

      case 'send_image': {
        requireReady();
        if (!fs.existsSync(args.image_path)) {
          throw new McpError(ErrorCode.InvalidParams, `Archivo no encontrado: ${args.image_path}`);
        }
        const media = MessageMedia.fromFilePath(args.image_path);
        const chatId = normalizeNumber(args.to);
        const msg = await client.sendMessage(chatId, media, {
          caption: args.caption,
        });
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ success: true, message_id: msg.id._serialized, to: chatId }),
            },
          ],
        };
      }

      default:
        throw new McpError(ErrorCode.MethodNotFound, `Herramienta desconocida: ${name}`);
    }
  } catch (err) {
    if (err instanceof McpError) throw err;
    throw new McpError(ErrorCode.InternalError, err.message);
  }
});

async function main() {
  log('Iniciando servidor MCP de WhatsApp...');
  initWhatsApp();

  const transport = new StdioServerTransport();
  await server.connect(transport);
  log('Servidor MCP conectado via stdio.');
}

main().catch((err) => {
  log(`Error fatal: ${err.message}`);
  process.exit(1);
});
