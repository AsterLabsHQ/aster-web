import * as z from 'zod/mini'

// Disable the dynamic code probe before any schema is constructed under CSP.
z.config({ jitless: true })
