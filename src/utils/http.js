export class HttpError extends Error {
  constructor(status, message, extra = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export const fail = (res, status, message, extra = {}) =>
  res.status(status).json({ status: "fail", message, ...extra });

export const ok = (res, data = null, extra = {}, status = 200) =>
  res.status(status).json({ status: "success", ...extra, data });
