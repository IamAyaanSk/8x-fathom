import type { NextFunction, Request, Response } from 'express'

import { HttpError } from '#src/v1/errors/http-error'

function errorMiddleware(
  err: Error,
  _req: Request,
  res: Response,
  next: NextFunction
) {
  if (res.headersSent) {
    return next(err)
  }

  // body-parser rejects a body over its limit with this type.
  if ('type' in err && err.type === 'entity.too.large') {
    res.status(413).json({
      success: false,
      message: 'Request body is too large'
    })
    return
  }

  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      success: false,
      message: err.message
    })
    return
  }

  console.log(err)

  res.status(500).json({
    success: false,
    message: 'Internal server error'
  })
}

export { errorMiddleware }
