import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Lot 3 : devoirs, fichiers, calendrier (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const T: Record<string, string> = {};
  const PDF = Buffer.from('%PDF-1.4\n% test lot3\n');
  const day = (n: number) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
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
  afterAll(() => app.close());

  async function setup() {
    const stu = (await http().get('/api/students?search=A-001').set(auth(T.adminA)).expect(200)).body[0];
    const profId = (await http().get('/api/auth/me').set(auth(T.profA)).expect(200)).body.id;
    const asg = (await http().get(`/api/classes/${stu.classId}/assignments`).set(auth(T.adminA)).expect(200)).body;
    const mine = asg.find((a: any) => a.teacher.id === profId);
    const hw = (await http().post('/api/homeworks').set(auth(T.profA)).send({
      classId: stu.classId, subjectId: mine.subjectId, title: '[test] Devoir', description: 'Exercice 1', dueDate: new Date(Date.now() + 3 * 864e5).toISOString(),
    }).expect(201)).body;
    return { stu, hw };
  }

  it('devoirs, fichiers et calendrier : droits et isolation', async () => {
    const { hw } = await setup();
    let evId = '';
    try {
      expect((await http().get('/api/homeworks').set(auth(T.parentA)).expect(200)).body.some((h: any) => h.id === hw.id)).toBe(true);
      expect((await http().get('/api/homeworks').set(auth(T.parentB)).expect(200)).body.some((h: any) => h.id === hw.id)).toBe(false);
      expect((await http().get('/api/homeworks').set(auth(T.adminB)).expect(200)).body.some((h: any) => h.id === hw.id)).toBe(false);
      await http().get(`/api/homeworks/${hw.id}`).set(auth(T.adminB)).expect(404);
      await http().patch(`/api/homeworks/${hw.id}`).set(auth(T.adminB)).send({ title: 'Hack' }).expect(404);
      await http().delete(`/api/homeworks/${hw.id}`).set(auth(T.adminB)).expect(404);
      await http().post('/api/homeworks').set(auth(T.parentA)).send({ classId: hw.classId, subjectId: hw.subjectId, title: 'x', description: 'x', dueDate: new Date(Date.now() + 864e5).toISOString() }).expect(403);

      const f = (await http().post(`/api/homeworks/${hw.id}/attachments?kind=HOMEWORK`).set(auth(T.profA)).attach('file', PDF, 'consigne.pdf').expect(201)).body;
      await http().post(`/api/homeworks/${hw.id}/attachments?kind=HOMEWORK`).set(auth(T.profA)).attach('file', Buffer.from('MZ-pas-un-pdf'), 'virus.exe').expect(400);
      await http().post(`/api/homeworks/${hw.id}/attachments?kind=HOMEWORK`).set(auth(T.profA)).attach('file', Buffer.from('pas un pdf'), 'faux.pdf').expect(400);
      await http().post(`/api/homeworks/${hw.id}/attachments?kind=HOMEWORK`).set(auth(T.adminB)).attach('file', PDF, 'x.pdf').expect(404);
      await http().get(`/api/files/${f.id}`).set(auth(T.parentA)).expect(200);
      await http().get(`/api/files/${f.id}`).set(auth(T.parentB)).expect(404);
      await http().get(`/api/files/${f.id}`).set(auth(T.adminB)).expect(404);
      await http().get(`/api/files/${f.id}`).expect(401);

      const corr = (await http().post(`/api/homeworks/${hw.id}/attachments?kind=CORRECTION`).set(auth(T.profA)).attach('file', PDF, 'corrige.pdf').expect(201)).body;
      await http().get(`/api/files/${corr.id}`).set(auth(T.parentA)).expect(404);
      await http().get(`/api/files/${corr.id}`).set(auth(T.profA)).expect(200);

      await http().post(`/api/homeworks/${hw.id}/seen`).set(auth(T.parentB)).expect(404);
      await http().post(`/api/homeworks/${hw.id}/seen`).set(auth(T.parentA)).expect(201);

      const ev = (await http().post('/api/events').set(auth(T.adminA)).send({ title: '[test] Examen', type: 'EXAM', date: day(5) }).expect(201)).body;
      evId = ev.id;
      await http().post('/api/events').set(auth(T.parentA)).send({ title: 'x', type: 'EVENT', date: day(5) }).expect(403);
      const range = `from=${day(-1)}&to=${day(10)}`;
      const calA = (await http().get(`/api/calendar?${range}`).set(auth(T.parentA)).expect(200)).body;
      expect(calA.some((i: any) => i.id === `hw:${hw.id}`)).toBe(true);
      expect(calA.some((i: any) => i.id === `se:${ev.id}`)).toBe(true);
      for (const t of ['parentB', 'adminB']) {
        const cal = (await http().get(`/api/calendar?${range}`).set(auth(T[t])).expect(200)).body;
        expect(cal.some((i: any) => i.id === `hw:${hw.id}` || i.id === `se:${ev.id}`)).toBe(false);
      }
      await http().patch(`/api/events/${ev.id}`).set(auth(T.adminB)).send({ title: 'Hack' }).expect(404);
      await http().delete(`/api/events/${ev.id}`).set(auth(T.adminB)).expect(404);
    } finally {
      if (evId) await http().delete(`/api/events/${evId}`).set(auth(T.adminA));
      await http().delete(`/api/homeworks/${hw.id}?force=true`).set(auth(T.profA));
    }
  });

  it('élève : dépôt, note, corrigé et visibilité', async () => {
    const { stu, hw } = await setup();
    try {
      const mk = await http().post('/api/users').set(auth(T.adminA)).send({ email: 'eleve.test.a@demo.tn', password: 'Passw0rd!', firstName: 'Test', lastName: 'Eleve', role: 'STUDENT' });
      expect([201, 409]).toContain(mk.status);
      const stUser = (await http().get('/api/users?role=STUDENT').set(auth(T.adminA)).expect(200)).body.find((x: any) => x.email === 'eleve.test.a@demo.tn');
      await http().patch(`/api/students/${stu.id}`).set(auth(T.adminA)).send({ userId: stUser.id }).expect(200);
      T.studentA = await login('eleve.test.a@demo.tn');

      const child = async (tok: string) => (await http().get('/api/homeworks').set(auth(tok)).expect(200)).body.find((h: any) => h.id === hw.id).children.find((c: any) => c.studentId === stu.id);
      expect((await child(T.studentA)).status).toBe('TODO');

      await http().post(`/api/homeworks/${hw.id}/submission/files`).set(auth(T.parentA)).attach('file', PDF, 'x.pdf').expect(403);
      await http().post(`/api/homeworks/${hw.id}/submission/files`).set(auth(T.studentA)).attach('file', Buffer.from('faux'), 'x.pdf').expect(400);
      await http().post(`/api/homeworks/${hw.id}/submission/files`).set(auth(T.studentA)).attach('file', PDF, 'travail.pdf').expect(201);
      const c1 = await child(T.studentA);
      expect(c1.status).toBe('SUBMITTED');
      expect(c1.submission.files).toHaveLength(1);
      const fileId = c1.submission.files[0].id;

      const roster = (await http().get(`/api/homeworks/${hw.id}/submissions`).set(auth(T.profA)).expect(200)).body.rows;
      expect(roster.find((r: any) => r.studentId === stu.id).status).toBe('SUBMITTED');
      await http().get(`/api/homeworks/${hw.id}/submissions`).set(auth(T.adminB)).expect(404);

      await http().get(`/api/files/${fileId}`).set(auth(T.studentA)).expect(200);
      await http().get(`/api/files/${fileId}`).set(auth(T.parentA)).expect(200);
      await http().get(`/api/files/${fileId}`).set(auth(T.parentB)).expect(404);
      await http().get(`/api/files/${fileId}`).set(auth(T.adminB)).expect(404);

      await http().put(`/api/homeworks/${hw.id}/submissions/${stu.id}/grade`).set(auth(T.profA)).send({ score: 25 }).expect(400);
      await http().put(`/api/homeworks/${hw.id}/submissions/${stu.id}/grade`).set(auth(T.adminB)).send({ score: 10 }).expect(404);
      await http().put(`/api/homeworks/${hw.id}/submissions/${stu.id}/grade`).set(auth(T.profA)).send({ score: 15, comment: 'Bien' }).expect(200);

      const g = await child(T.studentA);
      expect(g.status).toBe('GRADED');
      expect(g.submission.score).toBe(15);
      expect((await child(T.parentA)).submission.score).toBe(15);
      await http().post(`/api/homeworks/${hw.id}/submission/files`).set(auth(T.studentA)).attach('file', PDF, 'autre.pdf').expect(409);
    } finally {
      await http().patch(`/api/students/${stu.id}`).set(auth(T.adminA)).send({ userId: null });
      await http().delete(`/api/homeworks/${hw.id}?force=true`).set(auth(T.profA));
    }
  });
});
