import { useQuery } from '@tanstack/react-query';
import { api } from '../api/client';

export function useRendicionesConsignacion(consignacionId) {
  return useQuery({
    queryKey: ['rendiciones', 'consignacion', consignacionId],
    queryFn: () => api.get(`/rendiciones/consignacion/${consignacionId}`),
    enabled: !!consignacionId,
  });
}
