// Wraps an async route handler so a thrown error (or rejected promise)
// is passed to Express's error-handling middleware instead of becoming
// an unhandled rejection that crashes the whole process. Node 15+ treats
// unhandled rejections as fatal by default, so without this, any bug in
// a controller - even something as simple as a stale Prisma Client -
// takes the entire API down instead of just failing that one request.
function asyncHandler(fn) {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

module.exports = asyncHandler;