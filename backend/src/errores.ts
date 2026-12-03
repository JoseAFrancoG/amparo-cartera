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

/**
 * El almacenamiento devolvió datos que violan una invariante del dominio
 * (por ejemplo, un pago sin la fecha que corresponde a su estado).
 * No es un error del cliente: el manejador global lo registra y responde 500.
 */
export class ErrorIntegridadDatos extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}
