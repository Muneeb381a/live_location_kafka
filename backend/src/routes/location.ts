import { Router } from 'express'
import { requireAuth } from '../middlewares/auth.js'
import { getHistory } from '../controllers/locationController.js'

const router = Router()

router.get('/history', requireAuth, getHistory)

export default router
