import type { Span } from "@opentelemetry/api";

const span: Span = {
  addEvent: () => span,
  addLink: () => span,
  addLinks: () => span,
  end: () => {
    span.spanContext();
  },
  isRecording: () => false,
  recordException: () => {
    span.spanContext();
  },
  setAttribute: () => span,
  setAttributes: () => span,
  setStatus: () => span,
  spanContext: () => ({
    spanId: "0000000000000000",
    traceFlags: 0,
    traceId: "00000000000000000000000000000000",
  }),
  updateName: () => span,
};

export const testTracing = { current: span, enabled: false, root: span };
