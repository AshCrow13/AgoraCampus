import { createHash } from 'node:crypto';

import { ElectionMinutesService } from './election-minutes.service';

describe('ElectionMinutesService', () => {
  it('generates a valid PDF buffer and matching SHA-256 digest', async () => {
    const service = new ElectionMinutesService();
    const result = await service.generateMinutesPdf({
      organizationName: 'CEE Ingeniería Informática — UACh',
      organizationSlug: 'cee-inf-uach',
      electionId: 'el-test-1',
      title: 'Consulta Presupuestaria',
      description: 'Definición de presupuesto anual',
      startsAt: new Date('2026-11-27T20:00:00.000Z'),
      endsAt: new Date('2026-11-27T22:00:00.000Z'),
      closedAt: new Date('2026-11-27T22:00:01.000Z'),
      trigger: 'AUTO_JOB',
      tally: {
        totalReceipts: 10,
        totalBallots: 10,
        integrityVerified: true,
        eligibleVoters: 20,
        turnoutPercentage: 50,
        options: [
          { optionId: 'o1', label: 'Opción A', votes: 7, percentage: 70 },
          { optionId: 'o2', label: 'Opción B', votes: 3, percentage: 30 },
        ],
      },
    });

    expect(result.buffer.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    const recomputed = createHash('sha256').update(result.buffer).digest('hex');
    expect(result.sha256).toBe(recomputed);
  });
});
