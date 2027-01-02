class ExpedienteError extends Error {
  constructor(status, code, message, options) {
    super(message, options);
    this.status = status;
    this.code = code;
  }
}

module.exports = ExpedienteError;
