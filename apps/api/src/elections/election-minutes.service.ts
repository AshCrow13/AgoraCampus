import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import type { ElectionTally } from '@agora/shared';
import PDFDocument from 'pdfkit';

export interface ElectionMinutesPayload {
  organizationName: string;
  organizationSlug: string;
  electionId: string;
  title: string;
  description: string | null;
  startsAt: Date;
  endsAt: Date;
  closedAt: Date;
  trigger: 'MANUAL' | 'AUTO_JOB';
  tally: ElectionTally;
}

export interface GeneratedMinutesPdf {
  buffer: Buffer;
  sha256: string;
}

@Injectable()
export class ElectionMinutesService {
  async generateMinutesPdf(payload: ElectionMinutesPayload): Promise<GeneratedMinutesPdf> {
    const buffer = await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({ size: 'A4', margin: 50 });
      const chunks: Buffer[] = [];

      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      doc.fontSize(18).font('Helvetica-Bold').text('AGORA CAMPUS — ACTA OFICIAL DE ESCRUTINIO');
      doc.moveDown(0.3);
      doc
        .fontSize(11)
        .font('Helvetica')
        .fillColor('#475569')
        .text(`${payload.organizationName} (${payload.organizationSlug})`);

      doc.moveDown(1);
      doc.fillColor('#0f172a').fontSize(14).font('Helvetica-Bold').text(payload.title);
      if (payload.description) {
        doc.moveDown(0.25);
        doc.fontSize(10).font('Helvetica').fillColor('#334155').text(payload.description);
      }

      doc.moveDown(1);
      doc.fontSize(10).font('Helvetica').fillColor('#0f172a');
      doc.text(`ID de Elección: ${payload.electionId}`);
      doc.text(`Inicio programado: ${payload.startsAt.toISOString()}`);
      doc.text(`Cierre programado: ${payload.endsAt.toISOString()}`);
      doc.text(`Cierre efectivo: ${payload.closedAt.toISOString()}`);
      doc.text(
        `Modalidad de cierre: ${payload.trigger === 'AUTO_JOB' ? 'Automático (BullMQ Delayed Job)' : 'Manual (ORG_ADMIN)'}`,
      );

      doc.moveDown(1);
      doc.fontSize(12).font('Helvetica-Bold').text('Cuadratura y Participación');
      doc.moveDown(0.4);
      doc.fontSize(10).font('Helvetica');
      doc.text(`Padrón habilitado (miembros activos): ${payload.tally.eligibleVoters}`);
      doc.text(`Comprobantes emitidos (VotingReceipt): ${payload.tally.totalReceipts}`);
      doc.text(`Votos escrutados en urna (Ballot): ${payload.tally.totalBallots}`);
      doc.text(
        `Participación: ${payload.tally.turnoutPercentage.toFixed(2)}% | Integridad (Receipts == Ballots): ${payload.tally.integrityVerified ? 'VERIFICADA' : 'DISCREPANCIA'}`,
      );

      doc.moveDown(1);
      doc.fontSize(12).font('Helvetica-Bold').text('Resultados por Opción');
      doc.moveDown(0.5);

      for (const option of payload.tally.options) {
        doc
          .fontSize(10)
          .font('Helvetica-Bold')
          .text(`• ${option.label}: ${option.votes} votos (${option.percentage.toFixed(2)}%)`);
      }

      doc.moveDown(1.5);
      doc
        .fontSize(9)
        .font('Helvetica')
        .fillColor('#475569')
        .text(
          'Nota de secreto del voto: En Agora Campus los registros de participación (VotingReceipt) y los votos emitidos (Ballot) se almacenan en tablas separadas dentro de una transacción atómica sin enlaces de identidad ni correlación temporal en Ballot.',
        );

      doc.end();
    });

    const sha256 = createHash('sha256').update(buffer).digest('hex');
    return { buffer, sha256 };
  }
}
