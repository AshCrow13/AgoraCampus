import { randomBytes } from 'node:crypto';

import {
  ActivityStatus,
  AssemblyStatus,
  ElectionStatus,
  FeedbackCategory,
  FeedbackStatus,
  IdentifierType,
  OrgRole,
  PrismaClient,
} from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

const DEMO_PASSWORD = 'AgoraDemo2026!';

async function seed(): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const ceeInf = await prisma.organization.upsert({
    where: { slug: 'cee-inf-uach' },
    update: {
      name: 'CEE Ingeniería Informática — UACh',
      shortName: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl', 'uach.cl'],
      identifierType: IdentifierType.RUT,
      identifierLabel: 'RUT',
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f766e',
      isActive: true,
    },
    create: {
      slug: 'cee-inf-uach',
      name: 'CEE Ingeniería Informática — UACh',
      shortName: 'CEE Informática',
      allowedDomains: ['alumnos.uach.cl', 'uach.cl'],
      identifierType: IdentifierType.RUT,
      identifierLabel: 'RUT',
      primaryColor: '#1e3a8a',
      secondaryColor: '#0f766e',
      isActive: true,
    },
  });

  const ceeMed = await prisma.organization.upsert({
    where: { slug: 'cee-med-usur' },
    update: {
      name: 'Centro de Estudiantes de Medicina — USur',
      shortName: 'CEE Medicina',
      allowedDomains: ['med.usur.edu', 'usur.edu'],
      identifierType: IdentifierType.MATRICULA,
      identifierLabel: 'N° Matrícula',
      primaryColor: '#991b1b',
      secondaryColor: '#0369a1',
      isActive: true,
    },
    create: {
      slug: 'cee-med-usur',
      name: 'Centro de Estudiantes de Medicina — USur',
      shortName: 'CEE Medicina',
      allowedDomains: ['med.usur.edu', 'usur.edu'],
      identifierType: IdentifierType.MATRICULA,
      identifierLabel: 'N° Matrícula',
      primaryColor: '#991b1b',
      secondaryColor: '#0369a1',
      isActive: true,
    },
  });

  const infCareers = [
    { code: 'ICI', name: 'Ingeniería Civil en Informática' },
    { code: 'INFO', name: 'Ingeniería en Informática' },
    { code: 'DATA', name: 'Licenciatura en Ciencia de Datos' },
  ];

  const medCareers = [
    { code: 'MED', name: 'Medicina' },
    { code: 'ENF', name: 'Enfermería' },
    { code: 'KINE', name: 'Kinesiología' },
  ];

  const careerMap = new Map<string, string>();

  for (const c of infCareers) {
    const career = await prisma.career.upsert({
      where: { organizationId_code: { organizationId: ceeInf.id, code: c.code } },
      update: { name: c.name, isActive: true },
      create: { organizationId: ceeInf.id, code: c.code, name: c.name, isActive: true },
    });
    careerMap.set(`cee-inf-uach:${c.code}`, career.id);
  }

  for (const c of medCareers) {
    const career = await prisma.career.upsert({
      where: { organizationId_code: { organizationId: ceeMed.id, code: c.code } },
      update: { name: c.name, isActive: true },
      create: { organizationId: ceeMed.id, code: c.code, name: c.name, isActive: true },
    });
    careerMap.set(`cee-med-usur:${c.code}`, career.id);
  }

  await prisma.user.upsert({
    where: { email: 'superadmin@agoracampus.dev' },
    update: {
      passwordHash,
      firstName: 'Camila',
      lastName: 'Paredes',
      isSuperAdmin: true,
      isActive: true,
    },
    create: {
      email: 'superadmin@agoracampus.dev',
      passwordHash,
      firstName: 'Camila',
      lastName: 'Paredes',
      isSuperAdmin: true,
      isActive: true,
    },
  });

  const orgUsers: Array<{
    email: string;
    firstName: string;
    lastName: string;
    organizationId: string;
    careerKey: string;
    role: OrgRole;
    studentIdentifier: string;
  }> = [
    {
      email: 'presidencia@alumnos.uach.cl',
      firstName: 'Matías',
      lastName: 'Rojas',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:ICI',
      role: OrgRole.ORG_ADMIN,
      studentIdentifier: '19.842.115-4',
    },
    {
      email: 'vocalia@alumnos.uach.cl',
      firstName: 'Valentina',
      lastName: 'Soto',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:INFO',
      role: OrgRole.VOCALIA,
      studentIdentifier: '20.114.920-7',
    },
    {
      email: 'estudiante@alumnos.uach.cl',
      firstName: 'Diego',
      lastName: 'Muñoz',
      organizationId: ceeInf.id,
      careerKey: 'cee-inf-uach:ICI',
      role: OrgRole.STUDENT,
      studentIdentifier: '21.309.442-K',
    },
    {
      email: 'directiva@med.usur.edu',
      firstName: 'Sofía',
      lastName: 'Herrera',
      organizationId: ceeMed.id,
      careerKey: 'cee-med-usur:MED',
      role: OrgRole.ORG_ADMIN,
      studentIdentifier: 'MED-2024-0018',
    },
    {
      email: 'alumno@med.usur.edu',
      firstName: 'Tomás',
      lastName: 'Fuentes',
      organizationId: ceeMed.id,
      careerKey: 'cee-med-usur:ENF',
      role: OrgRole.STUDENT,
      studentIdentifier: 'ENF-2025-0104',
    },
  ];

  const userIdByEmail = new Map<string, string>();

  for (const item of orgUsers) {
    const user = await prisma.user.upsert({
      where: { email: item.email },
      update: {
        passwordHash,
        firstName: item.firstName,
        lastName: item.lastName,
        isSuperAdmin: false,
        isActive: true,
      },
      create: {
        email: item.email,
        passwordHash,
        firstName: item.firstName,
        lastName: item.lastName,
        isSuperAdmin: false,
        isActive: true,
      },
    });
    userIdByEmail.set(item.email, user.id);

    await prisma.membership.upsert({
      where: {
        organizationId_userId: {
          organizationId: item.organizationId,
          userId: user.id,
        },
      },
      update: {
        careerId: careerMap.get(item.careerKey) ?? null,
        role: item.role,
        studentIdentifier: item.studentIdentifier,
        isActive: true,
      },
      create: {
        organizationId: item.organizationId,
        userId: user.id,
        careerId: careerMap.get(item.careerKey) ?? null,
        role: item.role,
        studentIdentifier: item.studentIdentifier,
        isActive: true,
      },
    });
  }

  const now = Date.now();
  const demoElections = [
    {
      organizationId: ceeInf.id,
      createdByUserId: userIdByEmail.get('presidencia@alumnos.uach.cl')!,
      title: 'Consulta Presupuestaria Semana de Ingeniería 2026',
      description:
        'Define la prioridad principal para el fondo concursable estudiantil del semestre.',
      options: [
        { label: 'Hackathon y talleres técnicos', description: 'Equipamiento y mentorías' },
        { label: 'Becas de materiales y apuntes', description: 'Fondo solidario estudiantil' },
        { label: 'Jornadas deportivas y convivencia', description: 'Actividades recreativas' },
      ],
    },
    {
      organizationId: ceeMed.id,
      createdByUserId: userIdByEmail.get('directiva@med.usur.edu')!,
      title: 'Elección Directiva Interina CEE Medicina 2026',
      description: 'Votación electrónica secreta con comprobante auditable y acta SHA-256.',
      options: [
        { label: 'Lista A — Salud Comunitaria', description: 'Enfoque territorial y clínico' },
        { label: 'Lista B — Impulso Académico', description: 'Tutorías y bienestar estudiantil' },
        { label: 'Voto en Blanco', description: 'Opción reglamentaria' },
      ],
    },
  ];

  for (const demoElection of demoElections) {
    const existing = await prisma.election.findFirst({
      where: {
        organizationId: demoElection.organizationId,
        title: demoElection.title,
      },
    });

    if (!existing) {
      await prisma.election.create({
        data: {
          organizationId: demoElection.organizationId,
          createdByUserId: demoElection.createdByUserId,
          title: demoElection.title,
          description: demoElection.description,
          status: ElectionStatus.OPEN,
          startsAt: new Date(now - 60 * 60 * 1000),
          endsAt: new Date(now + 7 * 24 * 60 * 60 * 1000),
          options: {
            create: demoElection.options.map((opt, idx) => ({
              organizationId: demoElection.organizationId,
              label: opt.label,
              description: opt.description,
              displayOrder: idx,
            })),
          },
        },
      });
    }
  }

  const demoAssemblies = [
    {
      organizationId: ceeInf.id,
      createdByUserId: userIdByEmail.get('presidencia@alumnos.uach.cl')!,
      title: 'Asamblea General Ordinaria — Primer Semestre 2026',
      description:
        'Asamblea resolutiva con verificación de asistencia por QR dinámico HMAC y quórum en vivo.',
      location: 'Auditorio Edificio Nahmías',
      quorumPercentage: 30,
      qrRotationSeconds: 30,
    },
    {
      organizationId: ceeMed.id,
      createdByUserId: userIdByEmail.get('directiva@med.usur.edu')!,
      title: 'Asamblea Extraordinaria — Calendario Clínico 2026',
      description: 'Revisión de cupos clínicos y votación de acuerdos en sala.',
      location: 'Aula Magna Facultad de Medicina',
      quorumPercentage: 40,
      qrRotationSeconds: 30,
    },
  ];

  for (const demoAssembly of demoAssemblies) {
    const existing = await prisma.assembly.findFirst({
      where: {
        organizationId: demoAssembly.organizationId,
        title: demoAssembly.title,
      },
    });

    if (!existing) {
      await prisma.assembly.create({
        data: {
          organizationId: demoAssembly.organizationId,
          createdByUserId: demoAssembly.createdByUserId,
          title: demoAssembly.title,
          description: demoAssembly.description,
          location: demoAssembly.location,
          status: AssemblyStatus.OPEN,
          scheduledAt: new Date(now - 30 * 60 * 1000),
          openedAt: new Date(now - 25 * 60 * 1000),
          quorumPercentage: demoAssembly.quorumPercentage,
          qrRotationSeconds: demoAssembly.qrRotationSeconds,
          qrSecret: randomBytes(32).toString('hex'),
        },
      });
    }
  }

  const demoActivities = [
    {
      organizationId: ceeInf.id,
      createdByUserId: userIdByEmail.get('presidencia@alumnos.uach.cl')!,
      title: 'Taller Introductorio de Docker y Arquitectura Web',
      description: 'Sesión práctica organizada por la Vocalía Académica de CEE Informática.',
      location: 'Laboratorio 3 — Edificio 9000',
      category: 'ACADEMICO',
      capacity: 30,
    },
    {
      organizationId: ceeMed.id,
      createdByUserId: userIdByEmail.get('directiva@med.usur.edu')!,
      title: 'Operativo de Salud Preventiva Campus Sur',
      description: 'Jornada de voluntariado estudiantil abierta a carreras de la salud.',
      location: 'Explanada Central Campus Sur',
      category: 'BIENESTAR',
      capacity: 40,
    },
  ];

  for (const act of demoActivities) {
    const existing = await prisma.activity.findFirst({
      where: {
        organizationId: act.organizationId,
        title: act.title,
      },
    });

    if (!existing) {
      await prisma.activity.create({
        data: {
          organizationId: act.organizationId,
          createdByUserId: act.createdByUserId,
          title: act.title,
          description: act.description,
          location: act.location,
          category: act.category,
          status: ActivityStatus.PUBLISHED,
          startsAt: new Date(now + 48 * 60 * 60 * 1000),
          endsAt: new Date(now + 50 * 60 * 60 * 1000),
          capacity: act.capacity,
        },
      });
    }
  }

  const demoFeedbacks = [
    {
      organizationId: ceeInf.id,
      trackingCode: 'FB-DEMO-UACH',
      category: FeedbackCategory.SUGERENCIA,
      subject: 'Extensión de horario en sala de estudio',
      message: 'Sería ideal extender el acceso hasta las 21:00 durante semanas de certámenes.',
      status: FeedbackStatus.IN_REVIEW,
      adminResponse: 'Lo estamos coordinando con Dirección de Escuela para este mes.',
    },
    {
      organizationId: ceeMed.id,
      trackingCode: 'FB-DEMO-USUR',
      category: FeedbackCategory.BIENESTAR,
      subject: 'Microondas adicionales en casino de salud',
      message: 'En horario de almuerzo se generan filas largas en el segundo piso.',
      status: FeedbackStatus.OPEN,
      adminResponse: null,
    },
  ];

  for (const fb of demoFeedbacks) {
    await prisma.feedbackSubmission.upsert({
      where: { trackingCode: fb.trackingCode },
      update: {},
      create: {
        organizationId: fb.organizationId,
        trackingCode: fb.trackingCode,
        category: fb.category,
        subject: fb.subject,
        message: fb.message,
        isAnonymous: true,
        submittedByMembershipId: null,
        status: fb.status,
        adminResponse: fb.adminResponse,
        respondedAt: fb.adminResponse ? new Date() : null,
      },
    });
  }

  console.log(
    'Seed completed: 2 CEE organizations, 6 careers, 6 demo users, elections, assemblies, activities and feedback.',
  );
}

seed()
  .catch((error: unknown) => {
    console.error('Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
