import { PrismaClient, Role } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const YEAR = '2026-2027';
const DEMO_PASSWORD = 'Passw0rd!';

async function seedSchool(code: 'A' | 'B') {
  const c = code.toLowerCase();
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const school = await prisma.school.upsert({
    where: { slug: `ecole-${c}` },
    update: {},
    create: { name: `École ${code}`, slug: `ecole-${c}`, status: 'ACTIVE', currentYear: YEAR },
  });
  const user = (role: Role, key: string, firstName: string) =>
    prisma.user.upsert({
      where: { email: `${key}.${c}@demo.tn` },
      update: {},
      create: { email: `${key}.${c}@demo.tn`, passwordHash, firstName, lastName: `École ${code}`, role, schoolId: school.id },
    });
  await user('ADMIN', 'admin', 'Directeur');
  await user('ACCOUNTANT', 'compta', 'Comptable');
  const teacher = await user('TEACHER', 'prof', 'Enseignant');
  const parent = await user('PARENT', 'parent', 'Parent');

  const klass = await prisma.schoolClass.upsert({
    where: { schoolId_level_section_schoolYear: { schoolId: school.id, level: 'CP', section: 'A', schoolYear: YEAR } },
    update: {},
    create: { schoolId: school.id, level: 'CP', section: 'A', capacity: 25, schoolYear: YEAR, titularId: teacher.id },
  });

  const subjects: { id: string }[] = [];
  for (const [name, coefficient] of [['Mathématiques', 2], ['Français', 2]] as const) {
    const s = await prisma.subject.upsert({
      where: { schoolId_name_level: { schoolId: school.id, name, level: 'CP' } },
      update: {},
      create: { schoolId: school.id, name, coefficient, level: 'CP' },
    });
    await prisma.teacherAssignment.upsert({
      where: { teacherId_classId_subjectId: { teacherId: teacher.id, classId: klass.id, subjectId: s.id } },
      update: {},
      create: { schoolId: school.id, teacherId: teacher.id, classId: klass.id, subjectId: s.id },
    });
    subjects.push(s);
  }

  const students: { id: string }[] = [];
  for (let i = 1; i <= 5; i++) {
    const matricule = `${code}-00${i}`;
    students.push(
      await prisma.student.upsert({
        where: { schoolId_matricule: { schoolId: school.id, matricule } },
        update: {},
        create: { schoolId: school.id, matricule, firstName: `${code}-Élève${i}`, lastName: 'Demo', birthDate: new Date('2019-09-01'), entryYear: YEAR, classId: klass.id },
      }),
    );
  }
  await prisma.parentStudent.upsert({
    where: { parentId_studentId: { parentId: parent.id, studentId: students[0].id } },
    update: {},
    create: { parentId: parent.id, studentId: students[0].id, schoolId: school.id },
  });
  if (!(await prisma.feeSchedule.count({ where: { schoolId: school.id } }))) {
    await prisma.feeSchedule.create({ data: { schoolId: school.id, schoolYear: YEAR, level: 'CP', label: 'Scolarité', amount: 1200 } });
  }
  if (!(await prisma.evaluation.count({ where: { schoolId: school.id } }))) {
    const ev = await prisma.evaluation.create({
      data: { schoolId: school.id, classId: klass.id, subjectId: subjects[0].id, title: 'Contrôle 1', date: new Date(), term: 1, schoolYear: YEAR },
    });
    await prisma.grade.createMany({
      data: students.map((s, i) => ({ schoolId: school.id, evaluationId: ev.id, studentId: s.id, score: 10 + i })),
    });
  }
}

async function main() {
  const email = process.env.SUPER_ADMIN_EMAIL?.toLowerCase();
  const pw = process.env.SUPER_ADMIN_PASSWORD;
  if (email && pw) {
    await prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, passwordHash: await bcrypt.hash(pw, 12), firstName: 'Super', lastName: 'Admin', role: 'SUPER_ADMIN' },
    });
  }
  if (process.env.SEED_DEMO === 'true') {
    await seedSchool('A');
    await seedSchool('B');
    console.log(`Écoles démo A et B créées (mot de passe : ${DEMO_PASSWORD})`);
  }
}

main()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
