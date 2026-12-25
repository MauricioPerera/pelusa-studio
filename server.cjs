'use strict'
import('./studio/server.mjs').then(({serve})=>serve(Number(process.env.PELUSA_PORT||17843)))
