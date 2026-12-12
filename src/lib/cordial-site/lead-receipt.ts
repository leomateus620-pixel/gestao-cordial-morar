/** Only the public channel can acknowledge persistence. Older responses have
 * no acknowledgment header and still require both HTTP 201 and a JSON ok. */
export async function acceptLeadResponse(response: Response, onProof?: (proof: string) => void) {
  const read = async () => {
    const result = await response.json();
    if (response.status !== 201 || result?.ok !== true)
      throw new Error(result?.error || "Não foi possível enviar.");
    if (typeof result.audienceProof === "string") onProof?.(result.audienceProof);
  };
  if (response.status === 201 && response.headers.get("X-Site-Lead-Received") === "1") {
    // Receiving or losing the optional proof never blocks the confirmation.
    void read().catch(() => {});
    return;
  }
  await read();
}
