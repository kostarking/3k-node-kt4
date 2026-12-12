function validate(schema, property = 'body') {
  return (req, res, next) => {
    const { value, error } = schema.validate(req[property], {
      abortEarly: false,
      convert: true,
      stripUnknown: true
    })

    if (error) {
      return res.status(400).json({
        error: 'Validation error',
        details: error.details.map((detail) => detail.message)
      })
    }

    if (property === 'query') {
      Object.defineProperty(req, 'query', {
        value,
        writable: true,
        enumerable: true,
        configurable: true
      })
    } else {
      req[property] = value
    }
    next()
  }
}

module.exports = validate
