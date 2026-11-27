import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { AssembliesController } from './assemblies.controller';
import { AssembliesGateway } from './assemblies.gateway';
import { AssembliesService } from './assemblies.service';
import { AssembliesQrService } from './assemblies-qr.service';

@Module({
  imports: [AuthModule],
  controllers: [AssembliesController],
  providers: [AssembliesService, AssembliesQrService, AssembliesGateway],
  exports: [AssembliesService],
})
export class AssembliesModule {}
