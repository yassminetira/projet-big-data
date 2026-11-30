import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { runAsSystem } from '../src/common/tenant-context';
import { PrismaService } from '../src/core/prisma.service';

describe('Lot 2 : salles, emploi du temps, absences, annonces (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const T: Record<string, string> = {};
  const login = async (email: string) =>
    (await http().post('/api/auth/login').send({ email, password: 'Passw0rd!' }).expect(201)).body.accessToken as string;

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    T.adminA = await login('admin.a@demo.tn');
    T.adminB = await login('admin.b@demo.tn');
    T.profA = await login('prof.a@demo.tn');
    T.parentA = await login('parent.a@demo.tn');
    T.parentB = await login('parent.b@demo.tn');
  });
  afterAll(async () => {
    const prisma = app.get(PrismaService);
    await runAsSystem(() => prisma.db.announcement.deleteMany({ where: { title: { startsWith: '[test]' } } }));
    await runAsSystem(() => prisma.db.notification.deleteMany({ where: { title: { contains: '[test]' } } }));
    await app.close();
  });

  it('salles et emploi du temps : conflits détectés, rien ne fuit vers l’école B', async () => {
    const room = (await http().post('/api/rooms').set(auth(T.adminA)).send({ name: `Salle test ${Date.now()}`, capacity: 25 }).expect(201)).body;
    const created: string[] = [];
    try {
      const roomsB = (await http().get('/api/rooms').set(auth(T.adminB)).expect(200)).body;
      expect(roomsB.some((r: any) => r.id === room.id)).toBe(false);
      await http().patch(`/api/rooms/${room.id}`).set(auth(T.adminB)).send({ capacity: 1 }).expect(404);
      await http().delete(`/api/rooms/${room.id}`).set(auth(T.adminB)).expect(404);

      const cls = (await http().get('/api/classes').set(auth(T.adminA)).expect(200)).body[0];
      const sub = (await http().get('/api/subjects').set(auth(T.adminA)).expect(200)).body[0];
      const teacher = (await http().get('/api/users?role=TEACHER').set(auth(T.adminA)).expect(200)).body.find((t: any) => t.isActive);
      const base = { classId: cls.id, subjectId: sub.id, teacherId: teacher.id, roomId: room.id, weekday: 7 };

      const s1 = (await http().post('/api/timetable').set(auth(T.adminA)).send({ ...base, start: '08:00', end: '09:00' }).expect(201)).body;
      created.push(s1.id);
      const bad = await http().post('/api/timetable').set(auth(T.adminA)).send({ ...base, start: '08:30', end: '09:30' }).expect(409);
      expect(String(bad.body.message)).toContain('Conflit');
      await http().post('/api/timetable').set(auth(T.adminA)).send({ ...base, start: '10:00', end: '09:00' }).expect(400);
      const s2 = (await http().post('/api/timetable').set(auth(T.adminA)).send({ ...base, start: '09:00', end: '10:00' }).expect(201)).body;
      created.push(s2.id);

      const listB = (await http().get(`/api/timetable?classId=${cls.id}`).set(auth(T.adminB)).expect(200)).body;
      expect(listB.some((s: any) => created.includes(s.id))).toBe(false);
      await http().patch(`/api/timetable/${s1.id}`).set(auth(T.adminB)).send({ weekday: 6 }).expect(404);
      await http().delete(`/api/timetable/${s1.id}`).set(auth(T.adminB)).expect(404);
      await http().post('/api/timetable').set(auth(T.parentA)).send({ ...base, start: '11:00', end: '12:00' }).expect(403);
    } finally {
      for (const id of created) await http().delete(`/api/timetable/${id}`).set(auth(T.adminA));
      await http().delete(`/api/rooms/${room.id}`).set(auth(T.adminA));
    }
  });

  it('annonces immuables, filtrées par audience et par école', async () => {
    const a = (await http().post('/api/announcements').set(auth(T.adminA)).send({ title: '[test] Annonce', body: 'Bonjour', audience: 'ALL', important: true }).expect(201)).body;
    const seenA = (await http().get('/api/announcements').set(auth(T.parentA)).expect(200)).body;
    const seenB = (await http().get('/api/announcements').set(auth(T.parentB)).expect(200)).body;
    expect(seenA.some((x: any) => x.id === a.id)).toBe(true);
    expect(seenB.some((x: any) => x.id === a.id)).toBe(false);
    await http().patch(`/api/announcements/${a.id}`).set(auth(T.adminA)).send({ title: 'x' }).expect(404);
    await http().delete(`/api/announcements/${a.id}`).set(auth(T.adminA)).expect(404);
    await http().post('/api/announcements').set(auth(T.parentA)).send({ title: '[test] x', body: 'x', audience: 'ALL' }).expect(403);

    const nA = (await http().get('/api/notifications').set(auth(T.parentA)).expect(200)).body;
    const nB = (await http().get('/api/notifications').set(auth(T.parentB)).expect(200)).body;
    expect(nA.some((n: any) => String(n.title).includes('[test]'))).toBe(true);
    expect(nB.some((n: any) => String(n.title).includes('[test]'))).toBe(false);
  });

  it('absences : appel, justification, validation et isolation', async () => {
    const stu = (await http().get('/api/students?search=A-001').set(auth(T.adminA)).expect(200)).body[0];
    const date = '2026-02-03';
    const old = (await http().get(`/api/absences?studentId=${stu.id}`).set(auth(T.adminA)).expect(200)).body;
    for (const o of old.filter((x: any) => x.date.startsWith(date))) await http().delete(`/api/absences/${o.id}`).set(auth(T.adminA));

    const body = { classId: stu.classId, date, entries: [{ studentId: stu.id, mark: 'ABSENT' }] };
    await http().put('/api/absences/roll-call').set(auth(T.profA)).send(body).expect(200);
    await http().put('/api/absences/roll-call').set(auth(T.adminB)).send(body).expect(404);
    await http().get(`/api/absences/roster?classId=${stu.classId}&date=${date}`).set(auth(T.adminB)).expect(404);

    const mine = (await http().get('/api/absences').set(auth(T.parentA)).expect(200)).body;
    const rec = mine.find((x: any) => x.studentId === stu.id && x.date.startsWith(date));
    expect(rec).toBeTruthy();
    const other = (await http().get('/api/absences').set(auth(T.parentB)).expect(200)).body;
    expect(other.some((x: any) => x.id === rec.id)).toBe(false);

    await http().post(`/api/absences/${rec.id}/justify`).set(auth(T.parentB)).send({ reason: 'Hack' }).expect(404);
    await http().post(`/api/absences/${rec.id}/justify`).set(auth(T.parentA)).send({ reason: 'Malade' }).expect(201);
    await http().patch(`/api/absences/${rec.id}/review`).set(auth(T.parentA)).send({ approve: true }).expect(403);
    await http().patch(`/api/absences/${rec.id}/review`).set(auth(T.adminB)).send({ approve: true }).expect(404);
    const done = (await http().patch(`/api/absences/${rec.id}/review`).set(auth(T.adminA)).send({ approve: true }).expect(200)).body;
    expect(done.status).toBe('JUSTIFIED');
    await http().delete(`/api/absences/${rec.id}`).set(auth(T.adminA)).expect(200);
  });
});
