import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { AppController } from './app.controller';
import { PrismaModule } from './prisma/prisma.module';
import { CryptoModule } from './crypto/crypto.module';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { EmployeesModule } from './employees/employees.module';
import { CompetenciesModule } from './competencies/competencies.module';
import { PositionsModule } from './positions/positions.module';
import { DirectionsModule } from './directions/directions.module';
import { MeetingsModule } from './meetings/meetings.module';
import { TaskProfilesModule } from './task-profiles/task-profiles.module';
import { TasksModule } from './tasks/tasks.module';
import { TelegramModule } from './telegram/telegram.module';
import { CalendarModule } from './calendar/calendar.module';
import { PlaudModule } from './plaud/plaud.module';
import { ZoomModule } from './zoom/zoom.module';
import { VoiceModule } from './voice/voice.module';
import { AssistantModule } from './assistant/assistant.module';
import { LiveModule } from './live/live.module';
import { MailModule } from './mail/mail.module';
import { FilesModule } from './files/files.module';
import { ReceptionModule } from './reception/reception.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { BadgesModule } from './badges/badges.module';
import { TripsModule } from './trips/trips.module';
import { AiUsageModule } from './ai-usage/ai-usage.module';
import { MemoryModule } from './memory/memory.module';
import { SkillsModule } from './skills/skills.module';
import { RoutinesModule } from './routines/routines.module';
import { RecommendationsModule } from './recommendations/recommendations.module';
import { LegalModule } from './legal/legal.module';
import { McpModule } from './mcp/mcp.module';
import { RealtimeModule } from './realtime/realtime.module';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    ScheduleModule.forRoot(),
    PrismaModule,
    AiUsageModule,
    MemoryModule,
    SkillsModule,
    RoutinesModule,
    RecommendationsModule,
    RealtimeModule,
    CryptoModule,
    AuditModule,
    AuthModule,
    EmployeesModule,
    CompetenciesModule,
    PositionsModule,
    DirectionsModule,
    MeetingsModule,
    TaskProfilesModule,
    TasksModule,
    TelegramModule,
    CalendarModule,
    PlaudModule,
    ZoomModule,
    VoiceModule,
    AssistantModule,
    LiveModule,
    MailModule,
    FilesModule,
    ReceptionModule,
    DashboardModule,
    BadgesModule,
    TripsModule,
    LegalModule,
    McpModule,
  ],
  controllers: [AppController],
})
export class AppModule {}
