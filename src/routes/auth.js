const express = require('express')
const Joi = require('joi')
const bcrypt = require('bcryptjs')
const jwt = require('jsonwebtoken')
const { rateLimit } = require('express-rate-limit')
const { prisma } = require('../config')
const validate = require('../middleware/validate')
const { auth } = require('../middleware/auth')
const { accessToken, refreshToken } = require('../tokens')

const router = express.Router()
const credentials = {
  email: Joi.string().trim().lowercase().email().required(),
  password: Joi.string().min(8).max(72).required()
}
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/auth', maxAge: 7 * 24 * 60 * 60 * 1000 }
const userFields = { id: true, email: true, name: true, role: true, createdAt: true }

router.post('/register', validate(Joi.object({ ...credentials, name: Joi.string().trim().min(1).max(100).required() })), async (req, res) => {
  const password = await bcrypt.hash(req.body.password, 10)
  const user = await prisma.user.create({ data: { ...req.body, password }, select: userFields })
  res.status(201).json(user)
})

router.post('/login', rateLimit({ windowMs: 15 * 60 * 1000, limit: 10 }), validate(Joi.object(credentials)), async (req, res) => {
  const user = await prisma.user.findUnique({ where: { email: req.body.email } })
  if (!user || !await bcrypt.compare(req.body.password, user.password)) return res.status(401).json({ error: 'Invalid email or password' })
  res.cookie('refreshToken', refreshToken(user), cookieOptions).json({ accessToken: accessToken(user) })
})

router.post('/refresh', async (req, res, next) => {
  try {
    const payload = jwt.verify(req.cookies.refreshToken, process.env.REFRESH_TOKEN_SECRET)
    const user = await prisma.user.findUnique({ where: { id: payload.id } })
    if (!user) return res.status(401).json({ error: 'Unauthorized' })
    res.json({ accessToken: accessToken(user) })
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return res.status(401).json({ error: 'Unauthorized' })
    next(error)
  }
})

router.post('/logout', (req, res) => {
  res.clearCookie('refreshToken', { httpOnly: true, secure: cookieOptions.secure, sameSite: 'strict', path: '/auth' }).status(204).send()
})

router.get('/me', auth, (req, res) => {
  const { id, email, name, role, createdAt } = req.user
  res.json({ id, email, name, role, createdAt })
})

module.exports = router
