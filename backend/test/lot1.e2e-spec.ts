import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Lot 1 : soldes, destinataires, contrôles (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const login = async (email: string) =>
    (await http().post('/api/auth/login').send({ email, password: 'Passw0rd!' }).expect(201)).body.accessToken as string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
  const ids = (rows: any[]) => rows.map((x) => x.studentId ?? x.id);

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it("soldes, destinataires et contrôles restent dans l'école", async () => {
    const ta = await login('admin.a@demo.tn');
    const tb = await login('admin.b@demo.tn');

    const balA = (await http().get('/api/school/balances').set(auth(ta)).expect(200)).body.rows;
    const balB = (await http().get('/api/school/balances').set(auth(tb)).expect(200)).body.rows;
    expect(balA.length).toBeGreaterThan(0);
    expect(ids(balA).some((i: string) => ids(balB).includes(i))).toBe(false);

    const recA = (await http().get('/api/directory/recipients').set(auth(ta)).expect(200)).body;
    const recB = (await http().get('/api/directory/recipients').set(auth(tb)).expect(200)).body;
    expect(recA.length).toBeGreaterThan(0);
    expect(ids(recA).some((i: string) => ids(recB).includes(i))).toBe(false);

    const evB = (await http().get('/api/evaluations').set(auth(tb)).expect(200)).body[0];
    await http().patch(`/api/evaluations/${evB.id}`).set(auth(ta)).send({ title: 'Hack' }).expect(404);
  });

  it("un parent ne peut ni modifier l'école ni voir les soldes", async () => {
    const t = await login('parent.a@demo.tn');
    await http().patch('/api/school').set(auth(t)).send({ currentYear: '2030-2031' }).expect(403);
    await http().get('/api/school/balances').set(auth(t)).expect(403);
  });
});
