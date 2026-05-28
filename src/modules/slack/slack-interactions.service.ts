export async function handleSlackInteraction(payload: unknown) {
  return {
    ok: true,
    received: true,
    payload
  };
}
