export function notFound(req, res) {
  res.status(404).json({
    error: { code: "NOT_FOUND", message: "No route matches " + req.method + " " + req.path },
  });
}

// Every failure leaves through here as readable JSON, and is logged on the
// server so nothing is silently swallowed.
export function errorHandler(err, req, res, next) { // eslint-disable-line no-unused-vars
  const status = err.status || 500;
  const code = err.code || (status === 500 ? "INTERNAL_ERROR" : "REQUEST_ERROR");

  console.error("[error] " + req.method + " " + req.path + " -> " + err.message);

  res.status(status).json({
    error: {
      code,
      message:
        status === 500
          ? "The REVANTH ONE backend hit an internal error. Check the server terminal."
          : err.message,
    },
  });
}
