// Use catalog identity, never display names. Older application summaries can omit metadata
// and several retired services have no alias. The unrelated Twitter integration stays active.
const retiredServices = new Set([
  '376025d2-b22d-4c2b-9f17-80d3c3a0f558', // kickart
  '76326fb6-c418-41c7-9c55-4603b999d49c', // tiktok
  '5d732942-4d44-48be-958e-dd8474d8aa8d', // chatdoc
  '3cc82129-e2a8-4ada-a4ac-aeccfc3f6780', // tw
  'e0a1bed7-3c2f-49ed-be82-4f410f650660', // classification
  '3b2ec5fb-cfcb-49f0-9393-6b8617a2d8c4', // drawai
  '9a41f04e-8e55-445f-8c95-f9e4c41191aa', // udio
  'a406ed07-003e-4429-a3d0-2c88ac1d43f6', // adsl_http_proxy
  'b0761231-74e6-42d3-a095-c1987a61e900', // sora
  'c7d407fa-0f87-4031-abbb-4f0716ff51ad', // pika
  '74e74695-ceff-49d1-ac84-cfa876225ae8', // pixverse
  '38ecf158-36f2-42f2-8e7f-6786cdfc2452', // qrart
  '88231e63-48c8-44f3-ab81-4d06696eaa85', // riffusion
  '5b132265-40e8-4a79-9582-589f8eea4733' // digitalhuman
]);

interface Service {
  id?: string;
  metadata?: Record<string, unknown> | null;
}

export function retiredService(service?: Service | null): boolean {
  const retirement = service?.metadata?.retirement as { status?: string } | undefined;
  return retirement?.status === 'retired' || retiredServices.has(service?.id || '');
}

export function retiredApplication(
  application?: { service?: Service | null; service_id?: string | null } | null
): boolean {
  return retiredService(application?.service) || retiredServices.has(application?.service_id || '');
}
