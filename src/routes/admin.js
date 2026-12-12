const express = require('express')
const Joi = require('joi')
const { prisma } = require('../config')
const validate = require('../middleware/validate')
const router = express.Router()

router.patch('/users/:id/role', validate(Joi.object({ id: Joi.number().integer().positive().required() }), 'params'), validate(Joi.object({ role: Joi.string().valid('USER', 'MODERATOR', 'ADMIN').required() })), async (req, res) => {
  const user = await prisma.user.update({ where: { id: req.params.id }, data: { role: req.body.role }, select: { id: true, email: true, name: true, role: true, createdAt: true } })
  res.json(user)
})

module.exports = router
