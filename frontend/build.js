const { readFileSync, writeFileSync } = require('node:fs')

const backendUrl = process.env.BACKEND_URL || ''
let html = readFileSync('index.html', 'utf8')
html = html.replace('content=""', `content="${backendUrl}"`)
writeFileSync('index.html', html)
