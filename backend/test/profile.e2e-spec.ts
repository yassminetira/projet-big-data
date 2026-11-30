import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';

describe('Profil (nécessite SEED_DEMO=true npm run seed)', () => {
  let app: INestApplication;
  const http = () => request(app.getHttpServer());
  const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

  beforeAll(async () => {
    const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = mod.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });
  afterAll(() => app.close());

  it('met à jour le profil, refuse une photo invalide et un mauvais mot de passe', async () => {
    const t = (await http().post('/api/auth/login').send({ email: 'parent.a@demo.tn', password: 'Passw0rd!' }).expect(201)).body.accessToken;
    await http().patch('/api/profile').set(auth(t)).send({ phone: '+216 20 000 000' }).expect(200);
    await http().patch('/api/profile').set(auth(t)).send({ avatar: 'http://exemple.tn/x.png' }).expect(400);
    await http().patch('/api/profile').set(auth(t)).send({ role: 'ADMIN' }).expect(400);
    const me = await http().get('/api/auth/me').set(auth(t)).expect(200);
    expect(me.body.phone).toBe('+216 20 000 000');
    await http().post('/api/profile/password').set(auth(t)).send({ currentPassword: 'faux-mot-de-passe', newPassword: 'NouveauPass123' }).expect(400);
  });
});
