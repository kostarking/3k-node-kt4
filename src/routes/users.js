const express = require('express')
const { prisma } = require('../config')
const router = express.Router()

router.get('/', async (req, res) => {
  const users = await prisma.user.findMany({ select: { id: true, email: true, name: true, role: true, createdAt: true } })
  res.json(users)
})

module.exports = router
