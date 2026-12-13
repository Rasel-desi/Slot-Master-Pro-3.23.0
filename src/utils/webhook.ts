import type {BookingNotificationPayload, WebhookConfig} from '../types';

export const DEFAULT_WEBHOOK_CONFIG: WebhookConfig = {
  enabled: false,
  notifyOnSlotFound: true,
  notifyOnConfirmed: true,
  includeApplicantDetails: true,
  telegram: {
    enabled: false,
    botToken: '',
    chatId: '',
  },
  discord: {
    enabled: false,
    webhookUrl: '',
  },
};

export function mergeWebhookConfig(raw: unknown): WebhookConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_WEBHOOK_CONFIG,
      telegram: {...DEFAULT_WEBHOOK_CONFIG.telegram},
      discord: {...DEFAULT_WEBHOOK_CONFIG.discord},
    };
  }
  const obj = raw as Partial<WebhookConfig>;
  const tg = (obj.telegram && typeof obj.telegram === 'object' ? obj.telegram : {}) as Partial<
    WebhookConfig['telegram']
  >;
  const dc = (obj.discord && typeof obj.discord === 'object' ? obj.discord : {}) as Partial<
    WebhookConfig['discord']
  >;
  return {
    enabled: Boolean(obj.enabled),
    notifyOnSlotFound: obj.notifyOnSlotFound !== false,
    notifyOnConfirmed: obj.notifyOnConfirmed !== false,
    includeApplicantDetails: obj.includeApplicantDetails !== false,
    telegram: {
      enabled: Boolean(tg.enabled),
      botToken: typeof tg.botToken === 'string' ? tg.botToken : '',
      chatId: typeof tg.chatId === 'string' ? tg.chatId : '',
    },
    discord: {
      enabled: Boolean(dc.enabled),
      webhookUrl: typeof dc.webhookUrl === 'string' ? dc.webhookUrl : '',
    },
  };
}

export function isValidTelegramToken(token: string): boolean {
  return /^\d{6,12}:[A-Za-z0-9_-]{30,60}$/.test(token.trim());
}

export function isValidTelegramChatId(chatId: string): boolean {
  return /^-?\d{4,20}$|^@[A-Za-z0-9_]{5,32}$/.test(chatId.trim());
}

const DISCORD_WEBHOOK_HOSTS = new Set([
  'discord.com',
  'discordapp.com',
  'ptb.discord.com',
  'canary.discord.com',
]);

const DISCORD_WEBHOOK_PATH_RE = /^\/api(\/v\d+)?\/webhooks\/\d{15,22}\/[A-Za-z0-9_-]{30,120}$/;

export function isValidDiscordWebhookUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.protocol === 'https:' &&
      DISCORD_WEBHOOK_HOSTS.has(parsed.hostname.toLowerCase()) &&
      DISCORD_WEBHOOK_PATH_RE.test(parsed.pathname) &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

export interface WebhookChannelResult {
  channel: 'telegram' | 'discord';
  ok: boolean;
  error?: string;
}

export interface WebhookDispatchResponse {
  ok: boolean;
  results: WebhookChannelResult[];
  error?: string;
}

export function hasActiveWebhookChannel(config: WebhookConfig): boolean {
  const tgReady =
    config.telegram.enabled &&
    isValidTelegramToken(config.telegram.botToken) &&
    isValidTelegramChatId(config.telegram.chatId);
  const dcReady = config.discord.enabled && isValidDiscordWebhookUrl(config.discord.webhookUrl);
  return config.enabled && (tgReady || dcReady);
}

export async function dispatchWebhookNotification(
  config: WebhookConfig,
  payload: BookingNotificationPayload,
  targetChannel: 'all' | 'telegram' | 'discord' = 'all'
): Promise<WebhookDispatchResponse> {
  const body = {
    targetChannel,
    telegram:
      targetChannel === 'telegram' || (targetChannel === 'all' && config.telegram.enabled)
        ? {
            enabled: true,
            botToken: config.telegram.botToken.trim(),
            chatId: config.telegram.chatId.trim(),
          }
        : undefined,
    discord:
      targetChannel === 'discord' || (targetChannel === 'all' && config.discord.enabled)
        ? {
            enabled: true,
            webhookUrl: config.discord.webhookUrl.trim(),
          }
        : undefined,
    payload,
  };

  const response = await fetch('/api/webhooks/notify', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify(body),
  });

  const data = (await response.json().catch(() => null)) as WebhookDispatchResponse | null;
  if (!data) {
    return {
      ok: false,
      results: [],
      error: `HTTP ${response.status}`,
    };
  }
  return data;
}
