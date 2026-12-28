// @ts-nocheck
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { PrismaService } from '../src/prisma/prisma.service';
import { clearDatabase, startApp } from './helpers';

describe('FilaPro API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    ({ app, prisma } = await startApp());
  });

  beforeEach(async () => {
    await clearDatabase(prisma);
  });

  afterEach(async () => {
    await clearDatabase(prisma);
  });

  afterAll(async () => {
    await app.close();
  });

  describe('Authentication', () => {
    it('register user', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({
          username: 'testuser',
          email: 'test@example.com',
          password: 'password123',
        });

      expect(res.status).toBe(201);
      expect(res.body.success).toBe(true);

      const counters = await request(app.getHttpServer())
        .get('/counters')
        .set('Authorization', `Bearer ${res.body.data.access_token}`);
      expect(counters.body.data).toMatchObject([
        { number: 1, active: true, version: 0, current: null },
      ]);
    });

    it('login user', async () => {
      await request(app.getHttpServer()).post('/auth/register').send({
        username: 'testuser2',
        email: 'test2@example.com',
        password: 'password123',
      });

      const res = await request(app.getHttpServer()).post('/auth/login').send({
        username: 'testuser2',
        password: 'password123',
      });

      expect(res.status).toBe(201);
      expect(res.body.data.access_token).toBeDefined();
    });
  });

  describe('User mistakes', () => {
    it('invalid email is a 400 with a readable message', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/register')
        .send({ username: 'ana', email: 'x@y', password: 'password123' });

      expect(res.status).toBe(400);
      expect(res.body.message).toEqual(['Informe um e-mail válido.']);
    });

    it('short password on login is just a wrong password', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ username: 'ana', password: '123' });

      expect(res.status).toBe(401);
      expect(res.body.message).toBe('Credenciais inválidas');
    });
  });

  describe('Queue', () => {
    let token: string;
    let userId: string;

    beforeEach(async () => {
      await request(app.getHttpServer()).post('/auth/register').send({
        username: 'queueuser',
        email: 'queue@example.com',
        password: 'password123',
      });

      const login = await request(app.getHttpServer())
        .post('/auth/login')
        .send({
          username: 'queueuser',
          password: 'password123',
        });

      token = login.body.data.access_token;
      userId = login.body.data.user.id;
    });

    it('create ticket', async () => {
      const res = await request(app.getHttpServer())
        .post('/tickets')
        .set('Authorization', `Bearer ${token}`);

      expect(res.status).toBe(201);
      expect(res.body.data.code).toBeDefined();
    });

    it('numbering restarts each day and yesterday stays out of the queue', async () => {
      await prisma.ticket.createMany({
        data: [
          {
            code: 'A001',
            number: 1,
            day: '2020-01-01',
            userId,
            status: 'DONE',
          },
          {
            code: 'A002',
            number: 2,
            day: '2020-01-01',
            userId,
            status: 'WAITING',
          },
        ],
      });

      const created = await Promise.all(
        Array.from({ length: 15 }, () =>
          request(app.getHttpServer())
            .post('/tickets')
            .set('Authorization', `Bearer ${token}`),
        ),
      );
      const codes = created.map((res) => res.body.data.code).sort();
      expect(codes[0]).toBe('A001');
      expect(codes[14]).toBe('A015');
      expect(new Set(codes).size).toBe(15);

      const state = await request(app.getHttpServer()).get(
        `/queue/public-state/${userId}`,
      );
      expect(state.body.data.calls).toEqual([]);
      expect(state.body.data.total).toBe(15);
    });

    it('get public queue', async () => {
      const res = await request(app.getHttpServer()).get(
        `/queue/public-state/${userId}`,
      );

      expect(res.status).toBe(200);
      expect(res.body.data.total).toBeDefined();
    });
  });

  describe('Health', () => {
    it('health check', async () => {
      const res = await request(app.getHttpServer()).get('/health');

      expect(res.status).toBe(200);
      expect(res.body.data.status).toBe('ok');
    });
  });
});
