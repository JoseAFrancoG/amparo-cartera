/**
 * Error esperado de negocio o validación. El manejador global de Fastify
 * lo serializa con su `statusCode` en lugar de exponer un 500 genérico.
 */
export class ErrorDominio extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = new.target.name;
    this.statusCode = statusCode;
  }
}

export class ErrorValidacion extends ErrorDominio {
  constructor(message: string) {
    super(message, 400);
  }
}

export class ErrorNoEncontrado extends ErrorDominio {
  constructor(message: string) {
    super(message, 404);
  }
}
