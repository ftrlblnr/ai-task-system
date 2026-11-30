import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Post, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { RolesGuard } from '../auth/roles.guard';
import { Roles } from '../auth/roles.decorator';
import { MANAGER_ROLES } from '../auth/roles';
import { CurrentUser } from '../auth/current-user.decorator';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { ConnectZoomDto } from './dto/connect-zoom.dto';
import { ZoomConnectionService } from './zoom-connection.service';
import { ZoomSyncService } from './zoom-sync.service';

// Встречи из Zoom (владелец 30.11.2026) — личная интеграция руководителя,
// как Plaud: доступ только MANAGER_ROLES.
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(...MANAGER_ROLES)
@Controller('zoom')
export class ZoomController {
  constructor(
    private readonly connection: ZoomConnectionService,
    private readonly sync: ZoomSyncService,
  ) {}

  @Get('status')
  status(@CurrentUser() user: AuthenticatedUser) {
    return this.connection.status(user.id);
  }

  @Post('connect')
  async connect(@Body() dto: ConnectZoomDto, @CurrentUser() user: AuthenticatedUser) {
    await this.connection.connect(user.id, dto);
    // Сразу подтягиваем встречи за неделю, чтобы не ждать крона.
    const result = await this.sync.pullChanges(user.id).catch(() => ({ imported: 0, updated: 0 }));
    return { ok: true, ...result };
  }

  @Delete('disconnect')
  @HttpCode(HttpStatus.NO_CONTENT)
  disconnect(@CurrentUser() user: AuthenticatedUser) {
    return this.connection.disconnect(user.id);
  }

  @Post('sync')
  async syncNow(@CurrentUser() user: AuthenticatedUser) {
    return { ok: true, ...(await this.sync.pullChanges(user.id)) };
  }
}
