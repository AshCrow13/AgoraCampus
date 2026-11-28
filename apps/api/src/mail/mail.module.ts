import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module';
import { MAIL_QUEUE } from './mail.constants';
import { MailController } from './mail.controller';
import { MailBroadcastProcessor } from './mail.processor';
import { MailService } from './mail.service';

@Module({
  imports: [
    AuthModule,
    BullModule.registerQueue({
      name: MAIL_QUEUE,
    }),
  ],
  controllers: [MailController],
  providers: [MailService, MailBroadcastProcessor],
  exports: [MailService],
})
export class MailModule {}
