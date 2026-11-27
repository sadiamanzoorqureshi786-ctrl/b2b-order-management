const ApiError = require('../utils/ApiError');

// validate(zodSchema, 'body' | 'query' | 'params') replaces the input with the parsed, typed value.
const validate = (schema, source = 'body') => (req, _res, next) => {
  const result = schema.safeParse(req[source]);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({
      field: i.path.join('.'),
      message: i.message,
    }));
    return next(new ApiError(400, 'Validation failed', details));
  }
  // req.query is a getter in newer Express versions, so copy values over instead of reassigning.
  if (source === 'query') {
    Object.keys(req.query).forEach((k) => delete req.query[k]);
    Object.assign(req.query, result.data);
  } else {
    req[source] = result.data;
  }
  next();
};

module.exports = { validate };
