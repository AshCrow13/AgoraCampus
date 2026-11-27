import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import type { Job } from 'bullmq';

import {
  CLOSE_ELECTION_JOB,
  type CloseElectionJobData,
  ELECTIONS_QUEUE,
} from './elections.constants';
import { ElectionsService } from './elections.service';

@Processor(ELECTIONS_QUEUE)
export class ElectionCloseProcessor extends WorkerHost {
  private readonly logger = new Logger(ElectionCloseProcessor.name);

  constructor(private readonly electionsService: ElectionsService) {
    super();
  }

  async process(job: Job<CloseElectionJobData>): Promise<void> {
    if (job.name !== CLOSE_ELECTION_JOB) {
      return;
    }

    const { organizationId, electionId } = job.data;
    this.logger.log(`Auto-closing election ${electionId} for organization ${organizationId}`);
    await this.electionsService.closeElection(organizationId, electionId, 'AUTO_JOB');
  }
}
