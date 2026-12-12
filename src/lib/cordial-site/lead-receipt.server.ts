/** Call only after the channel accepted the request. The optional proof travels
 * in the same JSON response so existing clients can still read the full body. */
export function receivedLead(
  headers: Record<string, string>,
  getProof?: () => Promise<string | undefined>,
): Response {
  const ack = {
    ok: true,
    message: "Recebemos sua mensagem. Nossa equipe dará continuidade ao contato.",
  };
  if (!getProof) return Response.json(ack, { status: 201, headers });

  const encode = new TextEncoder();
  let cancelled = false;
  const body = new ReadableStream<Uint8Array>({
    async start(controller) {
      controller.enqueue(encode.encode(JSON.stringify(ack).slice(0, -1)));
      let proof: string | undefined;
      try {
        proof = await getProof();
      } catch {
        // Optional measurement cannot change a successful CRM receipt.
      }
      if (cancelled) return;
      controller.enqueue(encode.encode(proof ? `,"audienceProof":${JSON.stringify(proof)}}` : "}"));
      controller.close();
    },
    cancel() {
      cancelled = true;
    },
  });
  return new Response(body, {
    status: 201,
    headers: {
      ...headers,
      "Content-Type": "application/json",
      "X-Site-Lead-Received": "1",
    },
  });
}
