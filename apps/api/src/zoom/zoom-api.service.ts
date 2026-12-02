import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SecretBoxService } from '../crypto/secret-box.service';
import { encodeMeetingUuid, zoomTime, type ZoomMeetingSummary } from './zoom-summary';

// Клиент Zoom REST API (владелец 30.11.2026). Доступ — приложение
// Server-to-Server OAuth в аккаунте Zoom владельца: Account ID, Client ID и
// Client Secret вводятся один раз на странице «Встречи». Токен живёт час,
// refresh-токена у этого типа приложений нет — просто запрашиваем новый
// (developers.zoom.us/docs/internal-apps/s2s-oauth).
const TOKEN_URL = 'https://zoom.us/oauth/token';
const API_URL = 'https://api.zoom.us/v2';
const TOKEN_MARGIN_MS = 60_000;
// Расшифровка часовой встречи — сотни КБ; больше 5 МБ не ждём и не тянем.
const MAX_TRANSCRIPT_BYTES = 5 * 1024 * 1024;

export interface ZoomCredentials {
  accountId: string;
  clientId: string;
  clientSecret: string;
}

// Ошибка Zoom с кодом и текстом — Zoom отвечает {code, message}, текст
// безопасно показывать владельцу (например, каких прав не хватает).
export class ZoomApiError extends Error {
  constructor(
    readonly status: number,
    readonly zoomCode: number | null,
    message: string,
  ) {
    super(message);
    this.name = 'ZoomApiError';
  }
}

export interface ZoomSummaryListItem {
  meeting_uuid: string;
  meeting_id?: number | string;
  meeting_topic?: string;
  meeting_start_time?: string;
  meeting_end_time?: string;
  summary_last_modified_time?: string;
}

interface ZoomSummaryListPage {
  summaries?: ZoomSummaryListItem[];
  next_page_token?: string;
}

export interface ZoomRecordingFile {
  file_type?: string;
  file_extension?: string;
  recording_type?: string;
  status?: string;
  download_url?: string;
}

async function zoomError(res: Response): Promise<ZoomApiError> {
  const body = await res.text();
  try {
    const json = JSON.parse(body) as { code?: number; message?: string; reason?: string; error?: string };
    return new ZoomApiError(res.status, json.code ?? null, json.message ?? json.reason ?? json.error ?? body.slice(0, 300));
  } catch {
    return new ZoomApiError(res.status, null, body.slice(0, 300) || res.statusText);
  }
}

@Injectable()
export class ZoomApiService {
  // Токены в памяти процесса: живут час, хранить их в БД незачем.
  private readonly tokens = new Map<string, { token: string; expiresAt: number }>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly secretBox: SecretBoxService,
  ) {}

  async requestToken(creds: ZoomCredentials): Promise<{ token: string; expiresAt: number }> {
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${creds.clientId}:${creds.clientSecret}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ grant_type: 'account_credentials', account_id: creds.accountId }),
    });
    if (!res.ok) throw await zoomError(res);
    const json = (await res.json()) as { access_token: string; expires_in?: number };
    return { token: json.access_token, expiresAt: Date.now() + (json.expires_in ?? 3600) * 1000 };
  }

  forgetToken(employeeId: string): void {
    this.tokens.delete(employeeId);
  }

  private async credentials(employeeId: string): Promise<ZoomCredentials> {
    const c = await this.prisma.zoomConnection.findUnique({ where: { employeeId } });
    if (!c) throw new ZoomApiError(401, null, 'Zoom не подключён');
    return { accountId: c.accountId, clientId: c.clientId, clientSecret: this.secretBox.decrypt(c.clientSecretEncrypted) };
  }

  private async token(employeeId: string): Promise<string> {
    const cached = this.tokens.get(employeeId);
    if (cached && cached.expiresAt - Date.now() > TOKEN_MARGIN_MS) return cached.token;
    const fresh = await this.requestToken(await this.credentials(employeeId));
    this.tokens.set(employeeId, fresh);
    return fresh.token;
  }

  private async get<T>(employeeId: string, path: string, token?: string): Promise<T> {
    const res = await fetch(`${API_URL}${path}`, {
      headers: { Authorization: `Bearer ${token ?? (await this.token(employeeId))}`, Accept: 'application/json' },
    });
    if (!res.ok) throw await zoomError(res);
    return (await res.json()) as T;
  }

  // Саммари аккаунта за период (нужно право meeting:read:list_summaries:admin).
  // token — для проверки ещё не сохранённого подключения.
  async listSummaries(employeeId: string, from: Date, to: Date, token?: string): Promise<ZoomSummaryListItem[]> {
    const items: ZoomSummaryListItem[] = [];
    let pageToken = '';
    for (let page = 0; page < 20; page++) {
      const q = new URLSearchParams({ from: zoomTime(from), to: zoomTime(to), page_size: '100' });
      if (pageToken) q.set('next_page_token', pageToken);
      const res = await this.get<ZoomSummaryListPage>(employeeId, `/meetings/meeting_summaries?${q.toString()}`, token);
      items.push(...(res.summaries ?? []).filter((s) => !!s.meeting_uuid));
      pageToken = res.next_page_token ?? '';
      if (!pageToken) break;
    }
    return items;
  }

  async getSummary(employeeId: string, meetingUuid: string): Promise<ZoomMeetingSummary> {
    return this.get<ZoomMeetingSummary>(employeeId, `/meetings/${encodeMeetingUuid(meetingUuid)}/meeting_summary`);
  }

  // Файлы облачной записи встречи; null — записи нет (встречу не
  // записывали в облако или она удалена).
  async getRecordingFiles(employeeId: string, meetingUuid: string): Promise<ZoomRecordingFile[] | null> {
    try {
      const res = await this.get<{ recording_files?: ZoomRecordingFile[] }>(employeeId, `/meetings/${encodeMeetingUuid(meetingUuid)}/recordings`);
      return res.recording_files ?? [];
    } catch (err) {
      if (err instanceof ZoomApiError && err.status === 404) return null;
      throw err;
    }
  }

  async downloadText(employeeId: string, url: string): Promise<string> {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${await this.token(employeeId)}` } });
    if (!res.ok) throw await zoomError(res);
    const length = Number(res.headers.get('content-length') ?? 0);
    if (length > MAX_TRANSCRIPT_BYTES) throw new ZoomApiError(413, null, 'Расшифровка слишком большая');
    return res.text();
  }
}
