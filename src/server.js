const app = require('./app')
const { port, prisma } = require('./config')

if (!process.env.ACCESS_TOKEN_SECRET || !process.env.REFRESH_TOKEN_SECRET || process.env.ACCESS_TOKEN_SECRET === process.env.REFRESH_TOKEN_SECRET) {
  throw new Error('Set different ACCESS_TOKEN_SECRET and REFRESH_TOKEN_SECRET values')
}

const server = app.listen(port, () => console.log(`API is running at http://localhost:${port}`))
async function shutdown() {
  server.close()
  await prisma.$disconnect()
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
