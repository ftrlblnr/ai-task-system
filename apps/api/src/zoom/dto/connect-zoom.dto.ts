import { IsString, MaxLength, MinLength } from 'class-validator';

// Данные приложения Server-to-Server OAuth из Zoom App Marketplace
// (вкладка App Credentials).
export class ConnectZoomDto {
  @IsString()
  @MinLength(5)
  @MaxLength(100)
  accountId!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(100)
  clientId!: string;

  @IsString()
  @MinLength(5)
  @MaxLength(200)
  clientSecret!: string;
}
