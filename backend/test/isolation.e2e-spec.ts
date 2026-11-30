import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Isolation entre écoles (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const login = async (email: string) =>
    (await http().post('/api/auth/login').send({ email, password: 'Passw0rd!' }).expect(201)).body.accessToken as string;
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it.each([['a', 'b'], ['b', 'a']])('l\'école %s ne voit rien de l\'école %s', async (x, y) => {
    const tx = await login(`admin.${x}@demo.tn`);
    const ty = await login(`admin.${y}@demo.tn`);

    const mine = await http().get('/api/students').set(auth(tx)).expect(200);
    expect(mine.body).toHaveLength(5);
    expect(mine.body.every((s: any) => s.firstName.startsWith(`${x.toUpperCase()}-`))).toBe(true);

    const foreign = (await http().get('/api/students').set(auth(ty)).expect(200)).body[0];
    await http().get(`/api/students/${foreign.id}`).set(auth(tx)).expect(404);
    await http().get(`/api/students/${foreign.id}/bulletin?term=1&year=2026-2027`).set(auth(tx)).expect(404);
    await http().get(`/api/students/${foreign.id}/balance`).set(auth(tx)).expect(404);
    await http().patch(`/api/students/${foreign.id}`).set(auth(tx)).send({ lastName: 'Hack' }).expect(404);
    await http().delete(`/api/students/${foreign.id}`).set(auth(tx)).expect(404);
    await http().post('/api/payments').set(auth(tx)).send({ studentId: foreign.id, amount: 10, method: 'CASH' }).expect(404);
  });

  it('un parent ne voit que ses propres enfants', async () => {
    const t = await login('parent.a@demo.tn');
    const r = await http().get('/api/students').set(auth(t)).expect(200);
    expect(r.body).toHaveLength(1);
    await http().post('/api/students').set(auth(t)).send({}).expect(403);
  });

  it('refuse sans jeton', async () => {
    await http().get('/api/students').expect(401);
  });
});
