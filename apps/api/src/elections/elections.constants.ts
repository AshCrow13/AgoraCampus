export const ELECTIONS_QUEUE = 'elections';
export const CLOSE_ELECTION_JOB = 'close-election';

export interface CloseElectionJobData {
  organizationId: string;
  electionId: string;
}
