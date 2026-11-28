export const MAIL_QUEUE = 'mail';
export const SEND_BROADCAST_JOB = 'send-broadcast';

export interface SendBroadcastJobData {
  organizationId: string;
  broadcastId: string;
}
