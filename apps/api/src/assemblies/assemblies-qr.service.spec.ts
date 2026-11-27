import { AssembliesQrService } from './assemblies-qr.service';

describe('AssembliesQrService', () => {
  const qrService = new AssembliesQrService();
  const orgId = 'org-inf';
  const assemblyId = 'asm-1';
  const secret = '0123456789abcdef0123456789abcdef';
  const rotationSeconds = 30;

  it('issues and verifies a token for the current slot', () => {
    const nowMs = 1_700_000_010_000;
    const issued = qrService.issueToken({
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs,
    });

    const verified = qrService.verifyToken({
      rawInput: issued.token,
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs,
    });

    expect(verified).toEqual({ valid: true, slot: issued.slot });
  });

  it('accepts the immediately previous slot (grace window of 1 slot)', () => {
    const t0 = 1_700_000_010_000;
    const issued = qrService.issueToken({
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs: t0,
    });

    const verified = qrService.verifyToken({
      rawInput: issued.token,
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs: t0 + rotationSeconds * 1000,
    });

    expect(verified).toEqual({ valid: true, slot: issued.slot });
  });

  it('rejects tokens older than 1 slot', () => {
    const t0 = 1_700_000_010_000;
    const issued = qrService.issueToken({
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs: t0,
    });

    const verified = qrService.verifyToken({
      rawInput: issued.token,
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs: t0 + rotationSeconds * 2 * 1000,
    });

    expect(verified).toEqual({ valid: false, reason: 'EXPIRED' });
  });

  it('rejects tampered signatures and cross-assembly tokens', () => {
    const nowMs = 1_700_000_010_000;
    const issued = qrService.issueToken({
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs,
    });

    const tampered = `${issued.token.slice(0, -4)}XXXX`;
    expect(
      qrService.verifyToken({
        rawInput: tampered,
        organizationId: orgId,
        assemblyId,
        qrSecret: secret,
        rotationSeconds,
        nowMs,
      }),
    ).toEqual({ valid: false, reason: 'SIGNATURE' });

    expect(
      qrService.verifyToken({
        rawInput: issued.token,
        organizationId: orgId,
        assemblyId: 'other-assembly',
        qrSecret: secret,
        rotationSeconds,
        nowMs,
      }),
    ).toEqual({ valid: false, reason: 'ASSEMBLY_MISMATCH' });
  });

  it('extracts token from check-in URL query parameter', () => {
    const nowMs = 1_700_000_010_000;
    const issued = qrService.issueToken({
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs,
    });

    const verified = qrService.verifyToken({
      rawInput: `http://localhost:5173/app/assemblies/${assemblyId}?token=${encodeURIComponent(issued.token)}`,
      organizationId: orgId,
      assemblyId,
      qrSecret: secret,
      rotationSeconds,
      nowMs,
    });

    expect(verified).toEqual({ valid: true, slot: issued.slot });
  });
});
