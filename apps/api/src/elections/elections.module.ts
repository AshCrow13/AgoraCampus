import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { ElectionCloseProcessor } from './election-close.processor';
import { ElectionMinutesService } from './election-minutes.service';
import { ELECTIONS_QUEUE } from './elections.constants';
import { ElectionsController } from './elections.controller';
import { ElectionsService } from './elections.service';

@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue({
      name: ELECTIONS_QUEUE,
    }),
  ],
  controllers: [ElectionsController],
  providers: [ElectionsService, ElectionMinutesService, ElectionCloseProcessor],
  exports: [ElectionsService],
})
export class ElectionsModule {}
