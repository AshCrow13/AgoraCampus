import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import type { QuorumLatestCheckIn, QuorumSnapshot } from '@agora/shared';
import type { Server, Socket } from 'socket.io';

import type { AuthenticatedUser, JwtPayload } from '../common/auth/types';
import { PrismaService } from '../prisma/prisma.service';

interface JoinAssemblyPayload {
  organizationId?: string;
  assemblyId?: string;
}

function getAllowedWsOrigins(): string[] {
  return (process.env.CORS_ORIGINS ?? 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

@WebSocketGateway({
  namespace: '/assemblies',
  cors: {
    origin: (
      origin: string | undefined,
      callback: (err: Error | null, allow?: boolean) => void,
    ) => {
      if (!origin || getAllowedWsOrigins().includes(origin)) {
        callback(null, true);
        return;
      }
      callback(new Error('Not allowed by CORS'), false);
    },
    credentials: true,
  },
})
export class AssembliesGateway implements OnGatewayInit {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(AssembliesGateway.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  afterInit(server: Server): void {
    server.use((client, next) => {
      void this.authenticateSocket(client)
        .then(() => next())
        .catch(() => next(new Error('Unauthorized')));
    });
  }

  private async authenticateSocket(client: Socket): Promise<void> {
    const token = this.extractToken(client);
    if (!token) {
      throw new Error('Missing token');
    }

    const payload = await this.jwtService.verifyAsync<JwtPayload>(token);
    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        isSuperAdmin: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      throw new Error('Inactive user');
    }

    (client.data as { user?: AuthenticatedUser }).user = {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      isSuperAdmin: user.isSuperAdmin,
    };
  }

  @SubscribeMessage('assembly:join')
  async handleJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinAssemblyPayload,
  ): Promise<{ ok: true; quorum: QuorumSnapshot } | { ok: false; error: string }> {
    const user = (client.data as { user?: AuthenticatedUser }).user;
    if (!user) {
      return { ok: false, error: 'Unauthorized' };
    }

    const organizationId = payload?.organizationId?.trim();
    const assemblyId = payload?.assemblyId?.trim();
    if (!organizationId || !assemblyId) {
      return { ok: false, error: 'organizationId and assemblyId are required' };
    }

    if (!user.isSuperAdmin) {
      const membership = await this.prisma.membership.findUnique({
        where: {
          organizationId_userId: {
            organizationId,
            userId: user.id,
          },
        },
        select: { isActive: true },
      });

      if (!membership || !membership.isActive) {
        return { ok: false, error: 'Forbidden' };
      }
    }

    const assembly = await this.prisma.assembly.findFirst({
      where: { id: assemblyId, organizationId },
    });

    if (!assembly) {
      return { ok: false, error: 'Assembly not found' };
    }

    const room = this.roomName(organizationId, assemblyId);
    await client.join(room);

    const quorum = await this.buildQuorumSnapshot(
      organizationId,
      assembly.id,
      assembly.status,
      assembly.quorumPercentage,
    );

    return { ok: true, quorum };
  }

  @SubscribeMessage('assembly:leave')
  async handleLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() payload: JoinAssemblyPayload,
  ): Promise<{ ok: true }> {
    const organizationId = payload?.organizationId?.trim();
    const assemblyId = payload?.assemblyId?.trim();
    if (organizationId && assemblyId) {
      await client.leave(this.roomName(organizationId, assemblyId));
    }
    return { ok: true };
  }

  emitQuorumUpdate(organizationId: string, assemblyId: string, quorum: QuorumSnapshot): void {
    if (!this.server) {
      return;
    }
    const room = this.roomName(organizationId, assemblyId);
    this.server.to(room).emit('quorum:updated', quorum);
    this.logger.debug(
      `Emitted quorum:updated to ${room} (${quorum.attendeesCount}/${quorum.eligibleVoters})`,
    );
  }

  async buildQuorumSnapshot(
    organizationId: string,
    assemblyId: string,
    status: QuorumSnapshot['status'],
    quorumPercentage: number,
    latestCheckIn: QuorumLatestCheckIn | null = null,
  ): Promise<QuorumSnapshot> {
    const [attendeesCount, eligibleVoters] = await Promise.all([
      this.prisma.assemblyAttendance.count({
        where: { organizationId, assemblyId },
      }),
      this.prisma.membership.count({
        where: { organizationId, isActive: true },
      }),
    ]);

    const quorumRequiredCount =
      eligibleVoters > 0 ? Math.max(1, Math.ceil((eligibleVoters * quorumPercentage) / 100)) : 0;
    const attendancePercentage =
      eligibleVoters > 0 ? Number(((attendeesCount / eligibleVoters) * 100).toFixed(2)) : 0;
    const quorumReached =
      eligibleVoters > 0 ? attendeesCount >= quorumRequiredCount : attendeesCount > 0;

    return {
      assemblyId,
      organizationId,
      status,
      attendeesCount,
      eligibleVoters,
      quorumRequiredCount,
      quorumPercentage,
      attendancePercentage,
      quorumReached,
      latestCheckIn,
    };
  }

  private roomName(organizationId: string, assemblyId: string): string {
    return `org:${organizationId}:assembly:${assemblyId}`;
  }

  private extractToken(client: Socket): string | null {
    const authToken = (client.handshake.auth as { token?: unknown } | undefined)?.token;
    if (typeof authToken === 'string' && authToken.trim().length > 0) {
      return authToken.replace(/^Bearer\s+/i, '').trim();
    }

    const headerAuth = client.handshake.headers.authorization;
    if (typeof headerAuth === 'string' && headerAuth.startsWith('Bearer ')) {
      return headerAuth.slice(7).trim();
    }

    return null;
  }
}
