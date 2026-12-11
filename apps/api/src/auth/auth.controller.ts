import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UseGuards,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiBearerAuth, ApiCookieAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthResponse, AuthUser, DemoAccountsResponse } from '@agora/shared';
import type { CookieOptions, Request, Response } from 'express';

import { CurrentUser, Public } from '../common/auth/decorators';
import { JwtAuthGuard } from '../common/auth/jwt-auth.guard';
import type { AuthenticatedUser } from '../common/auth/types';
import type { EnvConfig } from '../config/env.schema';
import { REFRESH_TOKEN_COOKIE_NAME } from './auth.constants';
import { AuthService, type RequestMeta } from './auth.service';
import { LoginDto, RegisterDto } from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService<EnvConfig, true>,
  ) {}

  @Public()
  @Post('register')
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Registrar estudiante en una organización CEE' })
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const bundle = await this.authService.register(dto, this.extractMeta(req));
    this.setRefreshCookie(res, bundle.refreshToken, bundle.refreshMaxAgeMs);
    return bundle.auth;
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @ApiOperation({ summary: 'Iniciar sesión con correo y contraseña' })
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const bundle = await this.authService.login(dto, this.extractMeta(req));
    this.setRefreshCookie(res, bundle.refreshToken, bundle.refreshMaxAgeMs);
    return bundle.auth;
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiCookieAuth(REFRESH_TOKEN_COOKIE_NAME)
  @ApiOperation({ summary: 'Rotar Refresh Token (cookie HttpOnly) y emitir nuevo Access JWT' })
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<AuthResponse> {
    const rawToken = this.readRefreshCookie(req);
    try {
      const bundle = await this.authService.refresh(rawToken, this.extractMeta(req));
      this.setRefreshCookie(res, bundle.refreshToken, bundle.refreshMaxAgeMs);
      return bundle.auth;
    } catch (error) {
      this.clearRefreshCookie(res);
      throw error;
    }
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revocar Refresh Token actual y limpiar cookie' })
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ success: true }> {
    const rawToken = this.readRefreshCookie(req);
    await this.authService.logout(rawToken);
    this.clearRefreshCookie(res);
    return { success: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil autenticado y membresías por organización' })
  getMe(@CurrentUser() user: AuthenticatedUser): Promise<AuthUser> {
    return this.authService.getMe(user.id);
  }

  @Public()
  @Get('demo-accounts')
  @ApiOperation({
    summary: 'Listar cuentas rápidas de demostración (solo entornos no productivos)',
  })
  getDemoAccounts(): DemoAccountsResponse {
    return this.authService.getDemoAccounts();
  }

  private extractMeta(req: Request): RequestMeta {
    const userAgent = req.headers['user-agent'];
    return {
      userAgent: typeof userAgent === 'string' ? userAgent : undefined,
      ipAddress: req.ip,
    };
  }

  private readRefreshCookie(req: Request): string | undefined {
    const cookies = req.cookies as Record<string, unknown> | undefined;
    const token = cookies?.[REFRESH_TOKEN_COOKIE_NAME];
    return typeof token === 'string' ? token : undefined;
  }

  private getCookieBaseOptions(): CookieOptions {
    const apiPrefix = this.configService.get('API_PREFIX', { infer: true }).replace(/^\/+/, '');
    const domain = this.configService.get('COOKIE_DOMAIN', { infer: true });
    const secure = this.configService.get('COOKIE_SECURE', { infer: true });
    const sameSite = this.configService.get('COOKIE_SAME_SITE', { infer: true });

    const options: CookieOptions = {
      httpOnly: true,
      sameSite,
      secure,
      path: `/${apiPrefix}/auth`,
    };

    if (domain) {
      options.domain = domain;
    }

    return options;
  }

  private setRefreshCookie(res: Response, token: string, maxAgeMs: number): void {
    res.cookie(REFRESH_TOKEN_COOKIE_NAME, token, {
      ...this.getCookieBaseOptions(),
      maxAge: maxAgeMs,
    });
  }

  private clearRefreshCookie(res: Response): void {
    res.clearCookie(REFRESH_TOKEN_COOKIE_NAME, this.getCookieBaseOptions());
  }
}
