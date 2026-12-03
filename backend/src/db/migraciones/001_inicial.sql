CREATE TABLE IF NOT EXISTS clientes (
  subscription_id TEXT PRIMARY KEY,
  documento TEXT NOT NULL,
  nombre TEXT NOT NULL,
  plan TEXT NOT NULL,
  valor_plan_centavos INTEGER NOT NULL,
  fecha_inicio DATE NOT NULL,
  dia_cobro INTEGER NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS eventos_webhook (
  id TEXT PRIMARY KEY,
  api_version TEXT NOT NULL,
  type TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL,
  data JSONB NOT NULL,
  estado_procesamiento TEXT NOT NULL,
  nota_procesamiento TEXT,
  recibido_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS pagos (
  payment_id TEXT PRIMARY KEY,
  subscription_id TEXT NOT NULL,
  customer_document TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('payment.succeeded', 'payment.failed')),
  amount BIGINT NOT NULL,
  currency TEXT NOT NULL,
  billing_period TEXT NOT NULL,
  failure_code TEXT,
  paid_at TIMESTAMPTZ,
  failed_at TIMESTAMPTZ,
  api_version TEXT NOT NULL,
  primer_evento_id TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_pagos_subscription_period
  ON pagos (subscription_id, billing_period);

CREATE TABLE IF NOT EXISTS reembolsos (
  refund_id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  amount BIGINT NOT NULL,
  currency TEXT NOT NULL,
  reason TEXT,
  refunded_at TIMESTAMPTZ NOT NULL,
  primer_evento_id TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_reembolsos_payment_id
  ON reembolsos (payment_id);

CREATE TABLE IF NOT EXISTS disputas (
  dispute_id TEXT PRIMARY KEY,
  payment_id TEXT NOT NULL,
  amount BIGINT NOT NULL,
  currency TEXT NOT NULL,
  reason TEXT,
  opened_at TIMESTAMPTZ NOT NULL,
  primer_evento_id TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_disputas_payment_id
  ON disputas (payment_id);

CREATE TABLE IF NOT EXISTS cancelaciones (
  subscription_id TEXT PRIMARY KEY,
  customer_document TEXT NOT NULL,
  reason TEXT,
  effective_at TIMESTAMPTZ NOT NULL,
  primer_evento_id TEXT NOT NULL,
  creado_en TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
