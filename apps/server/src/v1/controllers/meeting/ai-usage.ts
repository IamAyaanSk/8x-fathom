import type { GetAiUsageResponse } from '@repo/api-contract/v1/meeting/ai-usage'
import type { NextFunction, Request, Response } from 'express'

import '#src/types/express'
import { getAiUsage } from '#src/services/ai-usage/index'

const getAiUsageController = async (
  req: Request,
  res: Response<GetAiUsageResponse>,
  next: NextFunction
) => {
  try {
    const usage = await getAiUsage(req.session!.user.id)

    res.json({
      success: true,
      message: 'AI usage fetched successfully',
      data: usage
    })
  } catch (error) {
    next(error)
  }
}

export { getAiUsageController }
