import { Test } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';

// Needs a MongoDB REPLICA SET (transactions). Example:
//   MONGODB_URI_TEST="mongodb://localhost:27017/tracker_test?replicaSet=rs0" npm run test:e2e
// Skipped automatically when MONGODB_URI_TEST is not set.
const mongoUri = process.env.MONGODB_URI_TEST;

describe.skipIf(!mongoUri)('Time tracker (e2e)', () => {
  let app: INestApplication;
  const run = Date.now();

  const companyA = { email: `admin-a-${run}@a.com`, password: 'password123' };
  const companyB = { email: `admin-b-${run}@b.com`, password: 'password123' };
  const employeeEmail = `emp-${run}@a.com`;
  let adminToken = '';
  let adminBToken = '';
  let employeeToken = '';
  let employeeId = '';

  const api = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    process.env.MONGODB_URI = mongoUri;
    process.env.JWT_SECRET = 'e2e-secret-e2e-secret-e2e-secret-123';
    process.env.NODE_ENV = 'test';

    const { AppModule } = await import('../src/app.module.js');
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('health check works', async () => {
    await api().get('/api/health').expect(200);
  });

  it('registers a company and admin in one request', async () => {
    const response = await api()
      .post('/api/auth/register-company')
      .send({
        companyName: 'Company A',
        companyEmail: `info-a-${run}@a.com`,
        adminName: 'Admin A',
        adminEmail: companyA.email,
        password: companyA.password,
        timezone: 'Asia/Kolkata',
      })
      .expect(201);

    adminToken = response.body.accessToken;
    expect(response.body.user.role).toBe('admin');
    expect(response.body.user.companyId).toBe(response.body.company.id);
    expect(JSON.stringify(response.body)).not.toContain('password');

    const other = await api()
      .post('/api/auth/register-company')
      .send({
        companyName: 'Company B',
        companyEmail: `info-b-${run}@b.com`,
        adminName: 'Admin B',
        adminEmail: companyB.email,
        password: companyB.password,
      })
      .expect(201);
    adminBToken = other.body.accessToken;
  });

  it('rejects duplicate company registration', async () => {
    await api()
      .post('/api/auth/register-company')
      .send({
        companyName: 'Company A',
        companyEmail: `info-a-${run}@a.com`,
        adminName: 'Admin A',
        adminEmail: `other-${run}@a.com`,
        password: 'password123',
      })
      .expect(409);
  });

  it('does not accept a role in public signup', async () => {
    await api()
      .post('/api/auth/signup')
      .send({ name: 'Hacker', email: employeeEmail, password: 'password123', role: 'admin' })
      .expect(400);
  });

  it('rejects signup for an email that was not added', async () => {
    const response = await api()
      .post('/api/auth/signup')
      .send({ name: 'Nobody', email: `nobody-${run}@x.com`, password: 'password123' })
      .expect(403);
    expect(response.body.message).toContain('has not been added to any workspace');
  });

  it('lets an invited employee sign up and log in', async () => {
    await api().post('/api/employees').set(auth(adminToken)).send({ emails: [employeeEmail] }).expect(201);

    await api()
      .post('/api/auth/signup')
      .send({ name: 'Employee', email: employeeEmail, password: 'password123' })
      .expect(201);

    await api()
      .post('/api/auth/signup')
      .send({ name: 'Employee', email: employeeEmail, password: 'password123' })
      .expect(409);

    const login = await api().post('/api/auth/login').send({ email: employeeEmail, password: 'password123' }).expect(201);
    employeeToken = login.body.accessToken;
    employeeId = login.body.user.id;
    expect(login.body.user.role).toBe('employee');
  });

  it('keeps roles and companies separate', async () => {
    await api().get('/api/employees').set(auth(employeeToken)).expect(403);
    await api().get('/api/dashboard/admin').set(auth(employeeToken)).expect(403);
    await api().get('/api/dashboard/me').set(auth(adminToken)).expect(403);

    // Admin B cannot see or change Company A's employee
    await api().get(`/api/employees/${employeeId}`).set(auth(adminBToken)).expect(404);
    await api().patch(`/api/employees/${employeeId}`).set(auth(adminBToken)).send({ status: 'inactive' }).expect(404);

    const list = await api().get('/api/employees').set(auth(adminBToken)).expect(200);
    expect(list.body.items).toHaveLength(0);
  });

  it('records clock-in and clock-out', async () => {
    await api().post('/api/attendance/clock-out').set(auth(employeeToken)).expect(400);
    await api().post('/api/attendance/clock-in').set(auth(employeeToken)).expect(201);
    await api().post('/api/attendance/clock-in').set(auth(employeeToken)).expect(409);

    const working = await api().get('/api/dashboard/admin').set(auth(adminToken)).expect(200);
    expect(working.body.statistics.currentlyWorking).toBe(1);

    await api().post('/api/attendance/clock-out').set(auth(employeeToken)).expect(201);
    await api().post('/api/attendance/clock-out').set(auth(employeeToken)).expect(400);

    const me = await api().get('/api/dashboard/me').set(auth(employeeToken)).expect(200);
    expect(me.body.today.status).toBe('completed');

    const details = await api().get(`/api/employees/${employeeId}`).set(auth(adminToken)).expect(200);
    expect(details.body.attendance.records).toHaveLength(1);

    const otherCompany = await api().get('/api/dashboard/admin').set(auth(adminBToken)).expect(200);
    expect(otherCompany.body.statistics.totalEmployees).toBe(0);
  });

  it('blocks a deactivated employee immediately', async () => {
    await api().patch(`/api/employees/${employeeId}`).set(auth(adminToken)).send({ status: 'inactive' }).expect(200);
    await api().get('/api/dashboard/me').set(auth(employeeToken)).expect(401);
  });
});
