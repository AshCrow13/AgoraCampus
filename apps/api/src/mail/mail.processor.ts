import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import { MAIL_QUEUE, SEND_BROADCAST_JOB, type SendBroadcastJobData } from './mail.constants';
import { MailService } from './mail.service';

@Processor(MAIL_QUEUE)
export class MailBroadcastProcessor extends WorkerHost {
  private readonly logger = new Logger(MailBroadcastProcessor.name);

  constructor(private readonly mailService: MailService) {
    super();
  }

  async process(job: Job<SendBroadcastJobData>): Promise<void> {
    if (job.name !== SEND_BROADCAST_JOB) {
      return;
    }

    const maxAttempts = job.opts.attempts ?? 1;
    const isFinalAttempt = job.attemptsMade + 1 >= maxAttempts;

    this.logger.log(`Processing mail broadcast ${job.data.broadcastId}`);
    await this.mailService.processBroadcast(job.data.broadcastId, { isFinalAttempt });
  }
}
