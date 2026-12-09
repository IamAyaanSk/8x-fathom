import { Router } from 'express'

import { getAiUsageController } from '#src/v1/controllers/meeting/ai-usage'

const router = Router()

router.get('/ai-usage', getAiUsageController)

export { router as meetingAiUsageRouter }
