const request = require('supertest')
const jwt = require('jsonwebtoken')
const app = require('../src/app')
const { prisma } = require('../src/config')
const { accessToken } = require('../src/tokens')

let firstToken
let secondToken
let postId
let firstId

beforeAll(async () => {
  await prisma.post.deleteMany()
  await prisma.user.deleteMany()
})
afterAll(async () => { await prisma.$disconnect() })

test('registration succeeds and stores a hash', async () => {
  const res = await request(app).post('/auth/register').send({ email: 'first@example.com', name: 'First', password: 'password123' })
  expect(res.status).toBe(201)
  expect(res.body.password).toBeUndefined()
  firstId = res.body.id
  const user = await prisma.user.findUnique({ where: { id: firstId } })
  expect(user.password).not.toBe('password123')
})

test('duplicate email is rejected', async () => {
  const res = await request(app).post('/auth/register').send({ email: 'first@example.com', name: 'First', password: 'password123' })
  expect(res.status).toBe(409)
})

test('login returns an access token and an httpOnly cookie', async () => {
  const res = await request(app).post('/auth/login').send({ email: 'first@example.com', password: 'password123' })
  expect(res.status).toBe(200)
  expect(res.headers['set-cookie'][0]).toContain('HttpOnly')
  firstToken = res.body.accessToken
  const refresh = await request(app).post('/auth/refresh').set('Cookie', res.headers['set-cookie'])
  expect(refresh.status).toBe(200)
  expect(refresh.body.accessToken).toBeTruthy()
  const logout = await request(app).post('/auth/logout').set('Cookie', res.headers['set-cookie'])
  expect(logout.status).toBe(204)
  expect(logout.headers['set-cookie'][0]).toContain('Expires=Thu, 01 Jan 1970')
})

test('login rejects an incorrect password', async () => {
  const res = await request(app).post('/auth/login').send({ email: 'first@example.com', password: 'wrongpass' })
  expect(res.status).toBe(401)
})

test('protected route accepts a token', async () => {
  const res = await request(app).get('/auth/me').set('Authorization', `Bearer ${firstToken}`)
  expect(res.status).toBe(200)
  expect(res.body.id).toBe(firstId)
  expect(res.body.password).toBeUndefined()
})

test('protected route rejects a missing token', async () => {
  expect((await request(app).get('/api/posts')).status).toBe(401)
})

test('another user cannot delete a post', async () => {
  await request(app).post('/auth/register').send({ email: 'second@example.com', name: 'Second', password: 'password123' })
  const login = await request(app).post('/auth/login').send({ email: 'second@example.com', password: 'password123' })
  secondToken = login.body.accessToken
  const post = await request(app).post('/api/posts').set('Authorization', `Bearer ${firstToken}`).send({ title: 'Post', authorId: 999 })
  expect(post.status).toBe(201)
  expect(post.body.authorId).toBe(firstId)
  expect(post.body.author.password).toBeUndefined()
  postId = post.body.id
  expect((await request(app).delete(`/api/posts/${postId}`).set('Authorization', `Bearer ${secondToken}`)).status).toBe(403)
})

test('owner can delete their post', async () => {
  expect((await request(app).delete(`/api/posts/${postId}`).set('Authorization', `Bearer ${firstToken}`)).status).toBe(204)
})

test('JWT utility signs an access token with the user id', () => {
  const token = accessToken({ id: 42 })
  expect(jwt.verify(token, process.env.ACCESS_TOKEN_SECRET).id).toBe(42)
})

test('roles control users and admin endpoints', async () => {
  expect((await request(app).get('/api/users').set('Authorization', `Bearer ${firstToken}`)).status).toBe(403)
  expect((await request(app).patch(`/admin/users/${firstId}/role`).set('Authorization', `Bearer ${firstToken}`).send({ role: 'ADMIN' })).status).toBe(403)
  await prisma.user.update({ where: { id: firstId }, data: { role: 'ADMIN' } })
  expect((await request(app).patch(`/admin/users/${firstId}/role`).set('Authorization', `Bearer ${firstToken}`).send({ role: 'MODERATOR' })).status).toBe(200)
  expect((await request(app).get('/api/users').set('Authorization', `Bearer ${firstToken}`)).status).toBe(200)
  expect((await request(app).patch(`/admin/users/${firstId}/role`).set('Authorization', `Bearer ${firstToken}`).send({ role: 'ADMIN' })).status).toBe(403)
})

test('security headers and body size limit are applied', async () => {
  const res = await request(app).get('/health')
  expect(res.headers['x-frame-options']).toBeTruthy()
  expect(res.headers['x-content-type-options']).toBe('nosniff')
  expect((await request(app).post('/auth/register').send({ data: 'a'.repeat(11000) })).status).toBe(413)
})

test('login limits requests', async () => {
  for (let i = 0; i < 7; i++) await request(app).post('/auth/login').send({ email: 'first@example.com', password: 'wrongpass' })
  expect((await request(app).post('/auth/login').send({ email: 'first@example.com', password: 'wrongpass' })).status).toBe(429)
})

test('moderator can edit and delete another user’s posts', async () => {
  const post = await request(app).post('/api/posts').set('Authorization', `Bearer ${secondToken}`).send({ title: 'Original' })
  const edited = await request(app).patch(`/api/posts/${post.body.id}`).set('Authorization', `Bearer ${firstToken}`).send({ title: 'Edited' })
  expect(edited.status).toBe(200)
  expect(edited.body.title).toBe('Edited')
  expect((await request(app).delete(`/api/posts/${post.body.id}`).set('Authorization', `Bearer ${firstToken}`)).status).toBe(204)
})
