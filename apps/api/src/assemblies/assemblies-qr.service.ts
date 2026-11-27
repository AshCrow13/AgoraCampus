import { createHmac, timingSafeEqual } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import type { AssemblyQrToken } from '@agora/shared';

export type QrVerificationResult =
  | { valid: true; slot: number }
  | { valid: false; reason: 'FORMAT' | 'ASSEMBLY_MISMATCH' | 'EXPIRED' | 'SIGNATURE' };

@Injectable()
export class AssembliesQrService {
  getCurrentSlot(rotationSeconds: number, nowMs = Date.now()): number {
    return Math.floor(nowMs / (rotationSeconds * 1000));
  }

  signSlot(organizationId: string, assemblyId: string, qrSecret: string, slot: number): string {
    return createHmac('sha256', qrSecret)
      .update(`${organizationId}:${assemblyId}:${slot}`)
      .digest('base64url')
      .slice(0, 32);
  }

  issueToken(params: {
    organizationId: string;
    assemblyId: string;
    qrSecret: string;
    rotationSeconds: number;
    nowMs?: number;
  }): AssemblyQrToken {
    const nowMs = params.nowMs ?? Date.now();
    const slot = this.getCurrentSlot(params.rotationSeconds, nowMs);
    const sig = this.signSlot(params.organizationId, params.assemblyId, params.qrSecret, slot);
    const slotStartMs = slot * params.rotationSeconds * 1000;
    const slotEndMs = (slot + 1) * params.rotationSeconds * 1000;

    return {
      assemblyId: params.assemblyId,
      token: `v1.${params.assemblyId}.${slot}.${sig}`,
      slot,
      issuedAt: new Date(slotStartMs).toISOString(),
      expiresAt: new Date(slotEndMs).toISOString(),
      rotationSeconds: params.rotationSeconds,
    };
  }

  extractRawToken(rawInput: string): string {
    const trimmed = rawInput.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      try {
        const url = new URL(trimmed);
        const paramToken = url.searchParams.get('token');
        if (paramToken) {
          return paramToken.trim();
        }
      } catch {
        return trimmed;
      }
    }
    return trimmed;
  }

  verifyToken(params: {
    rawInput: string;
    organizationId: string;
    assemblyId: string;
    qrSecret: string;
    rotationSeconds: number;
    nowMs?: number;
  }): QrVerificationResult {
    const rawToken = this.extractRawToken(params.rawInput);
    const parts = rawToken.split('.');
    if (parts.length !== 4 || parts[0] !== 'v1') {
      return { valid: false, reason: 'FORMAT' };
    }

    const [, tokenAssemblyId, rawSlot, sig] = parts;
    if (!tokenAssemblyId || !rawSlot || !sig) {
      return { valid: false, reason: 'FORMAT' };
    }

    if (tokenAssemblyId !== params.assemblyId) {
      return { valid: false, reason: 'ASSEMBLY_MISMATCH' };
    }

    const slot = Number(rawSlot);
    if (!Number.isInteger(slot) || slot < 0) {
      return { valid: false, reason: 'FORMAT' };
    }

    const currentSlot = this.getCurrentSlot(params.rotationSeconds, params.nowMs ?? Date.now());
    if (slot < currentSlot - 1 || slot > currentSlot) {
      return { valid: false, reason: 'EXPIRED' };
    }

    const expectedSig = this.signSlot(
      params.organizationId,
      params.assemblyId,
      params.qrSecret,
      slot,
    );

    const actualBuf = Buffer.from(sig, 'utf8');
    const expectedBuf = Buffer.from(expectedSig, 'utf8');
    if (actualBuf.length !== expectedBuf.length || !timingSafeEqual(actualBuf, expectedBuf)) {
      return { valid: false, reason: 'SIGNATURE' };
    }

    return { valid: true, slot };
  }
}
