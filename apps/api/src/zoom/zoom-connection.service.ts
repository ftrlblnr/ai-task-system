import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { SecretBoxService } from '../crypto/secret-box.service';
import { ZoomApiError, ZoomApiService, type ZoomCredentials } from './zoom-api.service';

// Подключение Zoom (владелец 30.11.2026): данные приложения Server-to-Server
// OAuth проверяются до сохранения — запрос токена и пробный список саммари.
// Client Secret хранится только зашифрованным (SecretBoxService).
@Injectable()
export class ZoomConnectionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly secretBox: SecretBoxService,
    private readonly api: ZoomApiService,
  ) {}

  async connect(employeeId: string, input: ZoomCredentials): Promise<void> {
    const creds = { accountId: input.accountId.trim(), clientId: input.clientId.trim(), clientSecret: input.clientSecret.trim() };
    let token: string;
    try {
      token = (await this.api.requestToken(creds)).token;
    } catch (err) {
      throw new BadRequestException(
        `ZOOM_BAD_CREDENTIALS: Zoom не принял Account ID, Client ID или Client Secret${err instanceof ZoomApiError ? ` (${err.message})` : ''}. Проверьте, что приложение типа Server-to-Server OAuth активировано.`,
      );
    }
    try {
      const now = new Date();
      await this.api.listSummaries(employeeId, new Date(now.getTime() - 24 * 60 * 60 * 1000), now, token);
    } catch (err) {
      const reason = err instanceof ZoomApiError ? err.message : 'нет ответа';
      throw new BadRequestException(
        `ZOOM_NO_ACCESS: приложение подключилось, но не может прочитать саммари встреч (${reason}). Добавьте в приложении права на саммари встреч и облачные записи и нажмите «Подключить» ещё раз.`,
      );
    }

    const data = { accountId: creds.accountId, clientId: creds.clientId, clientSecretEncrypted: this.secretBox.encrypt(creds.clientSecret), lastError: null };
    await this.prisma.zoomConnection.upsert({
      where: { employeeId },
      create: { employeeId, ...data },
      update: { ...data, connectedAt: new Date() },
    });
    this.api.forgetToken(employeeId);
  }

  async disconnect(employeeId: string): Promise<void> {
    await this.prisma.zoomConnection.deleteMany({ where: { employeeId } });
    this.api.forgetToken(employeeId);
  }

  async status(employeeId: string) {
    const c = await this.prisma.zoomConnection.findUnique({
      where: { employeeId },
      select: { connectedAt: true, lastSyncAt: true, lastError: true, accountId: true },
    });
    if (!c) return { connected: false };
    // Предупреждение о расшифровках: последняя ошибка по встречам за неделю.
    const transcriptIssue = await this.prisma.zoomSyncItem.findFirst({
      where: { employeeId, errorMessage: { not: null } },
      orderBy: { updatedAt: 'desc' },
      select: { errorMessage: true },
    });
    return { connected: true, ...c, lastItemError: transcriptIssue?.errorMessage ?? null };
  }
}
